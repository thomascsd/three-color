import { gameTitleKey, t } from '../i18n';
import type {
  ButtonMode,
  ColorId,
  GameContext,
  GameController,
  Settings,
  SingleGameId,
} from '../types';
import { DefenseGame } from './defense';
import { FusionGame } from './fusion';
import { MemoryGame } from './memory';
import { StroopGame } from './stroop';

const SWAP_DURATION_MS = 1100;

export class MedleyGame implements GameController {
  public readonly id = 'medley' as const;
  public buttonMode: ButtonMode = 'rgb';

  private ctx: GameContext;
  private root: HTMLElement | null = null;
  private stageEl: HTMLElement | null = null;
  private overlayEl: HTMLElement | null = null;
  private scoreValEl: HTMLElement | null = null;
  private stageValEl: HTMLElement | null = null;
  private heartsValEl: HTMLElement | null = null;

  private destroyed = false;
  private finished = false;
  private paused = false;
  private swapping = false;

  private hearts = 3;
  private score = 0;
  private maxCombo = 0;
  private stagesCleared = 0;
  private speedLevel = 1;

  private bag: SingleGameId[] = [];
  private lastPicked: SingleGameId | null = null;
  private activeChild: GameController | null = null;
  private activeGameId: SingleGameId | null = null;

  private timers: number[] = [];

  constructor(ctx: GameContext) {
    this.ctx = ctx;
  }

  public mount(container: HTMLElement): void {
    this.destroyed = false;
    this.finished = false;

    const wrap = document.createElement('div');
    wrap.className = 'game-view medley-view';
    wrap.innerHTML = `
      <div class="lcd-hud medley-hud">
        <div class="hud-cell"><span class="hud-label" data-role="score-lbl"></span><span class="hud-val" data-role="score">0</span></div>
        <div class="hud-cell"><span class="hud-label" data-role="stage-lbl"></span><span class="hud-val" data-role="stage">1</span></div>
        <div class="hud-cell"><span class="hud-label" data-role="hp-lbl"></span><span class="hud-val hud-hearts" data-role="hp"></span></div>
      </div>
      <div class="medley-stage" data-role="stage-host"></div>
      <div class="medley-overlay" data-role="overlay"></div>
    `;

    container.replaceChildren(wrap);
    this.root = wrap;
    this.stageEl = wrap.querySelector('[data-role="stage-host"]');
    this.overlayEl = wrap.querySelector('[data-role="overlay"]');
    this.scoreValEl = wrap.querySelector('[data-role="score"]');
    this.stageValEl = wrap.querySelector('[data-role="stage"]');
    this.heartsValEl = wrap.querySelector('[data-role="hp"]');

    this.applyLabels(this.ctx.getSettings());
    this.updateHud();
    this.nextStage(false);
  }

  public unmount(): void {
    this.destroyed = true;
    this.clearTimers();
    this.unmountChild();
    this.root = null;
    this.stageEl = null;
    this.overlayEl = null;
  }

  public onSettingsChange(settings: Settings): void {
    this.applyLabels(settings);
    this.activeChild?.onSettingsChange?.(settings);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.activeChild?.setPaused?.(paused);
  }

  public handleColorPress(color: ColorId): void {
    if (this.destroyed || this.finished || this.paused || this.swapping) return;
    this.activeChild?.handleColorPress(color);
  }

  public handleButtonDown(slot: 0 | 1 | 2): void {
    if (this.destroyed || this.finished || this.paused || this.swapping) return;
    this.activeChild?.handleButtonDown?.(slot);
  }

  public handleButtonUp(slot: 0 | 1 | 2): void {
    this.activeChild?.handleButtonUp?.(slot);
  }

  public handleKeyDown(e: KeyboardEvent): boolean {
    if (this.destroyed || this.finished || this.paused || this.swapping) return false;
    return this.activeChild?.handleKeyDown(e) ?? false;
  }

