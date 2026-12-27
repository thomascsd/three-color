import { colorLabel, t } from '../i18n';
import {
  COLOR_PALETTE,
  COLORS,
  type ColorId,
  type GameContext,
  type GameController,
  type Settings,
} from '../types';

type StroopRule = 'ink' | 'word';

interface StroopQuestion {
  wordColor: ColorId;
  inkColor: ColorId;
  rule: StroopRule;
}

const SINGLE_TOTAL_MS = 60_000;
const WRONG_PENALTY_MS = 2_000;

export class StroopGame implements GameController {
  public readonly id = 'stroop' as const;
  public readonly buttonMode = 'rgb' as const;

  private ctx: GameContext;
  private root: HTMLElement | null = null;
  private ruleBadgeEl: HTMLElement | null = null;
  private wordEl: HTMLElement | null = null;
  private cardEl: HTMLElement | null = null;
  private qTimerFillEl: HTMLElement | null = null;
  private scoreValEl: HTMLElement | null = null;
  private comboValEl: HTMLElement | null = null;
  private timeOrGoalValEl: HTMLElement | null = null;
  private timeOrGoalLabelEl: HTMLElement | null = null;
  private bannerEl: HTMLElement | null = null;
  private floatEl: HTMLElement | null = null;

  private destroyed = false;
  private finished = false;
  private paused = false;
  private hurryUp = false;
  private rafId: number | null = null;
  private lastTs = 0;

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private correctCount = 0;
  private totalRemainingMs = SINGLE_TOTAL_MS;

  private currentQ: StroopQuestion | null = null;
  private qDurationMs = 3000;
  private qRemainingMs = 3000;

  private bannerTimer: number | null = null;
  private shakeTimer: number | null = null;
  private floatTimer: number | null = null;

  constructor(ctx: GameContext) {
    this.ctx = ctx;
  }

