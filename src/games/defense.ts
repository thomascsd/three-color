import { t } from '../i18n';
import {
  COLOR_PALETTE,
  COLOR_SYMBOLS,
  COLORS,
  type ColorId,
  type GameContext,
  type GameController,
  type Settings,
} from '../types';

const CANVAS_W = 288;
const CANVAS_H = 300;
const LANE_W = CANVAS_W / 3;
const DEFENSE_Y = 252;
const BREACH_Y = 286;
const BLOCK_W = 46;
const BLOCK_H = 24;

interface DefenseNote {
  lane: number; // 0 red, 1 green, 2 blue
  color: ColorId;
  y: number;
  hit: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class DefenseGame implements GameController {
  public readonly id = 'defense' as const;
  public readonly buttonMode = 'rgb' as const;

  private ctx: GameContext;
  private root: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private g2d: CanvasRenderingContext2D | null = null;
  private scoreValEl: HTMLElement | null = null;
  private comboValEl: HTMLElement | null = null;
  private hpOrGoalEl: HTMLElement | null = null;
  private hpOrGoalLblEl: HTMLElement | null = null;

  private destroyed = false;
  private finished = false;
  private paused = false;
  private rafId: number | null = null;
  private lastTs = 0;

  private elapsedSec = 0;
  private spawnTimerMs = 0;
  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private hearts = 3;
  private hits = 0;
  private perfectCount = 0;

  private notes: DefenseNote[] = [];
  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private laneFlash = [0, 0, 0];
  private shakeTime = 0;
  private breachFlash = 0;

  private boundPointerDown: ((e: PointerEvent) => void) | null = null;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
  }

  public mount(container: HTMLElement): void {
    this.destroyed = false;
    this.finished = false;
    const isMedley = Boolean(this.ctx.medley);
    const settings = this.ctx.getSettings();

    const wrap = document.createElement('div');
    wrap.className = 'game-view defense-view';
    wrap.innerHTML = `
      <div class="lcd-hud ${isMedley ? 'hud-compact' : ''}">
        ${
          isMedley
            ? ''
            : `<div class="hud-cell"><span class="hud-label" data-role="score-lbl"></span><span class="hud-val" data-role="score">0</span></div>`
        }
        <div class="hud-cell"><span class="hud-label" data-role="combo-lbl"></span><span class="hud-val" data-role="combo">0</span></div>
        <div class="hud-cell"><span class="hud-label" data-role="hp-lbl"></span><span class="hud-val" data-role="hp"></span></div>
      </div>
      <div class="defense-canvas-wrap">
        <canvas class="defense-canvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
      </div>
    `;

    container.replaceChildren(wrap);
    this.root = wrap;
    this.canvas = wrap.querySelector('canvas');
    this.g2d = this.canvas?.getContext('2d') ?? null;
    if (this.g2d) {
      this.g2d.imageSmoothingEnabled = false;
    }

    this.scoreValEl = wrap.querySelector('[data-role="score"]');
    this.comboValEl = wrap.querySelector('[data-role="combo"]');
    this.hpOrGoalEl = wrap.querySelector('[data-role="hp"]');
    this.hpOrGoalLblEl = wrap.querySelector('[data-role="hp-lbl"]');

    this.applyLabels(settings);
    this.updateHud();

    // First note arrives promptly
    this.spawnTimerMs = isMedley ? 220 : 380;

    if (this.canvas) {
      this.boundPointerDown = (e: PointerEvent) => {
        e.preventDefault();
        if (!this.canvas || this.destroyed || this.finished || this.paused) return;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        const relX = (e.clientX - rect.left) / rect.width;
        const lane = Math.max(0, Math.min(2, Math.floor(relX * 3)));
        this.handleColorPress(COLORS[lane]);
      };
      this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    }

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public unmount(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.canvas && this.boundPointerDown) {
      this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    }
    this.boundPointerDown = null;
    this.canvas = null;
    this.g2d = null;
    this.root = null;
  }

