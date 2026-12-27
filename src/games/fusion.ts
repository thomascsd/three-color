import { t } from '../i18n';
import type {
  ColorId,
  FusionMode,
  GameContext,
  GameController,
  Settings,
} from '../types';

const COLS = 5;
const ROWS = 10;
const CELL_W = 44;
const CELL_H = 34;
const BOARD_X = 8;
const BOARD_Y = 8;
const BOARD_W = COLS * CELL_W; // 220
const BOARD_H = ROWS * CELL_H; // 340
const SIDE_X = BOARD_X + BOARD_W + 8; // 236
const SIDE_W = 92;
const CANVAS_W = 336;
const CANVAS_H = 356;

const TIMED_TOTAL_MS = 90_000;
const WIPE_DURATION_S = 0.24;

// Bitmask: 1=R, 2=G, 4=B, 3=Y(R+G), 6=C(G+B), 5=M(R+B), 7=W(R+G+B)

interface MaskColor {
  main: string;
  light: string;
  dark: string;
  sym: string;
}

const MASK_PALETTE: Record<number, MaskColor> = {
  1: { main: '#FF4757', light: '#FF8590', dark: '#A61C2B', sym: '▲' },
  2: { main: '#2ED573', light: '#7BED9F', dark: '#157A3F', sym: '●' },
  4: { main: '#3B82F6', light: '#82B1FF', dark: '#1D4ED8', sym: '■' },
  3: { main: '#FFE066', light: '#FFF2A6', dark: '#B8860B', sym: '▲●' },
  6: { main: '#22D3EE', light: '#A5F3FC', dark: '#0E7490', sym: '●■' },
  5: { main: '#E879F9', light: '#F5D0FE', dark: '#86198F', sym: '▲■' },
  7: { main: '#FFFFFF', light: '#FFFFFF', dark: '#CBD5E1', sym: '★' },
};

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

interface CellPos {
  r: number;
  c: number;
}

interface LandingInfo {
  row: number; // row where piece stops (either empty stack row or target fuse row)
  fuse: boolean;
  resultMask: number;
}

export class FusionGame implements GameController {
  public readonly id = 'fusion' as const;
  public readonly buttonMode = 'dpad' as const;

  private ctx: GameContext;
  private mode: FusionMode;
  private root: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private g2d: CanvasRenderingContext2D | null = null;

  private scoreValEl: HTMLElement | null = null;
  private linesValEl: HTMLElement | null = null;
  private lvValEl: HTMLElement | null = null;
  private midValEl: HTMLElement | null = null;
  private midLblEl: HTMLElement | null = null;

  private destroyed = false;
  private finished = false;
  private paused = false;
  private hurryUp = false;
  private rafId: number | null = null;
  private lastTs = 0;

  private grid: number[][] = [];
  private bag: number[] = [];
  private queue: number[] = [];

  private activeCol = 2;
  private activeY = 0;
  private activeMask = 1;
  private softDropping = false;
  private softDropAccum = 0;

  private state: 'falling' | 'wiping' = 'falling';
  private wipeCells: CellPos[] = [];
  private wipeTimer = 0;
  private chain = 1;

  private score = 0;
  private linesCleared = 0;
  private level = 1;
  private maxChain = 0;
  private timeRemainingMs = TIMED_TOTAL_MS;

  private particles: Particle[] = [];
  private texts: FloatingText[] = [];
  private shakeTime = 0;
  private pulseTime = 0;