  public mount(container: HTMLElement): void {
    this.destroyed = false;
    this.finished = false;
    const settings = this.ctx.getSettings();
    const isMedley = Boolean(this.ctx.medley);

    const wrap = document.createElement('div');
    wrap.className = 'game-view stroop-view';
    wrap.innerHTML = `
      <div class="lcd-hud ${isMedley ? 'hud-compact' : ''}">
        ${
          isMedley
            ? ''
            : `<div class="hud-cell"><span class="hud-label" data-role="score-lbl"></span><span class="hud-val" data-role="score">0</span></div>`
        }
        <div class="hud-cell"><span class="hud-label" data-role="combo-lbl"></span><span class="hud-val" data-role="combo">0</span></div>
        <div class="hud-cell"><span class="hud-label" data-role="goal-lbl"></span><span class="hud-val" data-role="goal"></span></div>
      </div>
      <div class="stroop-stage" data-role="card">
        <div class="stroop-rule-badge" data-role="rule"></div>
        <div class="stroop-word-wrap">
          <div class="stroop-word" data-role="word"></div>
          <div class="float-pop" data-role="float"></div>
        </div>
        <div class="stroop-q-timer">
          <div class="stroop-q-timer-fill" data-role="qfill"></div>
        </div>
        <div class="stroop-banner" data-role="banner"></div>
      </div>
    `;

    container.replaceChildren(wrap);
    this.root = wrap;
    this.ruleBadgeEl = wrap.querySelector('[data-role="rule"]');
    this.wordEl = wrap.querySelector('[data-role="word"]');
    this.cardEl = wrap.querySelector('[data-role="card"]');
    this.qTimerFillEl = wrap.querySelector('[data-role="qfill"]');
    this.scoreValEl = wrap.querySelector('[data-role="score"]');
    this.comboValEl = wrap.querySelector('[data-role="combo"]');
    this.timeOrGoalValEl = wrap.querySelector('[data-role="goal"]');
    this.timeOrGoalLabelEl = wrap.querySelector('[data-role="goal-lbl"]');
    this.bannerEl = wrap.querySelector('[data-role="banner"]');
    this.floatEl = wrap.querySelector('[data-role="float"]');

    this.applyLabels(settings);
    this.nextQuestion(true);
    this.updateHud();

    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public unmount(): void {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    if (this.shakeTimer !== null) window.clearTimeout(this.shakeTimer);
    if (this.floatTimer !== null) window.clearTimeout(this.floatTimer);
    this.bannerTimer = null;
    this.shakeTimer = null;
    this.floatTimer = null;
    this.root = null;
  }

  public onSettingsChange(settings: Settings): void {
    this.applyLabels(settings);
    this.renderQuestion(settings);
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public handleKeyDown(_e: KeyboardEvent): boolean {
    return false;
  }

  public handleColorPress(color: ColorId): void {
    if (this.destroyed || this.finished || this.paused || !this.currentQ) return;

    const expected =
      this.currentQ.rule === 'ink' ? this.currentQ.inkColor : this.currentQ.wordColor;
    const isCorrect = color === expected;

    if (isCorrect) {
      const ratio = Math.max(0, Math.min(1, this.qRemainingMs / this.qDurationMs));
      const gain = 100 + Math.round(ratio * 60) + this.combo * 15;
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.correctCount += 1;
      this.score += gain;

      this.ctx.audio.playCorrect(this.combo);
      this.showFloat(`+${gain}`, '#7BED9F');
      this.flashCard('hit');

      if (this.ctx.medley) {
        this.ctx.medley.onScore(gain, this.combo);
        this.ctx.medley.onProgress(this.correctCount, this.ctx.medley.targetCount);
        if (this.correctCount >= this.ctx.medley.targetCount) {
          this.finished = true;
          this.ctx.audio.playStageClear();
          this.ctx.medley.onComplete(150);
          return;
        }
      }

      this.updateHud();
      this.nextQuestion(false);
    } else {
      this.handleMistake(false);
    }
  }

  private handleMistake(isTimeout: boolean): void {
    if (this.destroyed || this.finished) return;
    const lang = this.ctx.getSettings().lang;
    this.combo = 0;
    this.ctx.audio.playWrong();
    this.flashCard('miss');

    if (isTimeout) {
      this.showFloat(t(lang, 'stroop_timeout'), '#FF8590');
    } else {
      this.showFloat(this.ctx.medley ? '-1 HP' : '-2.0s', '#FF4757');
    }

    if (this.ctx.medley) {
      this.ctx.medley.onScore(0, 0);
      this.ctx.medley.onDamage();
      this.updateHud();
      this.nextQuestion(false);
      return;
    }

    this.totalRemainingMs = Math.max(0, this.totalRemainingMs - WRONG_PENALTY_MS);
    this.updateHud();
    if (this.totalRemainingMs <= 0) {
      this.finishSingle();
      return;
    }
    this.nextQuestion(false);
  }

  private nextQuestion(isFirst: boolean): void {
    const settings = this.ctx.getSettings();
    const speedLevel = this.ctx.medley?.speedLevel ?? 1;
    const prev = this.currentQ;

    let rule: StroopRule = 'ink';
    if (this.ctx.medley) {
      if (speedLevel >= 2) {
        rule = Math.random() < 0.55 ? 'ink' : 'word';
      } else {
        rule = this.correctCount >= 2 ? (Math.random() < 0.45 ? 'word' : 'ink') : 'ink';
      }
    } else {
      rule = this.correctCount < 5 ? 'ink' : Math.random() < 0.6 ? 'ink' : 'word';
    }

    let wordColor: ColorId = 'red';
    let inkColor: ColorId = 'blue';
    for (let attempt = 0; attempt < 10; attempt++) {
      wordColor = COLORS[Math.floor(Math.random() * COLORS.length)];
      const mismatch = Math.random() < 0.8;
      if (mismatch) {
        const others = COLORS.filter((c) => c !== wordColor);
        inkColor = others[Math.floor(Math.random() * others.length)];
      } else {
        inkColor = wordColor;
      }
      if (
        !prev ||
        prev.wordColor !== wordColor ||
        prev.inkColor !== inkColor ||
        prev.rule !== rule
      ) {
        break;
      }
    }

    this.currentQ = { wordColor, inkColor, rule };
    this.qDurationMs = Math.max(
      1150,
      3000 - this.combo * 85 - (speedLevel - 1) * 260,
    );
    this.qRemainingMs = this.qDurationMs;

    this.renderQuestion(settings);

    if (!isFirst && prev && prev.rule !== rule) {
      this.ctx.audio.playRuleFlip();
      this.showBanner(t(settings.lang, 'stroop_rule_flip'));
    }
  }

  private renderQuestion(settings: Settings): void {
    if (!this.currentQ || !this.wordEl || !this.ruleBadgeEl) return;
    const { wordColor, inkColor, rule } = this.currentQ;

    // Colorblind rule: NEVER show ▲/●/■ on the Stroop prompt word itself
    this.wordEl.textContent = colorLabel(settings.lang, wordColor);
    this.wordEl.style.color = COLOR_PALETTE[inkColor].main;
    this.wordEl.style.textShadow = `3px 3px 0 ${COLOR_PALETTE[inkColor].dark}, 0 0 14px ${COLOR_PALETTE[inkColor].main}55`;

    this.ruleBadgeEl.textContent =
      rule === 'ink'
        ? t(settings.lang, 'stroop_rule_ink')
        : t(settings.lang, 'stroop_rule_word');
    this.ruleBadgeEl.className = `stroop-rule-badge rule-${rule}`;
  }

  private applyLabels(settings: Settings): void {
    if (!this.root) return;
    const scoreLbl = this.root.querySelector('[data-role="score-lbl"]');
    const comboLbl = this.root.querySelector('[data-role="combo-lbl"]');
    if (scoreLbl) scoreLbl.textContent = t(settings.lang, 'score');
    if (comboLbl) comboLbl.textContent = t(settings.lang, 'combo');
    if (this.timeOrGoalLabelEl) {
      this.timeOrGoalLabelEl.textContent = this.ctx.medley
        ? t(settings.lang, 'stage')
        : t(settings.lang, 'time');
    }
  }

  private updateHud(): void {
    if (this.scoreValEl) this.scoreValEl.textContent = String(this.score);
    if (this.comboValEl) this.comboValEl.textContent = String(this.combo);
    if (this.timeOrGoalValEl) {
      if (this.ctx.medley) {
        this.timeOrGoalValEl.textContent = `${this.correctCount}/${this.ctx.medley.targetCount}`;
      } else {
        const secs = Math.ceil(this.totalRemainingMs / 100) / 10;
        this.timeOrGoalValEl.textContent = `${secs.toFixed(1)}s`;
        this.timeOrGoalValEl.classList.toggle('hud-danger', this.totalRemainingMs <= 10_000);
      }
    }
  }

  private showBanner(text: string): void {
    if (!this.bannerEl) return;
    this.bannerEl.textContent = text;
    this.bannerEl.classList.add('show');
    if (this.bannerTimer !== null) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.bannerEl?.classList.remove('show');
      this.bannerTimer = null;
    }, 680);
  }