  public handleKeyUp(e: KeyboardEvent): void {
    this.activeChild?.handleKeyUp?.(e);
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

  private unmountChild(): void {
    if (this.activeChild) {
      this.activeChild.unmount();
      this.activeChild = null;
    }
    this.ctx.audio.setDuck('game', 1);
  }

  private pickNextGame(): SingleGameId {
    if (this.bag.length === 0) {
      this.bag = ['stroop', 'defense', 'memory', 'fusion'];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      if (this.lastPicked && this.bag[0] === this.lastPicked) {
        [this.bag[0], this.bag[1]] = [this.bag[1], this.bag[0]];
      }
    }
    const next = this.bag.shift()!;
    this.lastPicked = next;
    return next;
  }

  private targetFor(gameId: SingleGameId, speedLevel: number): number {
    if (gameId === 'stroop') return 5;
    if (gameId === 'defense') return 6 + Math.min(4, speedLevel);
    if (gameId === 'fusion') return 1;
    return 1;
  }

  private buttonModeFor(gameId: SingleGameId): ButtonMode {
    if (gameId === 'memory') return 'none';
    if (gameId === 'fusion') return 'dpad';
    return 'rgb';
  }

  private nextStage(leveledUp: boolean): void {
    if (this.destroyed || this.finished) return;
    this.unmountChild();
    this.swapping = true;

    const nextId = this.pickNextGame();
    this.activeGameId = nextId;
    const target = this.targetFor(nextId, this.speedLevel);

    this.ctx.audio.setDuck('game', 1);
    this.ctx.audio.stopBgm();
    this.ctx.audio.playCartridgeSwap();

    // Update shell button hint immediately for incoming game
    this.buttonMode = this.buttonModeFor(nextId);
    this.ctx.onButtonModeChange?.(this.buttonMode);

    this.showOverlay(nextId, target, leveledUp);

    this.later(() => {
      this.hideOverlay();
      this.swapping = false;
      this.mountChild(nextId, target);
    }, SWAP_DURATION_MS);
  }

  private mountChild(gameId: SingleGameId, targetCount: number): void {
    if (!this.stageEl || this.destroyed || this.finished) return;

    const childCtx: GameContext = {
      audio: this.ctx.audio,
      getSettings: this.ctx.getSettings,
      onFinish: () => {
        // Not used in medley mode
      },
      medley: {
        speedLevel: this.speedLevel,
        targetCount,
        onProgress: () => {
          // Child HUD shows progress directly
        },
        onScore: (delta, combo) => {
          if (delta > 0) this.score += delta;
          if (typeof combo === 'number' && combo > this.maxCombo) {
            this.maxCombo = combo;
          }
          this.updateHud();
        },
        onDamage: () => {
          this.applyDamage();
        },
        onComplete: (bonus) => {
          this.handleStageClear(bonus);
        },
      },
    };

    const child: GameController =
      gameId === 'stroop'
        ? new StroopGame(childCtx)
        : gameId === 'defense'
          ? new DefenseGame(childCtx)
          : gameId === 'fusion'
            ? new FusionGame(childCtx)
            : new MemoryGame(childCtx);

    this.activeChild = child;
    this.buttonMode = child.buttonMode;
    this.ctx.onButtonModeChange?.(this.buttonMode);
    this.ctx.audio.startBgm(gameId, 1 + Math.min(0.35, (this.speedLevel - 1) * 0.06));
    child.mount(this.stageEl);
  }

  private handleStageClear(bonus: number): void {
    if (this.destroyed || this.finished) return;
    this.score += bonus;
    this.stagesCleared += 1;
    const prevSpeed = this.speedLevel;
    this.speedLevel = 1 + Math.floor(this.stagesCleared / 2);
    const leveledUp = this.speedLevel > prevSpeed;
    this.updateHud();

    this.later(() => {
      this.nextStage(leveledUp);
    }, 320);
  }

  private applyDamage(): void {
    if (this.destroyed || this.finished) return;
    this.hearts -= 1;
    this.updateHud();
    if (this.heartsValEl) {
      this.heartsValEl.classList.remove('heart-flash');
      void this.heartsValEl.offsetWidth;
      this.heartsValEl.classList.add('heart-flash');
    }

    if (this.hearts <= 0) {
      this.finished = true;
      this.unmountChild();
      const lang = this.ctx.getSettings().lang;
      this.ctx.onFinish({
        gameId: 'medley',
        recordId: 'medley',
        score: this.score,
        maxCombo: this.maxCombo,
        detailText: t(lang, 'medley_detail', { stages: this.stagesCleared }),
      });
      return;
    }

    // Memory ends the micro-round on mistake/timeout, so swap to next cartridge smoothly
    if (this.activeGameId === 'memory') {
      this.swapping = true;
      this.later(() => {
        this.nextStage(false);
      }, 650);
    }
  }

  private showOverlay(gameId: SingleGameId, target: number, leveledUp: boolean): void {
    if (!this.overlayEl) return;
    const lang = this.ctx.getSettings().lang;
    const goalKey =
      gameId === 'stroop'
        ? 'stroop_goal'
        : gameId === 'defense'
          ? 'defense_goal'
          : gameId === 'fusion'
            ? 'fusion_goal'
            : 'memory_goal';
    const goalVal =
      gameId === 'memory'
        ? Math.min(6, 2 + Math.ceil(this.speedLevel / 2))
        : target;

    const accent =
      gameId === 'stroop'
        ? 'red'
        : gameId === 'defense'
          ? 'green'
          : gameId === 'fusion'
            ? 'prism'
            : 'blue';

    this.overlayEl.innerHTML = `
      <div class="swap-card swap-${accent}">
        <div class="swap-kicker">${t(lang, 'medley_swap')}</div>
        <div class="swap-title">${t(lang, gameTitleKey(gameId))}</div>
        <div class="swap-goal">${t(lang, goalKey, { n: goalVal })}</div>
        <div class="swap-meta">
          <span class="swap-spd">${t(lang, 'speed')} Lv.${this.speedLevel}</span>
          ${leveledUp ? `<span class="swap-up">${t(lang, 'medley_speedup')}</span>` : ''}
        </div>
      </div>
    `;
    this.overlayEl.classList.add('show');
  }

  private hideOverlay(): void {
    if (!this.overlayEl) return;
    this.overlayEl.classList.remove('show');
  }

  private applyLabels(settings: Settings): void {
    if (!this.root) return;
    const scoreLbl = this.root.querySelector('[data-role="score-lbl"]');
    const stageLbl = this.root.querySelector('[data-role="stage-lbl"]');
    const hpLbl = this.root.querySelector('[data-role="hp-lbl"]');
    if (scoreLbl) scoreLbl.textContent = t(settings.lang, 'score');
    if (stageLbl) stageLbl.textContent = t(settings.lang, 'stage');
    if (hpLbl) hpLbl.textContent = t(settings.lang, 'hearts');
  }

  private updateHud(): void {
    if (this.scoreValEl) this.scoreValEl.textContent = String(this.score);
    if (this.stageValEl) this.stageValEl.textContent = String(this.stagesCleared + 1);
    if (this.heartsValEl) {
      this.heartsValEl.textContent =
        '♥'.repeat(Math.max(0, this.hearts)) + '♡'.repeat(Math.max(0, 3 - this.hearts));
    }
  }
}
