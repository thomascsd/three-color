import { t } from '../i18n';
import {
  COLOR_SYMBOLS,
  COLORS,
  type ColorId,
  type GameContext,
  type GameController,
  type Settings,
} from '../types';

const CELL_KEYS = ['Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'X', 'C'] as const;

const CODE_TO_CELL: Record<string, number> = {
  KeyQ: 0,
  KeyW: 1,
  KeyE: 2,
  KeyA: 3,
  KeyS: 4,
  KeyD: 5,
  KeyZ: 6,
  KeyX: 7,
  KeyC: 8,
  Numpad7: 0,
  Numpad8: 1,
  Numpad9: 2,
  Numpad4: 3,
  Numpad5: 4,
  Numpad6: 5,
  Numpad1: 6,
  Numpad2: 7,
  Numpad3: 8,
};

type Phase = 'watch' | 'repeat' | 'feedback';

function cellColor(index: number): ColorId {
  return COLORS[index % 3];
}

export class MemoryGame implements GameController {
  public readonly id = 'memory' as const;
  public readonly buttonMode = 'none' as const;

  private ctx: GameContext;
  private root: HTMLElement | null = null;
  private cells: HTMLButtonElement[] = [];
  private phaseEl: HTMLElement | null = null;
  private pipsEl: HTMLElement | null = null;
  private timerFillEl: HTMLElement | null = null;
  private scoreValEl: HTMLElement | null = null;
  private roundValEl: HTMLElement | null = null;
  private hintEl: HTMLElement | null = null;

  private destroyed = false;
  private finished = false;
  private paused = false;
  private phase: Phase = 'watch';

  private score = 0;
  private round = 1;
  private roundsCleared = 0;
  private maxCombo = 0;
  private currentCombo = 0;

  private sequence: number[] = [];
  private inputIndex = 0;

  private roundDurationMs = 5000;
  private roundRemainingMs = 5000;
  private rafId: number | null = null;
  private lastTs = 0;
  private timers: number[] = [];

  constructor(ctx: GameContext) {
    this.ctx = ctx;
  }

  public mount(container: HTMLElement): void {
    this.destroyed = false;
    this.finished = false;
    const isMedley = Boolean(this.ctx.medley);
    const settings = this.ctx.getSettings();

    const wrap = document.createElement('div');
    wrap.className = 'game-view memory-view';
    wrap.innerHTML = `
      <div class="lcd-hud ${isMedley ? 'hud-compact' : ''}">
        ${
          isMedley
            ? ''
            : `<div class="hud-cell"><span class="hud-label" data-role="score-lbl"></span><span class="hud-val" data-role="score">0</span></div>`
        }
        <div class="hud-cell"><span class="hud-label" data-role="round-lbl"></span><span class="hud-val" data-role="round">1</span></div>
        <div class="hud-cell"><span class="hud-label" data-role="phase-lbl"></span><span class="hud-val memory-phase" data-role="phase"></span></div>
      </div>
      <div class="memory-pips" data-role="pips"></div>
      <div class="memory-grid" data-role="grid"></div>
      <div class="memory-timer"><div class="memory-timer-fill" data-role="tfill"></div></div>
      <div class="memory-hint" data-role="hint"></div>
    `;

    container.replaceChildren(wrap);
    this.root = wrap;
    this.phaseEl = wrap.querySelector('[data-role="phase"]');
    this.pipsEl = wrap.querySelector('[data-role="pips"]');
    this.timerFillEl = wrap.querySelector('[data-role="tfill"]');
    this.scoreValEl = wrap.querySelector('[data-role="score"]');
    this.roundValEl = wrap.querySelector('[data-role="round"]');
    this.hintEl = wrap.querySelector('[data-role="hint"]');

    const grid = wrap.querySelector('[data-role="grid"]');
    this.cells = [];
    for (let i = 0; i < 9; i++) {
      const color = cellColor(i);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mem-cell mem-${color}`;
      btn.dataset.index = String(i);
      btn.innerHTML = `<span class="mem-sym">${COLOR_SYMBOLS[color]}</span><span class="mem-key">${CELL_KEYS[i]}</span>`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.pressCell(i);
      });
      grid?.appendChild(btn);
      this.cells.push(btn);
    }

    this.applyLabels(settings);
    this.startInitialSequence();
  }

  public unmount(): void {
    this.destroyed = true;
    this.clearTimers();
    this.stopTimerLoop();
    this.ctx.audio.setDuck('game', 1);
    this.root = null;
    this.cells = [];
  }

  public onSettingsChange(settings: Settings): void {
    this.applyLabels(settings);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public handleColorPress(_color: ColorId): void {
    // Game 3 uses the 3×3 grid directly
  }

  public handleKeyDown(e: KeyboardEvent): boolean {
    const idx = CODE_TO_CELL[e.code];
    if (idx === undefined) return false;
    e.preventDefault();
    this.pressCell(idx);
    return true;
  }

  private clearTimers(): void {
    for (const id of this.timers) {
      window.clearTimeout(id);
    }
    this.timers = [];
  }

  private later(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((tId) => tId !== id);
      if (!this.destroyed && !this.finished) {
        fn();
      }
    }, ms);
    this.timers.push(id);
  }

  private stopTimerLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private startInitialSequence(): void {
    if (this.ctx.medley) {
      const len = Math.min(6, 2 + Math.ceil(this.ctx.medley.speedLevel / 2));
      this.sequence = [];
      for (let i = 0; i < len; i++) {
        this.sequence.push(this.pickNextCell(this.sequence));
      }
      this.round = this.ctx.medley.speedLevel;
    } else {
      this.round = 1;
      this.sequence = [];
      for (let i = 0; i < 3; i++) {
        this.sequence.push(this.pickNextCell(this.sequence));
      }
    }

    this.updateHud();
    this.later(() => this.playSequence(), 360);
  }

  private pickNextCell(seq: number[]): number {
    let candidate = Math.floor(Math.random() * 9);
    const n = seq.length;
    if (n >= 2 && seq[n - 1] === seq[n - 2]) {
      while (candidate === seq[n - 1]) {
        candidate = Math.floor(Math.random() * 9);
      }
    }
    return candidate;
  }

  private playSequence(): void {
    this.phase = 'watch';
    this.inputIndex = 0;
    this.stopTimerLoop();
    this.ctx.audio.setDuck('game', 0.25);
    this.renderPips();
    this.applyLabels(this.ctx.getSettings());
    this.setGridLocked(true);

    if (this.timerFillEl) {
      this.timerFillEl.style.width = '100%';
      this.timerFillEl.style.backgroundColor = '#3B82F6';
    }

    const speedLevel = this.ctx.medley?.speedLevel ?? 1;
    const stepInterval = this.ctx.medley
      ? Math.max(240, 480 - (speedLevel - 1) * 45)
      : Math.max(230, 500 - (this.round - 1) * 32);
    const litDuration = Math.max(150, Math.round(stepInterval * 0.68));

    this.sequence.forEach((cellIdx, i) => {
      this.later(() => {
        this.flashCell(cellIdx, litDuration);
        this.ctx.audio.playMatrixTone(cellIdx);
      }, i * stepInterval);
    });

    this.later(() => {
      this.beginRepeatPhase();
    }, this.sequence.length * stepInterval + 80);
  }

  private beginRepeatPhase(): void {
    this.phase = 'repeat';
    this.inputIndex = 0;
    this.ctx.audio.setDuck('game', 1);
    this.setGridLocked(false);
    this.renderPips();
    this.applyLabels(this.ctx.getSettings());

    this.roundDurationMs = Math.max(
      4200,
      this.sequence.length * 1450 - (this.round - 1) * 90,
    );
    this.roundRemainingMs = this.roundDurationMs;
    this.lastTs = performance.now();
    this.stopTimerLoop();
    this.rafId = requestAnimationFrame(this.timerLoop);
  }

  private pressCell(index: number): void {
    if (this.destroyed || this.finished || this.paused || this.phase !== 'repeat') return;

    const expected = this.sequence[this.inputIndex];
    if (index === expected) {
      this.flashCell(index, 210);
      this.ctx.audio.playMatrixTone(index);
      this.inputIndex += 1;
      this.currentCombo += 1;
      if (this.currentCombo > this.maxCombo) this.maxCombo = this.currentCombo;
      this.score += 40;
      this.ctx.medley?.onScore(40, this.currentCombo);
      this.renderPips();
      this.updateHud();

      if (this.inputIndex >= this.sequence.length) {
        this.handleRoundClear();
      }
    } else {
      this.handleFailure(index, expected, false);
    }
  }

  private handleRoundClear(): void {
    this.phase = 'feedback';
    this.stopTimerLoop();
    this.ctx.audio.setDuck('game', 1);
    this.setGridLocked(true);

    const timeRatio = Math.max(0, Math.min(1, this.roundRemainingMs / this.roundDurationMs));
    const bonus = 200 * this.round + Math.round(timeRatio * 120);
    this.score += bonus;
    this.roundsCleared += 1;

    this.ctx.audio.playStageClear();
    if (this.phaseEl) {
      this.phaseEl.textContent = t(this.ctx.getSettings().lang, 'memory_clear');
      this.phaseEl.className = 'hud-val memory-phase phase-clear';
    }
    this.updateHud();

    if (this.ctx.medley) {
      this.finished = true;
      this.ctx.medley.onProgress(1, 1);
      this.ctx.medley.onComplete(bonus);
      return;
    }

    this.later(() => {
      this.round += 1;
      this.sequence.push(this.pickNextCell(this.sequence));
      this.updateHud();
      this.playSequence();
    }, 700);
  }

  private handleFailure(wrongIdx: number, expectedIdx: number, isTimeout: boolean): void {
    this.phase = 'feedback';
    this.stopTimerLoop();
    this.ctx.audio.setDuck('game', 1);
    this.setGridLocked(true);
    this.currentCombo = 0;
    this.ctx.audio.playWrong();

    const lang = this.ctx.getSettings().lang;
    if (this.phaseEl) {
      this.phaseEl.textContent = t(lang, isTimeout ? 'memory_timeout' : 'memory_wrong');
      this.phaseEl.className = 'hud-val memory-phase phase-fail';
    }

    if (wrongIdx >= 0 && this.cells[wrongIdx]) {
      this.cells[wrongIdx].classList.add('cell-wrong');
    }
    if (expectedIdx >= 0 && this.cells[expectedIdx]) {
      this.cells[expectedIdx].classList.add('cell-expected');
    }

    if (this.ctx.medley) {
      this.finished = true;
      this.ctx.medley.onScore(0, 0);
      this.ctx.medley.onDamage();
      return;
    }

    this.later(() => {
      this.finishSingle();
    }, 850);
  }

  private finishSingle(): void {
    if (this.finished) return;
    this.finished = true;
    const lang = this.ctx.getSettings().lang;
    this.ctx.onFinish({
      gameId: 'memory',
      recordId: 'memory',
      score: this.score,
      maxCombo: this.maxCombo,
      detailText: t(lang, 'memory_detail', { rounds: this.roundsCleared }),
    });
  }

  private flashCell(index: number, ms: number): void {
    const el = this.cells[index];
    if (!el) return;
    el.classList.add('cell-lit');
    this.later(() => el.classList.remove('cell-lit'), ms);
  }

  private setGridLocked(locked: boolean): void {
    for (const c of this.cells) {
      c.classList.toggle('cell-locked', locked);
    }
  }

  private renderPips(): void {
    if (!this.pipsEl) return;
    this.pipsEl.innerHTML = '';
    for (let i = 0; i < this.sequence.length; i++) {
      const pip = document.createElement('span');
      pip.className = i < this.inputIndex ? 'mem-pip done' : 'mem-pip';
      this.pipsEl.appendChild(pip);
    }
  }

  private applyLabels(settings: Settings): void {
    if (!this.root) return;
    const scoreLbl = this.root.querySelector('[data-role="score-lbl"]');
    const roundLbl = this.root.querySelector('[data-role="round-lbl"]');
    if (scoreLbl) scoreLbl.textContent = t(settings.lang, 'score');
    if (roundLbl) roundLbl.textContent = t(settings.lang, 'round');
    if (this.hintEl) this.hintEl.textContent = t(settings.lang, 'memory_hint');

    if (this.phaseEl && this.phase !== 'feedback') {
      this.phaseEl.textContent = t(
        settings.lang,
        this.phase === 'watch' ? 'memory_watch' : 'memory_repeat',
      );
      this.phaseEl.className = `hud-val memory-phase phase-${this.phase}`;
    }

    for (const cell of this.cells) {
      const sym = cell.querySelector('.mem-sym');
      if (sym) {
        sym.classList.toggle('show-sym', settings.colorblind);
      }
    }
  }

  private updateHud(): void {
    if (this.scoreValEl) this.scoreValEl.textContent = String(this.score);
    if (this.roundValEl) this.roundValEl.textContent = String(this.round);
  }

  private timerLoop = (ts: number): void => {
    if (this.destroyed || this.finished || this.phase !== 'repeat') return;
    if (this.paused) {
      this.lastTs = ts;
      this.rafId = requestAnimationFrame(this.timerLoop);
      return;
    }
    const dt = Math.min(Math.max(ts - this.lastTs, 0), 80);
    this.lastTs = ts;

    this.roundRemainingMs = Math.max(0, this.roundRemainingMs - dt);
    if (this.timerFillEl) {
      const pct = Math.max(0, Math.min(100, (this.roundRemainingMs / this.roundDurationMs) * 100));
      this.timerFillEl.style.width = `${pct}%`;
      this.timerFillEl.style.backgroundColor =
        pct > 45 ? '#2ED573' : pct > 22 ? '#FFA502' : '#FF4757';
    }

    if (this.roundRemainingMs <= 0) {
      const expected = this.sequence[this.inputIndex] ?? -1;
      this.handleFailure(-1, expected, true);
      return;
    }

    this.rafId = requestAnimationFrame(this.timerLoop);
  };
}