  private showFloat(text: string, color: string): void {
    if (!this.floatEl) return;
    this.floatEl.textContent = text;
    this.floatEl.style.color = color;
    this.floatEl.classList.remove('pop');
    void this.floatEl.offsetWidth;
    this.floatEl.classList.add('pop');
    if (this.floatTimer !== null) window.clearTimeout(this.floatTimer);
    this.floatTimer = window.setTimeout(() => {
      this.floatEl?.classList.remove('pop');
      this.floatTimer = null;
    }, 520);
  }

  private flashCard(kind: 'hit' | 'miss'): void {
    if (!this.cardEl) return;
    this.cardEl.classList.remove('card-hit', 'card-miss');
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add(kind === 'hit' ? 'card-hit' : 'card-miss');
    if (this.shakeTimer !== null) window.clearTimeout(this.shakeTimer);
    this.shakeTimer = window.setTimeout(() => {
      this.cardEl?.classList.remove('card-hit', 'card-miss');
      this.shakeTimer = null;
    }, 240);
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
      gameId: 'stroop',
      recordId: 'stroop',
      score: this.score,
      maxCombo: this.maxCombo,
      detailText: t(lang, 'stroop_detail', { correct: this.correctCount }),
    });
  }

  private loop = (ts: number): void => {
    if (this.destroyed || this.finished) return;
    if (this.paused) {
      this.lastTs = ts;
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }
    const rawDt = ts - this.lastTs;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 80);

    if (!this.ctx.medley) {
      this.totalRemainingMs = Math.max(0, this.totalRemainingMs - dt);
      if (this.totalRemainingMs <= 10_000 && !this.hurryUp) {
        this.hurryUp = true;
        this.ctx.audio.setTempo(1.18);
      }
      if (this.totalRemainingMs <= 0) {
        this.updateHud();
        this.finishSingle();
        return;
      }
    }

    this.qRemainingMs = Math.max(0, this.qRemainingMs - dt);
    if (this.qTimerFillEl) {
      const pct = Math.max(0, Math.min(100, (this.qRemainingMs / this.qDurationMs) * 100));
      this.qTimerFillEl.style.width = `${pct}%`;
      this.qTimerFillEl.style.backgroundColor =
        pct > 45 ? '#2ED573' : pct > 22 ? '#FFA502' : '#FF4757';
    }

    this.updateHud();

    if (this.qRemainingMs <= 0) {
      this.handleMistake(true);
      if (this.finished) return;
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}