  private boundPointerDown: ((e: PointerEvent) => void) | null = null;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
    this.mode = ctx.fusionMode ?? 'endless';
  }

  public mount(container: HTMLElement): void {
    this.destroyed = false;
    this.finished = false;
    this.paused = false;

    const isMedley = Boolean(this.ctx.medley);
    const isTimed = !isMedley && this.mode === 'timed';
    const settings = this.ctx.getSettings();

    const wrap = document.createElement('div');
    wrap.className = 'game-view fusion-view';
    wrap.innerHTML = `
      <div class="lcd-hud ${isMedley || isTimed ? 'hud-compact' : ''}">
        ${
          isMedley
            ? ''
            : `<div class="hud-cell"><span class="hud-label" data-role="score-lbl"></span><span class="hud-val" data-role="score">0</span></div>`
        }
        <div class="hud-cell"><span class="hud-label" data-role="lines-lbl"></span><span class="hud-val" data-role="lines">0</span></div>
        ${
          isTimed
            ? `<div class="hud-cell"><span class="hud-label" data-role="lv-lbl"></span><span class="hud-val" data-role="lv">Lv.1</span></div>`
            : ''
        }
        <div class="hud-cell"><span class="hud-label" data-role="mid-lbl"></span><span class="hud-val" data-role="mid"></span></div>
      </div>
      <div class="fusion-canvas-wrap">
        <canvas class="fusion-canvas" width="${CANVAS_W}" height="${CANVAS_H}"></canvas>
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
    this.linesValEl = wrap.querySelector('[data-role="lines"]');
    this.lvValEl = wrap.querySelector('[data-role="lv"]');
    this.midValEl = wrap.querySelector('[data-role="mid"]');
    this.midLblEl = wrap.querySelector('[data-role="mid-lbl"]');

    this.resetBoard();
    this.applyLabels(settings);
    this.updateHud();

    if (this.canvas) {
      this.boundPointerDown = (e: PointerEvent) => {
        e.preventDefault();
        if (!this.canvas || this.destroyed || this.finished || this.paused) return;
        if (this.state !== 'falling') return;
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0) return;
        const lx = ((e.clientX - rect.left) / rect.width) * CANVAS_W;
        if (lx < BOARD_X || lx > BOARD_X + BOARD_W) return;
        const targetCol = Math.max(0, Math.min(COLS - 1, Math.floor((lx - BOARD_X) / CELL_W)));
        if (targetCol === this.activeCol) {
          this.hardDrop();
        } else {
          const dir = targetCol > this.activeCol ? 1 : -1;
          while (this.activeCol !== targetCol) {
            if (!this.tryMove(dir)) break;
          }
        }
      };
      this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    }

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public unmount(): void {
    this.destroyed = true;
    this.softDropping = false;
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
    if (paused) {
      this.softDropping = false;
    }
  }

  public handleColorPress(_color: ColorId): void {
    // Uses D-pad button mode
  }

  public handleButtonDown(slot: 0 | 1 | 2): void {
    if (this.destroyed || this.finished || this.paused) return;
    if (slot === 0) {
      if (this.state === 'falling') this.tryMove(-1);
    } else if (slot === 2) {
      if (this.state === 'falling') this.tryMove(1);
    } else {
      this.softDropping = true;
    }
  }

  public handleButtonUp(slot: 0 | 1 | 2): void {
    if (slot === 1) {
      this.softDropping = false;
    }
  }

  public handleKeyDown(e: KeyboardEvent): boolean {
    if (this.destroyed || this.finished || this.paused) return false;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      e.preventDefault();
      if (this.state === 'falling') this.tryMove(-1);
      return true;
    }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      e.preventDefault();
      if (this.state === 'falling') this.tryMove(1);
      return true;
    }
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      e.preventDefault();
      this.softDropping = true;
      return true;
    }
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      e.preventDefault();
      if (this.state === 'falling') this.hardDrop();
      return true;
    }
    return false;
  }

  public handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') {
      this.softDropping = false;
    }
  }

  private resetBoard(): void {
    this.grid = Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));
    this.bag = [];
    this.queue = [];
    this.particles = [];
    this.texts = [];
    this.score = 0;
    this.linesCleared = 0;
    this.level = 1;
    this.maxChain = 0;
    this.chain = 1;
    this.hurryUp = false;
    this.timeRemainingMs = TIMED_TOTAL_MS;
    this.state = 'falling';
    this.wipeCells = [];
    this.wipeTimer = 0;

    if (this.ctx.medley) {
      this.seedMedleyBoard();
    } else {
      this.fillQueue();
    }
    this.spawnNextPiece();
  }

  private findWhiteMatchCells(): CellPos[] {
    const visited = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
    const matched: CellPos[] = [];
    const dirs: readonly [number, number][] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (visited[r][c] || this.grid[r][c] !== 7) continue;
        const cluster: CellPos[] = [];
        const stack: CellPos[] = [{ r, c }];
        visited[r][c] = true;
        while (stack.length > 0) {
          const cur = stack.pop()!;
          cluster.push(cur);
          for (const [dr, dc] of dirs) {
            const nr = cur.r + dr;
            const nc = cur.c + dc;
            if (
              nr >= 0 &&
              nr < ROWS &&
              nc >= 0 &&
              nc < COLS &&
              !visited[nr][nc] &&
              this.grid[nr][nc] === 7
            ) {
              visited[nr][nc] = true;
              stack.push({ r: nr, c: nc });
            }
          }
        }
        if (cluster.length >= 3) {
          matched.push(...cluster);
        }
      }
    }
    return matched;
  }

  private getPreviewMatchCells(row: number, col: number): CellPos[] {
    if (row < 0 || row >= ROWS || col < 0 || col >= COLS) return [];
    const visited = Array.from({ length: ROWS }, () => Array<boolean>(COLS).fill(false));
    const dirs: readonly [number, number][] = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    const cluster: CellPos[] = [];
    const stack: CellPos[] = [{ r: row, c: col }];
    visited[row][col] = true;

    while (stack.length > 0) {
      const cur = stack.pop()!;
      cluster.push(cur);
      for (const [dr, dc] of dirs) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (
          nr >= 0 &&
          nr < ROWS &&
          nc >= 0 &&
          nc < COLS &&
          !visited[nr][nc] &&
          (this.grid[nr][nc] === 7 || (nr === row && nc === col))
        ) {
          visited[nr][nc] = true;
          stack.push({ r: nr, c: nc });
        }
      }
    }
    return cluster.length >= 3 ? cluster : [];
  }

  private seedMedleyBoard(): void {
    // Match-3 White rule: pick a contiguous 3-column window on row 9.
    // Speed Lv.1-2: 2 White + 1 secondary (1 drop clears).
    // Speed Lv.3+: 1 White + 2 secondary (2 drops clear).
    const speedLevel = this.ctx.medley?.speedLevel ?? 1;
    const whiteCount = speedLevel <= 2 ? 2 : 1;
    const secondaries = [3, 5, 6]; // Y, M, C
    const pickSec = () => secondaries[Math.floor(Math.random() * secondaries.length)];

    const startCol = Math.floor(Math.random() * (COLS - 2)); // 0, 1, or 2
    const windowCols = [startCol, startCol + 1, startCol + 2];
    for (let i = windowCols.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [windowCols[i], windowCols[j]] = [windowCols[j], windowCols[i]];
    }

    const whiteCols = windowCols.slice(0, whiteCount);
    const secCols = windowCols.slice(whiteCount);

    for (const c of whiteCols) {
      this.grid[9][c] = 7;
    }

    const neededPrimaries: number[] = [];
    for (const c of secCols) {
      const sec = pickSec();
      this.grid[9][c] = sec;
      this.grid[8][c] = 0;
      neededPrimaries.push(7 ^ sec);
    }

    // Shuffle needed primaries so player gets them right away
    for (let i = neededPrimaries.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [neededPrimaries[i], neededPrimaries[j]] = [neededPrimaries[j], neededPrimaries[i]];
    }
    for (const p of neededPrimaries) {
      this.queue.push(p);
    }
    this.fillQueue();
  }

  private pullFromBag(): number {
    if (this.bag.length === 0) {
      this.bag = [1, 2, 4, 1, 2, 4];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
    }
    return this.bag.pop()!;
  }

  private fillQueue(): void {
    while (this.queue.length < 3) {
      this.queue.push(this.pullFromBag());
    }
  }

  private spawnNextPiece(): void {
    this.fillQueue();
    this.activeMask = this.queue.shift()!;
    this.fillQueue();
    this.activeCol = 2;
    this.activeY = 0;
    this.softDropAccum = 0;
    this.chain = 1;

    if (this.grid[0][this.activeCol] !== 0) {
      this.handleTopOut();
    }
  }

  private tryMove(dir: -1 | 1): boolean {
    const nextCol = this.activeCol + dir;
    if (nextCol < 0 || nextCol >= COLS) return false;
    const checkRow = Math.min(ROWS - 1, Math.floor(this.activeY + 0.55));
    if (checkRow >= 0 && this.grid[checkRow][nextCol] !== 0) {
      // Allow sliding horizontally ONLY if target cell is empty
      return false;
    }
    this.activeCol = nextCol;
    this.ctx.audio.playMove();
    return true;
  }

  private computeLanding(col: number, mask: number): LandingInfo {
    for (let r = 0; r < ROWS; r++) {
      const cell = this.grid[r][col];
      if (cell !== 0) {
        if ((cell & mask) === 0) {
          return { row: r, fuse: true, resultMask: cell | mask };
        }
        return { row: r - 1, fuse: false, resultMask: mask };
      }
    }
    return { row: ROWS - 1, fuse: false, resultMask: mask };
  }

  private hardDrop(): void {
    const info = this.computeLanding(this.activeCol, this.activeMask);
    const startY = this.activeY;
    const dropRows = Math.max(0, info.row - startY);

    // Vertical drop trail particles
    const cx = BOARD_X + this.activeCol * CELL_W + CELL_W / 2;
    const shade = MASK_PALETTE[this.activeMask];
    for (let y = startY; y < info.row; y += 0.55) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 18,
        y: BOARD_Y + y * CELL_H + CELL_H / 2,
        vx: (Math.random() - 0.5) * 18,
        vy: -30 - Math.random() * 20,
        size: 4,
        color: shade.light,
        life: 0.22,
        maxLife: 0.22,
      });
    }

    const bonus = Math.floor(dropRows) * 2;
    if (bonus > 0) {
      this.addScore(bonus);
    }
    this.ctx.audio.playHardDrop();
    this.resolveLanding(info);
  }

  private resolveLanding(info: LandingInfo): void {
    if (info.row < 0) {
      this.handleTopOut();
      return;
    }

    const col = this.activeCol;
    if (info.fuse) {
      const newMask = info.resultMask;
      this.grid[info.row][col] = newMask;
      const cx = BOARD_X + col * CELL_W + CELL_W / 2;
      const cy = BOARD_Y + info.row * CELL_H + CELL_H / 2;

      if (newMask === 7) {
        const matched = this.findWhiteMatchCells();
        if (matched.length >= 3) {
          this.startWipe(matched, 1);
        } else {
          this.addScore(100);
          this.spawnBurst(cx, cy, 7, 12);
          this.texts.push({
            x: cx,
            y: cy - 6,
            text: '+100 ★',
            color: '#FFE066',
            life: 0.6,
            maxLife: 0.6,
          });
          this.ctx.audio.playFuse();
          this.spawnNextPiece();
        }
      } else {
        this.addScore(50);
        this.spawnBurst(cx, cy, newMask, 10);
        this.ctx.audio.playFuse();
        this.spawnNextPiece();
      }
    } else {
      this.grid[info.row][col] = this.activeMask;
      this.spawnNextPiece();
    }
  }

  private startWipe(cells: CellPos[], chain: number): void {
    this.state = 'wiping';
    this.wipeCells = cells;
    this.wipeTimer = WIPE_DURATION_S;
    this.chain = chain;
    if (chain > this.maxChain) this.maxChain = chain;

    this.shakeTime = Math.min(0.28, 0.14 + chain * 0.04);
    this.ctx.audio.playWhiteLaser(chain);

    const lang = this.ctx.getSettings().lang;
    let sumX = 0;
    let sumY = 0;
    for (const { r, c } of cells) {
      const cx = BOARD_X + c * CELL_W + CELL_W / 2;
      const cy = BOARD_Y + r * CELL_H + CELL_H / 2;
      sumX += cx;
      sumY += cy;
      this.spawnBurst(cx, cy, 7, 7);
    }

    const midX = cells.length > 0 ? sumX / cells.length : BOARD_X + BOARD_W / 2;
    const midY = cells.length > 0 ? sumY / cells.length : BOARD_Y + BOARD_H / 2;
    this.texts.push({
      x: Math.max(BOARD_X + 54, Math.min(BOARD_X + BOARD_W - 54, midX)),
      y: midY,
      text:
        chain >= 2
          ? t(lang, 'fusion_chain', { n: chain })
          : t(lang, 'fusion_wipe', { n: cells.length }),
      color: chain >= 2 ? '#FFE066' : '#FFFFFF',
      life: 0.72,
      maxLife: 0.72,
    });
  }

  private finishWipeAndCascade(): void {
    const cells = this.wipeCells;
    this.wipeCells = [];

    for (const { r, c } of cells) {
      this.grid[r][c] = 0;
    }

    const count = cells.length;
    const gain = (200 * count + (count > 3 ? (count - 3) * 150 : 0)) * this.chain;
    this.addScore(gain);
    this.linesCleared += 1;

    const nextLevel = 1 + this.linesCleared;
    if (!this.ctx.medley && nextLevel > this.level) {
      this.level = nextLevel;
      this.syncBgmTempo();
      this.texts.push({
        x: BOARD_X + BOARD_W / 2,
        y: BOARD_Y + CELL_H * 3,
        text: `${t(this.ctx.getSettings().lang, 'fusion_level_up')} Lv.${this.level}`,
        color: '#FFE066',
        life: 0.95,
        maxLife: 0.95,
      });
    } else {
      this.level = nextLevel;
    }
    this.updateHud();

    if (this.ctx.medley) {
      this.ctx.medley.onProgress(this.linesCleared, this.ctx.medley.targetCount);
      if (this.linesCleared >= this.ctx.medley.targetCount) {
        this.finished = true;
        this.ctx.audio.playStageClear();
        this.ctx.medley.onComplete(200);
        return;
      }
    }

    // Gravity compaction + automatic chain fusion!
    let anyFusion = false;
    for (let c = 0; c < COLS; c++) {
      const colItems: number[] = [];
      for (let r = ROWS - 1; r >= 0; r--) {
        if (this.grid[r][c] !== 0) {
          colItems.push(this.grid[r][c]);
          this.grid[r][c] = 0;
        }
      }

      const settled: number[] = [];
      for (const mask of colItems) {
        const topIdx = settled.length - 1;
        if (topIdx >= 0 && (settled[topIdx] & mask) === 0) {
          const fused = settled[topIdx] | mask;
          settled[topIdx] = fused;
          anyFusion = true;
          this.addScore(60 * this.chain);
          const targetRow = ROWS - 1 - topIdx;
          this.spawnBurst(
            BOARD_X + c * CELL_W + CELL_W / 2,
            BOARD_Y + targetRow * CELL_H + CELL_H / 2,
            fused,
            7,
          );
        } else {
          settled.push(mask);
        }
      }

      for (let i = 0; i < settled.length; i++) {
        this.grid[ROWS - 1 - i][c] = settled[i];
      }
    }

    if (anyFusion) {
      this.ctx.audio.playFuse();
    }

    // Check if cascade created new connected 3+ WHITE clusters
    const nextMatches = this.findWhiteMatchCells();
    if (nextMatches.length >= 3) {
      this.startWipe(nextMatches, this.chain + 1);
      return;
    }

    this.state = 'falling';
    this.spawnNextPiece();
  }

  private handleTopOut(): void {
    if (this.ctx.medley) {
      this.ctx.audio.playDamage();
      this.shakeTime = 0.25;
      this.clearTopRows(4);
      this.ctx.medley.onScore(0, 0);
      this.ctx.medley.onDamage();
      this.activeCol = 2;
      this.activeY = 0;
      return;
    }

    if (this.mode === 'timed') {
      const lang = this.ctx.getSettings().lang;
      this.score = Math.max(0, this.score - 300);
      this.ctx.audio.playDamage();
      this.shakeTime = 0.28;
      this.clearTopRows(4);
      this.texts.push({
        x: BOARD_X + BOARD_W / 2,
        y: BOARD_Y + CELL_H * 2,
        text: t(lang, 'fusion_topout_pen'),
        color: '#FF4757',
        life: 0.9,
        maxLife: 0.9,
      });
      this.updateHud();
      this.activeCol = 2;
      this.activeY = 0;
      return;
    }

    this.finishSingle();
  }

  private clearTopRows(count: number): void {
    for (let r = 0; r < Math.min(ROWS, count); r++) {
      for (let c = 0; c < COLS; c++) {
        if (this.grid[r][c] !== 0) {
          this.spawnBurst(
            BOARD_X + c * CELL_W + CELL_W / 2,
            BOARD_Y + r * CELL_H + CELL_H / 2,
            this.grid[r][c],
            5,
          );
          this.grid[r][c] = 0;
        }
      }
    }
  }

  private addScore(delta: number): void {
    if (delta <= 0) return;
    this.score += delta;
    this.ctx.medley?.onScore(delta, this.chain);
    this.updateHud();
  }

  private spawnBurst(x: number, y: number, mask: number, count: number): void {
    const shade = MASK_PALETTE[mask] ?? MASK_PALETTE[7];
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = 40 + Math.random() * 95;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 15,
        size: Math.random() < 0.5 ? 4 : 6,
        color: Math.random() < 0.45 ? shade.light : shade.main,
        life: 0.3 + Math.random() * 0.22,
        maxLife: 0.52,
      });
    }
  }

  private applyLabels(settings: Settings): void {
    if (!this.root) return;
    const scoreLbl = this.root.querySelector('[data-role="score-lbl"]');
    const linesLbl = this.root.querySelector('[data-role="lines-lbl"]');
    const lvLbl = this.root.querySelector('[data-role="lv-lbl"]');
    if (scoreLbl) scoreLbl.textContent = t(settings.lang, 'score');
    if (linesLbl) linesLbl.textContent = t(settings.lang, 'fusion_lines');
    if (lvLbl) lvLbl.textContent = t(settings.lang, 'fusion_level');
    if (this.midLblEl) {
      if (this.ctx.medley) {
        this.midLblEl.textContent = t(settings.lang, 'stage');
      } else if (this.mode === 'timed') {
        this.midLblEl.textContent = t(settings.lang, 'time');
      } else {
        this.midLblEl.textContent = t(settings.lang, 'fusion_level');
      }
    }
  }

  private updateHud(): void {
    if (this.scoreValEl) this.scoreValEl.textContent = String(this.score);
    if (this.linesValEl) this.linesValEl.textContent = String(this.linesCleared);
    if (this.lvValEl) this.lvValEl.textContent = `Lv.${this.level}`;
    if (this.midValEl) {
      if (this.ctx.medley) {
        this.midValEl.textContent = `${this.linesCleared}/${this.ctx.medley.targetCount}`;
      } else if (this.mode === 'timed') {
        const secs = Math.ceil(this.timeRemainingMs / 100) / 10;
        this.midValEl.textContent = `${secs.toFixed(1)}s`;
        this.midValEl.classList.toggle('hud-danger', this.timeRemainingMs <= 10_000);
      } else {
        this.midValEl.textContent = `Lv.${this.level}`;
      }
    }
  }

  private finishSingle(): void {
    if (this.finished) return;
    this.finished = true;
    this.softDropping = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    const lang = this.ctx.getSettings().lang;
    this.ctx.onFinish({
      gameId: 'fusion',
      recordId: this.mode === 'timed' ? 'fusion_timed' : 'fusion_endless',
      fusionMode: this.mode,
      score: this.score,
      maxCombo: this.maxChain,
      detailText: t(lang, 'fusion_detail', {
        lines: this.linesCleared,
        chain: Math.max(1, this.maxChain),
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

  private syncBgmTempo(): void {
    if (this.ctx.medley) return;
    const base = 1 + Math.min(0.4, (this.level - 1) * 0.05);
    const scale = this.hurryUp ? base * 1.18 : base;
    this.ctx.audio.setTempo(scale);
  }

  private update(dt: number): void {
    this.pulseTime += dt;
    this.shakeTime = Math.max(0, this.shakeTime - dt);

    if (!this.ctx.medley && this.mode === 'timed') {
      this.timeRemainingMs = Math.max(0, this.timeRemainingMs - dt * 1000);
      if (this.timeRemainingMs <= 10_000 && !this.hurryUp) {
        this.hurryUp = true;
        this.syncBgmTempo();
      }
      this.updateHud();
      if (this.timeRemainingMs <= 0) {
        this.finishSingle();
        return;
      }
    }

    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 240 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const ft of this.texts) {
      ft.life -= dt;
      ft.y -= 26 * dt;
    }
    this.texts = this.texts.filter((ft) => ft.life > 0);

    if (this.state === 'wiping') {
      this.wipeTimer -= dt;
      if (this.wipeTimer <= 0) {
        this.finishWipeAndCascade();
      }
      return;
    }

    // Falling gravity — scales strongly with level
    const levelRate = Math.min(
      7.5,
      1.45 + (this.level - 1) * 0.45 + Math.pow(this.level - 1, 1.15) * 0.08,
    );
    let baseRowsPerSec = levelRate;
    if (this.ctx.medley) {
      const spd = this.ctx.medley.speedLevel;
      baseRowsPerSec = Math.min(6.5, 1.6 + (spd - 1) * 0.45);
    } else if (this.mode === 'timed') {
      const elapsedRatio = 1 - this.timeRemainingMs / TIMED_TOTAL_MS;
      baseRowsPerSec = Math.min(7.5, levelRate + elapsedRatio * 0.65);
    }

    const activeRate = this.softDropping
      ? Math.max(baseRowsPerSec * 2.2, 12.5)
      : baseRowsPerSec;
    const dy = activeRate * dt;
    this.activeY += dy;

    if (this.softDropping) {
      this.softDropAccum += dy;
      if (this.softDropAccum >= 1) {
        const pts = Math.floor(this.softDropAccum);
        this.softDropAccum -= pts;
        this.addScore(pts);
      }
    }

    const info = this.computeLanding(this.activeCol, this.activeMask);
    const stopY = info.fuse ? info.row - 0.15 : info.row;
    if (this.activeY >= stopY) {
      this.resolveLanding(info);
    }
  }

  private drawBlock(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    mask: number,
    colorblind: boolean,
    alpha = 1,
  ): void {
    const shade = MASK_PALETTE[mask] ?? MASK_PALETTE[1];
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = shade.dark;
    g.fillRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle = shade.main;
    g.fillRect(x + 3, y + 3, w - 6, h - 7);
    g.fillStyle = shade.light;
    g.fillRect(x + 4, y + 3, w - 8, 4);

    if (mask === 7) {
      g.strokeStyle = '#FFE066';
      g.lineWidth = 2;
      g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    }

    if (colorblind || mask === 7) {
      g.fillStyle = mask === 3 || mask === 6 || mask === 7 ? '#161926' : '#FFFFFF';
      g.font = mask === 7 ? 'bold 16px monospace' : shade.sym.length > 1 ? 'bold 11px monospace' : 'bold 13px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(shade.sym, Math.round(x + w / 2), Math.round(y + h / 2 + 1));
    }
    g.restore();
  }

  private render(): void {
    const g = this.g2d;
    if (!g) return;
    const settings = this.ctx.getSettings();
    const cb = settings.colorblind;

    g.save();
    if (this.shakeTime > 0) {
      const mag = 4 * (this.shakeTime / 0.25);
      g.translate(
        Math.round((Math.random() - 0.5) * mag * 2),
        Math.round((Math.random() - 0.5) * mag),
      );
    }

    // Outer LCD fill
    g.fillStyle = '#121521';
    g.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Playfield background
    g.fillStyle = '#181c2c';
    g.fillRect(BOARD_X, BOARD_Y, BOARD_W, BOARD_H);

    // Grid lines
    g.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    g.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      const x = BOARD_X + c * CELL_W + 0.5;
      g.beginPath();
      g.moveTo(x, BOARD_Y);
      g.lineTo(x, BOARD_Y + BOARD_H);
      g.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      const y = BOARD_Y + r * CELL_H + 0.5;
      g.beginPath();
      g.moveTo(BOARD_X, y);
      g.lineTo(BOARD_X + BOARD_W, y);
      g.stroke();
    }

    // Active column subtle highlight
    if (this.state === 'falling') {
      g.fillStyle = 'rgba(255, 255, 255, 0.035)';
      g.fillRect(BOARD_X + this.activeCol * CELL_W, BOARD_Y, CELL_W, BOARD_H);
    }

    // Top danger line (between row 0 and row 1)
    g.save();
    g.strokeStyle = 'rgba(255, 71, 87, 0.55)';
    g.setLineDash([5, 5]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(BOARD_X, BOARD_Y + CELL_H);
    g.lineTo(BOARD_X + BOARD_W, BOARD_Y + CELL_H);
    g.stroke();
    g.restore();

    // Settled grid blocks
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const mask = this.grid[r][c];
        if (mask === 0) continue;
        this.drawBlock(
          g,
          BOARD_X + c * CELL_W,
          BOARD_Y + r * CELL_H,
          CELL_W,
          CELL_H,
          mask,
          cb,
        );
      }
    }

    // Ghost landing preview + active falling piece
    if (this.state === 'falling') {
      const info = this.computeLanding(this.activeCol, this.activeMask);
      if (info.row >= 0) {
        const gx = BOARD_X + this.activeCol * CELL_W;
        const gy = BOARD_Y + info.row * CELL_H;
        const pulse = 0.55 + Math.sin(this.pulseTime * 14) * 0.35;

        if (info.fuse && info.resultMask === 7) {
          const previewCells = this.getPreviewMatchCells(info.row, this.activeCol);
          const completesMatch = previewCells.length >= 3;
          if (completesMatch) {
            // Highlight every White block in the 3+ cluster about to clear!
            g.save();
            for (const cell of previewCells) {
              const px = BOARD_X + cell.c * CELL_W;
              const py = BOARD_Y + cell.r * CELL_H;
              g.fillStyle = `rgba(255, 255, 255, ${0.22 * pulse})`;
              g.fillRect(px + 1, py + 1, CELL_W - 2, CELL_H - 2);
              g.strokeStyle = `rgba(255, 224, 102, ${0.9 * pulse})`;
              g.lineWidth = 3;
              g.strokeRect(px + 2, py + 2, CELL_W - 4, CELL_H - 4);
            }
            g.restore();
          }

          g.save();
          g.globalAlpha = 0.92;
          g.strokeStyle = completesMatch ? '#FFE066' : '#FFFFFF';
          g.lineWidth = 3;
          g.strokeRect(gx + 2, gy + 2, CELL_W - 4, CELL_H - 4);
          g.fillStyle = '#FFE066';
          g.font = 'bold 16px monospace';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('★', Math.round(gx + CELL_W / 2), Math.round(gy + CELL_H / 2 + 1));
          g.restore();
        } else if (info.fuse) {
          const mixShade = MASK_PALETTE[info.resultMask];
          g.save();
          g.strokeStyle = mixShade.main;
          g.lineWidth = 3;
          g.globalAlpha = 0.55 + pulse * 0.4;
          g.strokeRect(gx + 2, gy + 2, CELL_W - 4, CELL_H - 4);
          g.fillStyle = mixShade.main;
          g.globalAlpha = 0.22;
          g.fillRect(gx + 3, gy + 3, CELL_W - 6, CELL_H - 6);
          g.restore();
        } else {
          const actShade = MASK_PALETTE[this.activeMask];
          g.save();
          g.strokeStyle = actShade.light;
          g.setLineDash([4, 3]);
          g.lineWidth = 2;
          g.globalAlpha = 0.65;
          g.strokeRect(gx + 3, gy + 3, CELL_W - 6, CELL_H - 6);
          g.restore();
        }
      }

      // Draw active piece
      this.drawBlock(
        g,
        BOARD_X + this.activeCol * CELL_W,
        BOARD_Y + Math.round(this.activeY * CELL_H),
        CELL_W,
        CELL_H,
        this.activeMask,
        cb,
      );
    }

    // White cluster starburst flash
    if (this.state === 'wiping') {
      const ratio = Math.max(0, this.wipeTimer / WIPE_DURATION_S);
      for (const { r, c } of this.wipeCells) {
        const x = BOARD_X + c * CELL_W;
        const y = BOARD_Y + r * CELL_H;
        g.save();
        g.fillStyle = `rgba(255, 255, 255, ${0.5 + ratio * 0.5})`;
        g.fillRect(x, y, CELL_W, CELL_H);
        g.fillStyle = '#FFE066';
        // Cross starburst flash
        g.fillRect(x - 3, y + CELL_H / 2 - 3, CELL_W + 6, 6);
        g.fillRect(x + CELL_W / 2 - 3, y - 3, 6, CELL_H + 6);
        g.strokeStyle = '#FFFFFF';
        g.lineWidth = 3;
        g.strokeRect(x + 1, y + 1, CELL_W - 2, CELL_H - 2);
        g.restore();
      }
    }

    // Board border
    g.strokeStyle = '#485175';
    g.lineWidth = 2;
    g.strokeRect(BOARD_X - 1, BOARD_Y - 1, BOARD_W + 2, BOARD_H + 2);

    // ==================== SIDEBAR: NEXT 2 + LEGEND ====================
    g.fillStyle = '#181c2c';
    g.fillRect(SIDE_X, BOARD_Y, SIDE_W, BOARD_H);
    g.strokeStyle = '#323956';
    g.lineWidth = 2;
    g.strokeRect(SIDE_X, BOARD_Y, SIDE_W, BOARD_H);

    // NEXT header
    g.fillStyle = '#FFE066';
    g.font = 'bold 10px "Press Start 2P", monospace';
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(t(settings.lang, 'fusion_next'), SIDE_X + SIDE_W / 2, BOARD_Y + 12);

    // Next 2 blocks
    for (let i = 0; i < 2; i++) {
      const m = this.queue[i];
      if (!m) continue;
      this.drawBlock(
        g,
        SIDE_X + (SIDE_W - 44) / 2,
        BOARD_Y + 34 + i * 44,
        44,
        34,
        m,
        cb,
      );
    }

    // Compact RGB fusion legend
    const legY = BOARD_Y + 148;
    g.strokeStyle = '#2d3450';
    g.beginPath();
    g.moveTo(SIDE_X + 10, legY - 10);
    g.lineTo(SIDE_X + SIDE_W - 10, legY - 10);
    g.stroke();

    const pairs: Array<[number, number, number]> = [
      [1, 2, 3],
      [2, 4, 6],
      [1, 4, 5],
    ];
    pairs.forEach(([a, b, res], idx) => {
      const y = legY + idx * 34;
      const sx = SIDE_X + 10;
      g.fillStyle = MASK_PALETTE[a].main;
      g.fillRect(sx, y + 2, 16, 16);
      g.fillStyle = '#CBD5E1';
      g.font = 'bold 11px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('+', sx + 22, y + 10);
      g.fillStyle = MASK_PALETTE[b].main;
      g.fillRect(sx + 28, y + 2, 16, 16);
      g.fillStyle = '#CBD5E1';
      g.fillText('=', sx + 50, y + 10);
      g.fillStyle = MASK_PALETTE[res].main;
      g.fillRect(sx + 56, y + 2, 16, 16);
    });

    // RGB = WHITE ★ legend row
    const wy = legY + 114;
    g.fillStyle = '#FF4757';
    g.fillRect(SIDE_X + 10, wy + 2, 10, 16);
    g.fillStyle = '#2ED573';
    g.fillRect(SIDE_X + 20, wy + 2, 10, 16);
    g.fillStyle = '#3B82F6';
    g.fillRect(SIDE_X + 30, wy + 2, 10, 16);
    g.fillStyle = '#CBD5E1';
    g.font = 'bold 11px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('=', SIDE_X + 49, wy + 10);
    g.fillStyle = '#FFFFFF';
    g.fillRect(SIDE_X + 57, wy, 24, 20);
    g.strokeStyle = '#FFE066';
    g.lineWidth = 2;
    g.strokeRect(SIDE_X + 57, wy, 24, 20);
    g.fillStyle = '#161926';
    g.font = 'bold 13px monospace';
    g.fillText('★', SIDE_X + 69, wy + 11);

    // Particles
    for (const p of this.particles) {
      g.globalAlpha = Math.max(0, p.life / p.maxLife);
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), p.size, p.size);
    }
    g.globalAlpha = 1;

    // Floating texts
    for (const ft of this.texts) {
      g.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      g.font = 'bold 12px "Press Start 2P", monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#0D0F18';
      g.fillText(ft.text, Math.round(ft.x) + 2, Math.round(ft.y) + 2);
      g.fillStyle = ft.color;
      g.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
    }
    g.globalAlpha = 1;

    g.restore();
  }
}