  public onSettingsChange(settings: Settings): void {
    this.applyLabels(settings);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public handleKeyDown(_e: KeyboardEvent): boolean {
    return false;
  }

  public handleColorPress(color: ColorId): void {
    if (this.destroyed || this.finished || this.paused) return;
    const lane = COLORS.indexOf(color);
    if (lane < 0) return;
    this.laneFlash[lane] = 0.22;

    const laneX = lane * LANE_W + LANE_W / 2;
    const lang = this.ctx.getSettings().lang;

    // Pick closest active note in this lane within outer grab range (56px)
    let bestNote: DefenseNote | null = null;
    let bestDist = Infinity;
    for (const note of this.notes) {
      if (note.hit || note.lane !== lane) continue;
      const d = Math.abs(note.y - DEFENSE_Y);
      if (d < bestDist) {
        bestDist = d;
        bestNote = note;
      }
    }

    if (!bestNote || bestDist > 56) {
      // Empty-press fizzle: breaks combo, does NOT cost a heart
      this.combo = 0;
      this.ctx.audio.playWrong();
      this.texts.push({
        x: laneX,
        y: DEFENSE_Y - 16,
        text: t(lang, 'defense_miss'),
        color: '#9BA3B8',
        life: 0.45,
        maxLife: 0.45,
      });
      this.ctx.medley?.onScore(0, 0);
      this.updateHud();
      return;
    }

    bestNote.hit = true;
    const isPerfect = bestDist <= 18;
    const isGood = !isPerfect && bestDist <= 38;

    this.combo += 1;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.hits += 1;

    let gain = 0;
    let label = '';
    let labelColor = '';

    if (isPerfect) {
      this.perfectCount += 1;
      gain = 150 + this.combo * 10;
      label = t(lang, 'defense_perfect');
      labelColor = '#FFE066';
      this.ctx.audio.playPerfect();
    } else if (isGood) {
      gain = 80 + this.combo * 5;
      label = t(lang, 'defense_good');
      labelColor = COLOR_PALETTE[color].light;
      this.ctx.audio.playGood();
    } else {
      // Late/early outer edge (38..56) still counts as GOOD with reduced bonus
      gain = 50 + this.combo * 3;
      label = t(lang, 'defense_good');
      labelColor = '#CBD5E1';
      this.ctx.audio.playGood();
    }

    this.score += gain;
    this.spawnBurst(laneX, bestNote.y, color, isPerfect ? 12 : 9);
    this.texts.push({
      x: laneX,
      y: DEFENSE_Y - 20,
      text: label,
      color: labelColor,
      life: 0.55,
      maxLife: 0.55,
    });

    if (this.ctx.medley) {
      this.ctx.medley.onScore(gain, this.combo);
      this.ctx.medley.onProgress(this.hits, this.ctx.medley.targetCount);
      if (this.hits >= this.ctx.medley.targetCount) {
        this.finished = true;
        this.ctx.audio.playStageClear();
        this.ctx.medley.onComplete(180);
        return;
      }
    }

    this.updateHud();
  }

  private spawnBurst(x: number, y: number, color: ColorId, count: number): void {
    const shade = COLOR_PALETTE[color];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 45 + Math.random() * 115;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 20,
        size: Math.random() < 0.5 ? 4 : 6,
        color: Math.random() < 0.4 ? shade.light : shade.main,
        life: 0.35 + Math.random() * 0.2,
        maxLife: 0.55,
      });
    }
  }

  private spawnWave(): void {
    const speedLevel = this.ctx.medley?.speedLevel ?? 1;
    const allowChord = this.elapsedSec >= 10 || speedLevel >= 2;
    const chordChance = allowChord ? 0.22 : 0;

    if (Math.random() < chordChance) {
      const pool = [0, 1, 2];
      const firstIdx = Math.floor(Math.random() * pool.length);
      const laneA = pool.splice(firstIdx, 1)[0];
      const laneB = pool[Math.floor(Math.random() * pool.length)];
      this.notes.push(
        { lane: laneA, color: COLORS[laneA], y: -20, hit: false },
        { lane: laneB, color: COLORS[laneB], y: -20, hit: false },
      );
    } else {
      const lane = Math.floor(Math.random() * 3);
      this.notes.push({ lane, color: COLORS[lane], y: -20, hit: false });
    }
  }

  private applyLabels(settings: Settings): void {
    if (!this.root) return;
    const scoreLbl = this.root.querySelector('[data-role="score-lbl"]');
    const comboLbl = this.root.querySelector('[data-role="combo-lbl"]');
    if (scoreLbl) scoreLbl.textContent = t(settings.lang, 'score');
    if (comboLbl) comboLbl.textContent = t(settings.lang, 'combo');
    if (this.hpOrGoalLblEl) {
      this.hpOrGoalLblEl.textContent = this.ctx.medley
        ? t(settings.lang, 'stage')
        : t(settings.lang, 'hearts');
    }
  }

  private updateHud(): void {
    if (this.scoreValEl) this.scoreValEl.textContent = String(this.score);
    if (this.comboValEl) this.comboValEl.textContent = String(this.combo);
    if (this.hpOrGoalEl) {
      if (this.ctx.medley) {
        this.hpOrGoalEl.textContent = `${this.hits}/${this.ctx.medley.targetCount}`;
      } else {
        this.hpOrGoalEl.textContent =
          '♥'.repeat(Math.max(0, this.hearts)) + '♡'.repeat(Math.max(0, 3 - this.hearts));
        this.hpOrGoalEl.classList.toggle('hud-hearts', true);
      }
    }
  }

  private finishSingle(): void {
    if (this.finished) return;
    this.finished = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const lang = this.ctx.getSettings().lang;
    this.ctx.onFinish({
      gameId: 'defense',
      recordId: 'defense',
      score: this.score,
      maxCombo: this.maxCombo,
      detailText: t(lang, 'defense_detail', {
        hits: this.hits,
        perfect: this.perfectCount,
      }),
    });
  }

  private loop = (ts: number): void => {
    if (this.destroyed || this.finished) return;
    if (this.paused) {
      this.lastTs = ts;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    this.update(dt);
    this.render();

    if (!this.finished) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private update(dt: number): void {
    this.elapsedSec += dt;
    const speedLevel = this.ctx.medley?.speedLevel ?? 1;
    const fallSpeed = Math.min(265, 125 + this.elapsedSec * 2.8 + (speedLevel - 1) * 24);
    const spawnInterval = Math.max(
      350,
      760 - this.elapsedSec * 9 - (speedLevel - 1) * 65,
    );

    this.spawnTimerMs -= dt * 1000;
    if (this.spawnTimerMs <= 0) {
      this.spawnWave();
      this.spawnTimerMs = spawnInterval;
    }

    for (let i = 0; i < 3; i++) {
      this.laneFlash[i] = Math.max(0, this.laneFlash[i] - dt);
    }
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    this.breachFlash = Math.max(0, this.breachFlash - dt);

    const lang = this.ctx.getSettings().lang;
    for (const note of this.notes) {
      if (note.hit) continue;
      note.y += fallSpeed * dt;
      if (note.y > BREACH_Y) {
        note.hit = true;
        this.combo = 0;
        this.shakeTime = 0.22;
        this.breachFlash = 0.2;
        this.ctx.audio.playDamage();
        const laneX = note.lane * LANE_W + LANE_W / 2;
        this.texts.push({
          x: laneX,
          y: DEFENSE_Y - 12,
          text: t(lang, 'defense_breach'),
          color: '#FF4757',
          life: 0.6,
          maxLife: 0.6,
        });

        if (this.ctx.medley) {
          this.ctx.medley.onScore(0, 0);
          this.ctx.medley.onDamage();
        } else {
          this.hearts -= 1;
          this.updateHud();
          if (this.hearts <= 0) {
            this.finishSingle();
            return;
          }
        }
      }
    }
    this.notes = this.notes.filter((n) => !n.hit);

    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const ft of this.texts) {
      ft.life -= dt;
      ft.y -= 28 * dt;
    }
    this.texts = this.texts.filter((ft) => ft.life > 0);
  }

  private render(): void {
    const g = this.g2d;
    if (!g) return;
    const colorblind = this.ctx.getSettings().colorblind;

    g.save();
    if (this.shakeTime > 0) {
      const mag = 4 * (this.shakeTime / 0.22);
      g.translate(Math.round((Math.random() - 0.5) * mag * 2), Math.round((Math.random() - 0.5) * mag));
    }

    // Background LCD
    g.fillStyle = '#161926';
    g.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Subtle pixel grid
    g.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    g.lineWidth = 1;
    for (let x = 24; x < CANVAS_W; x += 24) {
      g.beginPath();
      g.moveTo(x + 0.5, 0);
      g.lineTo(x + 0.5, CANVAS_H);
      g.stroke();
    }
    for (let y = 24; y < CANVAS_H; y += 24) {
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(CANVAS_W, y + 0.5);
      g.stroke();
    }

    // Lane rails & press laser flash
    for (let i = 0; i < 3; i++) {
      const color = COLORS[i];
      const shade = COLOR_PALETTE[color];
      const lx = i * LANE_W;

      g.fillStyle = `${shade.dark}24`;
      g.fillRect(lx + 4, 0, LANE_W - 8, CANVAS_H);

      if (this.laneFlash[i] > 0) {
        const alpha = Math.min(0.45, this.laneFlash[i] * 2);
        g.fillStyle = shade.light;
        g.globalAlpha = alpha;
        g.fillRect(lx + 6, 0, LANE_W - 12, DEFENSE_Y);
        g.globalAlpha = 1;
      }

      if (i > 0) {
        g.fillStyle = '#2A304A';
        g.fillRect(lx - 1, 0, 2, CANVAS_H);
      }

      // Vertical center guide line
      g.fillStyle = `${shade.main}33`;
      g.fillRect(lx + LANE_W / 2 - 1, 0, 2, DEFENSE_Y);
    }

    // Judgment / defense line
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, DEFENSE_Y - 1, CANVAS_W, 2);

    // 3 receptor pads
    for (let i = 0; i < 3; i++) {
      const color = COLORS[i];
      const shade = COLOR_PALETTE[color];
      const cx = Math.round(i * LANE_W + LANE_W / 2);
      const px = cx - BLOCK_W / 2 - 3;
      const py = DEFENSE_Y - BLOCK_H / 2 - 3;
      const active = this.laneFlash[i] > 0;

      g.fillStyle = active ? shade.main : '#1F2438';
      g.fillRect(px, py, BLOCK_W + 6, BLOCK_H + 6);
      g.strokeStyle = active ? '#FFFFFF' : shade.main;
      g.lineWidth = 2;
      g.strokeRect(px + 1, py + 1, BLOCK_W + 4, BLOCK_H + 4);

      if (colorblind) {
        g.fillStyle = active ? '#FFFFFF' : shade.light;
        g.font = 'bold 14px monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(COLOR_SYMBOLS[color], cx, DEFENSE_Y + 1);
      }
    }

    // Descending pixel alien/gem blocks
    for (const note of this.notes) {
      if (note.hit) continue;
      const shade = COLOR_PALETTE[note.color];
      const cx = Math.round(note.lane * LANE_W + LANE_W / 2);
      const bx = Math.round(cx - BLOCK_W / 2);
      const by = Math.round(note.y - BLOCK_H / 2);

      // Shadow/dark base
      g.fillStyle = shade.dark;
      g.fillRect(bx, by, BLOCK_W, BLOCK_H);
      // Main body inset
      g.fillStyle = shade.main;
      g.fillRect(bx + 2, by + 2, BLOCK_W - 4, BLOCK_H - 6);
      // Top pixel bevel highlight
      g.fillStyle = shade.light;
      g.fillRect(bx + 4, by + 2, BLOCK_W - 8, 4);
      // Pixel side notches
      g.fillStyle = '#FFFFFF';
      g.fillRect(bx + 6, by + 9, 4, 4);
      g.fillRect(bx + BLOCK_W - 10, by + 9, 4, 4);

      if (colorblind) {
        g.fillStyle = '#161926';
        g.font = 'bold 13px monospace';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(COLOR_SYMBOLS[note.color], cx, by + BLOCK_H / 2);
      }
    }

    // Particle bursts
    for (const p of this.particles) {
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }
    g.globalAlpha = 1;

    // Floating judgments
    for (const ft of this.texts) {
      g.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      g.font = 'bold 11px "Press Start 2P", monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#0D0F18';
      g.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
      g.fillStyle = ft.color;
      g.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    g.globalAlpha = 1;

    // Breach red overlay flash
    if (this.breachFlash > 0) {
      g.fillStyle = `rgba(255, 71, 87, ${this.breachFlash * 1.4})`;
      g.fillRect(0, 0, CANVAS_W, CANVAS_H);
    }

    g.restore();
  }
}
