import { RetroAudio } from './audio';
import { DefenseGame } from './games/defense';
import { MedleyGame } from './games/medley';
import { MemoryGame } from './games/memory';
import { StroopGame } from './games/stroop';
import { colorLabel, gameTagKey, gameTitleKey, t } from './i18n';
import { loadRecords, loadSettings, saveGameResult, saveSettings } from './storage';
import './styles/main.css';
import {
  COLOR_SYMBOLS,
  COLORS,
  type ColorId,
  type GameContext,
  type GameController,
  type GameId,
  type GameResult,
  type Settings,
} from './types';

type ViewMode = 'menu' | 'playing' | 'result';

const KEY_TO_COLOR: Record<string, ColorId> = {
  KeyA: 'red',
  Digit1: 'red',
  ArrowLeft: 'red',
  KeyS: 'green',
  Digit2: 'green',
  ArrowDown: 'green',
  KeyD: 'blue',
  Digit3: 'blue',
  ArrowRight: 'blue',
};

const KEY_HINTS: Record<ColorId, string> = {
  red: 'A / 1 / ←',
  green: 'S / 2 / ↓',
  blue: 'D / 3 / →',
};

const GAME_ORDER: readonly GameId[] = ['stroop', 'defense', 'memory', 'medley'] as const;

function pixelIconSvg(gameId: GameId): string {
  if (gameId === 'stroop') {
    return `<svg viewBox="0 0 16 16" class="px-icon" aria-hidden="true">
      <rect x="2" y="2" width="12" height="3" fill="#FF4757"/>
      <rect x="6.5" y="5" width="3" height="9" fill="#3B82F6"/>
      <rect x="3" y="12" width="10" height="2" fill="#2ED573"/>
    </svg>`;
  }
  if (gameId === 'defense') {
    return `<svg viewBox="0 0 16 16" class="px-icon" aria-hidden="true">
      <rect x="2" y="2" width="3" height="3" fill="#FF4757"/>
      <rect x="6.5" y="5" width="3" height="3" fill="#2ED573"/>
      <rect x="11" y="3" width="3" height="3" fill="#3B82F6"/>
      <rect x="1" y="11" width="14" height="2" fill="#FFFFFF"/>
      <rect x="6.5" y="9" width="3" height="2" fill="#FFE066"/>
    </svg>`;
  }
  if (gameId === 'memory') {
    return `<svg viewBox="0 0 16 16" class="px-icon" aria-hidden="true">
      <rect x="2" y="2" width="3" height="3" fill="#FF4757"/>
      <rect x="6.5" y="2" width="3" height="3" fill="#2ED573"/>
      <rect x="11" y="2" width="3" height="3" fill="#3B82F6"/>
      <rect x="2" y="6.5" width="3" height="3" fill="#FF8590"/>
      <rect x="6.5" y="6.5" width="3" height="3" fill="#FFFFFF"/>
      <rect x="11" y="6.5" width="3" height="3" fill="#3B82F6"/>
      <rect x="2" y="11" width="3" height="3" fill="#A61C2B"/>
      <rect x="6.5" y="11" width="3" height="3" fill="#2ED573"/>
      <rect x="11" y="11" width="3" height="3" fill="#82B1FF"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 16 16" class="px-icon" aria-hidden="true">
    <rect x="6.5" y="1" width="3" height="3" fill="#FFE066"/>
    <rect x="4" y="4" width="8" height="3" fill="#FF4757"/>
    <rect x="1" y="7" width="14" height="3" fill="#2ED573"/>
    <rect x="3" y="10" width="10" height="3" fill="#3B82F6"/>
    <rect x="5" y="13" width="2" height="2" fill="#FFE066"/>
    <rect x="9" y="13" width="2" height="2" fill="#FFE066"/>
  </svg>`;
}

class RgbPocketApp {
  private mountEl: HTMLElement;
  private settings: Settings;
  private audio: RetroAudio;
  private view: ViewMode = 'menu';
  private activeGame: GameController | null = null;
  private lastGameId: GameId = 'stroop';
  private lastResult: GameResult | null = null;
  private rgbButtonsEnabled = true;

  private screenEl!: HTMLElement;
  private btnRowEl!: HTMLElement;
  private keyHintEl!: HTMLElement;
  private brandTitleEl!: HTMLElement;
  private brandSubEl!: HTMLElement;
  private menuBtn!: HTMLButtonElement;
  private sfxBtn!: HTMLButtonElement;
  private bgmBtn!: HTMLButtonElement;
  private langBtn!: HTMLButtonElement;
  private cbBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private volDownBtn!: HTMLButtonElement;
  private volUpBtn!: HTMLButtonElement;
  private volValEl!: HTMLElement;
  private volSegs: HTMLElement[] = [];
  private volBarEl!: HTMLElement;
  private colorBtns: Record<ColorId, HTMLButtonElement> = {} as Record<
    ColorId,
    HTMLButtonElement
  >;
  private btnFlashTimers: Partial<Record<ColorId, number>> = {};

  constructor(mountEl: HTMLElement) {
    this.mountEl = mountEl;
    this.settings = loadSettings();
    this.audio = new RetroAudio(
      this.settings.sfx,
      this.settings.bgm,
      this.settings.volume,
      this.settings.muted,
    );

    this.buildShell();
    this.bindGlobalEvents();
    this.applyShellSettings();
    this.showMenu();
  }

  private buildShell(): void {
    this.mountEl.innerHTML = `
      <div class="handheld" data-role="handheld">
        <header class="hh-top">
          <div class="hh-power">
            <span class="power-led" aria-hidden="true"></span>
            <span class="power-label">POWER</span>
          </div>
          <div class="hh-brand">
            <span class="brand-title" data-role="brand-title">RGB POCKET</span>
            <span class="brand-sub" data-role="brand-sub">三原色像素合輯</span>
          </div>
          <div class="hh-toggles">
            <button type="button" class="mini-btn" data-role="sfx-btn" title="SFX">SFX</button>
            <button type="button" class="mini-btn" data-role="bgm-btn" title="BGM">BGM</button>
            <button type="button" class="mini-btn" data-role="lang-btn" title="Language">繁/EN</button>
            <button type="button" class="mini-btn" data-role="cb-btn" title="Colorblind Symbols">▲●■</button>
            <button type="button" class="mini-btn mini-menu" data-role="menu-btn">選單</button>
          </div>
          <div class="vol-bar" data-role="vol-bar">
            <button type="button" class="mini-btn vol-btn vol-mute" data-role="mute-btn" aria-label="Mute">🔊</button>
            <button type="button" class="mini-btn vol-btn" data-role="vol-down-btn" aria-label="Volume down">−</button>
            <div class="vol-meter" data-role="vol-meter" aria-hidden="true">
              <span class="vol-seg"></span>
              <span class="vol-seg"></span>
              <span class="vol-seg"></span>
              <span class="vol-seg"></span>
              <span class="vol-seg"></span>
            </div>
            <span class="vol-val" data-role="vol-val">80%</span>
            <button type="button" class="mini-btn vol-btn" data-role="vol-up-btn" aria-label="Volume up">+</button>
          </div>
        </header>

        <div class="screen-bezel">
          <div class="bezel-dots" aria-hidden="true">
            <span class="dot-r"></span>
            <span class="dot-g"></span>
            <span class="dot-b"></span>
          </div>
          <div class="lcd-screen" data-role="screen"></div>
          <div class="scanlines" aria-hidden="true"></div>
        </div>

        <section class="hh-controls">
          <div class="key-hint" data-role="key-hint"></div>
          <div class="rgb-btn-row" data-role="rgb-row">
            ${COLORS.map(
              (c) => `
              <button
                type="button"
                class="rgb-btn rgb-btn-${c}"
                data-color="${c}"
                aria-label="${c}"
              >
                <span class="rgb-btn-sym" data-role="sym-${c}">${COLOR_SYMBOLS[c]}</span>
                <span class="rgb-btn-lbl" data-role="lbl-${c}"></span>
                <span class="rgb-btn-key">${KEY_HINTS[c]}</span>
              </button>
            `,
            ).join('')}
          </div>
          <div class="hh-footer" aria-hidden="true">
            <div class="speaker">
              <span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
            <div class="hh-badge">R·G·B 8-BIT</div>
            <div class="speaker">
              <span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
        </section>
      </div>
    `;

    this.screenEl = this.mountEl.querySelector('[data-role="screen"]')!;
    this.btnRowEl = this.mountEl.querySelector('[data-role="rgb-row"]')!;
    this.keyHintEl = this.mountEl.querySelector('[data-role="key-hint"]')!;
    this.brandTitleEl = this.mountEl.querySelector('[data-role="brand-title"]')!;
    this.brandSubEl = this.mountEl.querySelector('[data-role="brand-sub"]')!;
    this.sfxBtn = this.mountEl.querySelector('[data-role="sfx-btn"]')!;
    this.bgmBtn = this.mountEl.querySelector('[data-role="bgm-btn"]')!;
    this.langBtn = this.mountEl.querySelector('[data-role="lang-btn"]')!;
    this.cbBtn = this.mountEl.querySelector('[data-role="cb-btn"]')!;
    this.menuBtn = this.mountEl.querySelector('[data-role="menu-btn"]')!;
    this.volBarEl = this.mountEl.querySelector('[data-role="vol-bar"]')!;
    this.muteBtn = this.mountEl.querySelector('[data-role="mute-btn"]')!;
    this.volDownBtn = this.mountEl.querySelector('[data-role="vol-down-btn"]')!;
    this.volUpBtn = this.mountEl.querySelector('[data-role="vol-up-btn"]')!;
    this.volValEl = this.mountEl.querySelector('[data-role="vol-val"]')!;
    this.volSegs = Array.from(this.mountEl.querySelectorAll('.vol-seg'));

    for (const c of COLORS) {
      this.colorBtns[c] = this.mountEl.querySelector(`[data-color="${c}"]`)!;
      this.colorBtns[c].addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        this.triggerColorInput(c);
      });
    }

    this.sfxBtn.addEventListener('click', () => {
      this.settings.sfx = !this.settings.sfx;
      this.audio.setSfx(this.settings.sfx);
      saveSettings(this.settings);
      if (this.settings.sfx) this.audio.playUiClick();
      this.applyShellSettings();
    });

    this.bgmBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.bgm = !this.settings.bgm;
      this.audio.setBgm(this.settings.bgm);
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.applyShellSettings();
    });

    this.langBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.lang = this.settings.lang === 'zh' ? 'en' : 'zh';
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.applyShellSettings();
      this.refreshCurrentView();
    });

    this.cbBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.colorblind = !this.settings.colorblind;
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.applyShellSettings();
      this.activeGame?.onSettingsChange?.(this.settings);
    });

    this.menuBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.showMenu();
    });

    this.muteBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.toggleMute();
    });

    this.volDownBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.adjustVolume(-10);
    });

    this.volUpBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.adjustVolume(10);
    });
  }

  private toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.audio.setMuted(this.settings.muted);
    saveSettings(this.settings);
    this.applyShellSettings();
    if (!this.settings.muted) {
      this.audio.playUiClick();
    }
  }

  private adjustVolume(delta: number): void {
    const next = Math.max(0, Math.min(100, this.settings.volume + delta));
    if (delta > 0 && this.settings.muted) {
      this.settings.muted = false;
      this.audio.setMuted(false);
    }
    this.settings.volume = next;
    this.audio.setVolume(next);
    saveSettings(this.settings);
    this.applyShellSettings();
    if (!this.settings.muted && next > 0) {
      this.audio.playUiClick();
    }
  }

  private bindGlobalEvents(): void {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;

      if (e.code === 'KeyM') {
        e.preventDefault();
        this.audio.unlock();
        this.toggleMute();
        return;
      }
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') {
        e.preventDefault();
        this.audio.unlock();
        this.adjustVolume(-10);
        return;
      }
      if (e.code === 'Equal' || e.code === 'NumpadAdd') {
        e.preventDefault();
        this.audio.unlock();
        this.adjustVolume(10);
        return;
      }

      if (e.code === 'Escape' && this.view !== 'menu') {
        e.preventDefault();
        this.audio.playUiClick();
        this.showMenu();
        return;
      }

      if (this.view === 'result') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playUiClick();
          this.startGame(this.lastGameId);
        }
        return;
      }

      if (this.view === 'playing' && this.activeGame) {
        this.audio.unlock();
        // Give active game priority (e.g. Game 3 QWE/ASD/ZXC & Numpad 1-9)
        if (this.activeGame.handleKeyDown(e)) {
          return;
        }
        if (this.rgbButtonsEnabled) {
          const color = KEY_TO_COLOR[e.code];
          if (color) {
            e.preventDefault();
            this.triggerColorInput(color);
          }
        }
      }
    });
  }

  private triggerColorInput(color: ColorId): void {
    this.flashPhysicalButton(color);
    if (this.view === 'playing' && this.activeGame && this.rgbButtonsEnabled) {
      this.activeGame.handleColorPress(color);
    } else if (this.view === 'menu') {
      this.audio.playColorTone(color);
    }
  }

  private flashPhysicalButton(color: ColorId): void {
    const btn = this.colorBtns[color];
    if (!btn) return;
    btn.classList.add('is-pressed');
    const prevTimer = this.btnFlashTimers[color];
    if (prevTimer !== undefined) window.clearTimeout(prevTimer);
    this.btnFlashTimers[color] = window.setTimeout(() => {
      btn.classList.remove('is-pressed');
      delete this.btnFlashTimers[color];
    }, 120);
  }

  private setRgbButtonsMode(enabled: boolean): void {
    this.rgbButtonsEnabled = enabled;
    this.btnRowEl.classList.toggle('is-dimmed', !enabled);
    this.updateKeyHint();
  }

  private updateKeyHint(): void {
    const lang = this.settings.lang;
    if (this.view === 'playing' && !this.rgbButtonsEnabled) {
      this.keyHintEl.textContent = t(lang, 'keys_memory_hint');
    } else if (this.view === 'result') {
      this.keyHintEl.textContent = t(lang, 'press_enter_retry');
    } else if (this.view === 'menu') {
      this.keyHintEl.textContent = t(lang, 'footer_tip');
    } else {
      this.keyHintEl.textContent = t(lang, 'keys_rgb_hint');
    }
  }

  private applyShellSettings(): void {
    const { lang, sfx, bgm, colorblind, volume, muted } = this.settings;
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';

    this.brandTitleEl.textContent = t(lang, 'appTitle');
    this.brandSubEl.textContent = t(lang, 'appSubtitle');
    this.menuBtn.textContent = t(lang, 'menu');
    this.menuBtn.disabled = this.view === 'menu';

    this.sfxBtn.classList.toggle('is-on', sfx);
    this.sfxBtn.setAttribute('aria-pressed', String(sfx));
    this.bgmBtn.classList.toggle('is-on', bgm);
    this.bgmBtn.setAttribute('aria-pressed', String(bgm));
    this.cbBtn.classList.toggle('is-on', colorblind);
    this.cbBtn.setAttribute('aria-pressed', String(colorblind));
    this.langBtn.textContent = lang === 'zh' ? 'EN' : '繁中';

    const effectiveMuted = muted || volume === 0;
    this.muteBtn.textContent = effectiveMuted ? '🔇' : '🔊';
    this.muteBtn.classList.toggle('is-muted', effectiveMuted);
    this.muteBtn.classList.toggle('is-on', !effectiveMuted);
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.title = t(lang, muted ? 'unmute' : 'mute');
    this.volDownBtn.title = t(lang, 'volDown');
    this.volUpBtn.title = t(lang, 'volUp');
    this.volDownBtn.disabled = volume <= 0;
    this.volUpBtn.disabled = volume >= 100;
    this.volBarEl.classList.toggle('is-muted', effectiveMuted);
    this.volValEl.textContent = muted ? 'OFF' : `${volume}%`;

    const litCount = muted ? 0 : Math.ceil(volume / 20);
    this.volSegs.forEach((seg, idx) => {
      seg.classList.toggle('is-lit', idx < litCount);
      seg.classList.toggle('seg-hi', idx === 4);
      seg.classList.toggle('seg-mid', idx === 3);
    });

    for (const c of COLORS) {
      const lbl = this.mountEl.querySelector(`[data-role="lbl-${c}"]`);
      const sym = this.mountEl.querySelector(`[data-role="sym-${c}"]`);
      if (lbl) lbl.textContent = colorLabel(lang, c);
      if (sym) sym.classList.toggle('show-sym', colorblind);
    }

    this.updateKeyHint();
  }

  private refreshCurrentView(): void {
    if (this.view === 'menu') {
      this.renderMenu();
    } else if (this.view === 'result' && this.lastResult) {
      this.renderResult(this.lastResult);
    } else if (this.view === 'playing') {
      this.activeGame?.onSettingsChange?.(this.settings);
    }
  }

  private unmountActiveGame(): void {
    if (this.activeGame) {
      this.activeGame.unmount();
      this.activeGame = null;
    }
  }

  private showMenu(): void {
    this.unmountActiveGame();
    this.audio.stopBgm();
    this.view = 'menu';
    this.setRgbButtonsMode(true);
    this.menuBtn.disabled = true;
    this.renderMenu();
    this.updateKeyHint();
  }

  private renderMenu(): void {
    const lang = this.settings.lang;
    const records = loadRecords();

    const cardsHtml = GAME_ORDER.map((id) => {
      const rec = records[id];
      const rankClass = rec.bestRank === '-' ? 'rank-none' : `rank-${rec.bestRank}`;
      const isMedley = id === 'medley';
      return `
        <button type="button" class="cartridge cart-${id}" data-game="${id}">
          <div class="cart-grip" aria-hidden="true"><span></span><span></span><span></span></div>
          <div class="cart-label">
            <div class="cart-icon">${pixelIconSvg(id)}</div>
            <div class="cart-info">
              <div class="cart-title">${t(lang, gameTitleKey(id))}</div>
              <div class="cart-tag">${t(lang, gameTagKey(id))}</div>
              <div class="cart-meta">
                <span class="cart-best">${t(lang, 'highScore')} ${rec.highScore}</span>
                <span class="cart-rank ${rankClass}">${rec.bestRank}</span>
              </div>
            </div>
            ${isMedley ? '<span class="cart-star" aria-hidden="true">MIX</span>' : ''}
          </div>
        </button>
      `;
    }).join('');

    this.screenEl.innerHTML = `
      <div class="menu-view">
        <div class="menu-heading">
          <span class="menu-rgb-bars" aria-hidden="true">
            <i class="bar-r"></i><i class="bar-g"></i><i class="bar-b"></i>
          </span>
          <span class="menu-heading-text">${t(lang, 'mode_select')}</span>
          <span class="menu-rgb-bars" aria-hidden="true">
            <i class="bar-b"></i><i class="bar-g"></i><i class="bar-r"></i>
          </span>
        </div>
        <div class="cart-grid">${cardsHtml}</div>
      </div>
    `;

    this.screenEl.querySelectorAll<HTMLButtonElement>('.cartridge').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gameId = btn.dataset.game as GameId | undefined;
        if (!gameId) return;
        this.audio.unlock();
        this.audio.playCartridgeSwap();
        this.startGame(gameId);
      });
    });
  }

  private startGame(gameId: GameId): void {
    this.unmountActiveGame();
    this.view = 'playing';
    this.lastGameId = gameId;
    this.lastResult = null;
    this.menuBtn.disabled = false;

    const ctx: GameContext = {
      audio: this.audio,
      getSettings: () => this.settings,
      onFinish: (raw) => {
        this.handleGameFinish(raw);
      },
      onButtonModeChange: (usesRgb) => {
        this.setRgbButtonsMode(usesRgb);
      },
    };

    const controller: GameController =
      gameId === 'stroop'
        ? new StroopGame(ctx)
        : gameId === 'defense'
          ? new DefenseGame(ctx)
          : gameId === 'memory'
            ? new MemoryGame(ctx)
            : new MedleyGame(ctx);

    this.activeGame = controller;
    this.setRgbButtonsMode(controller.usesRgbButtons);
    this.audio.startBgm(1);
    controller.mount(this.screenEl);
  }

  private handleGameFinish(raw: Omit<GameResult, 'rank' | 'isNewRecord'>): void {
    this.unmountActiveGame();
    this.audio.stopBgm();
    this.audio.playGameOver();

    const { rank, isNewRecord } = saveGameResult(raw.gameId, raw.score, raw.maxCombo);
    const result: GameResult = {
      ...raw,
      rank,
      isNewRecord,
    };
    this.lastResult = result;
    this.view = 'result';
    this.setRgbButtonsMode(true);
    this.renderResult(result);
    this.updateKeyHint();
  }

  private renderResult(res: GameResult): void {
    const lang = this.settings.lang;
    const records = loadRecords();
    const best = records[res.gameId].highScore;

    this.screenEl.innerHTML = `
      <div class="result-view">
        <div class="result-kicker">${t(lang, gameTitleKey(res.gameId))}</div>
        <div class="result-title">${t(lang, 'gameOver')}</div>
        <div class="result-rank-wrap">
          <div class="result-rank rank-${res.rank}">${res.rank}</div>
          ${res.isNewRecord ? `<div class="new-record-badge">${t(lang, 'newRecord')}</div>` : ''}
        </div>
        <div class="result-stats">
          <div class="stat-box">
            <span class="stat-lbl">${t(lang, 'score')}</span>
            <span class="stat-val">${res.score}</span>
          </div>
          <div class="stat-box">
            <span class="stat-lbl">${t(lang, 'highScore')}</span>
            <span class="stat-val">${best}</span>
          </div>
          <div class="stat-box">
            <span class="stat-lbl">${t(lang, 'maxCombo')}</span>
            <span class="stat-val">${res.maxCombo}</span>
          </div>
        </div>
        <div class="result-detail">${res.detailText}</div>
        <div class="result-actions">
          <button type="button" class="action-btn action-primary" data-role="retry-btn">${t(lang, 'retry')}</button>
          <button type="button" class="action-btn" data-role="res-menu-btn">${t(lang, 'menu')}</button>
        </div>
      </div>
    `;

    this.screenEl.querySelector('[data-role="retry-btn"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playCartridgeSwap();
      this.startGame(res.gameId);
    });
    this.screenEl.querySelector('[data-role="res-menu-btn"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.showMenu();
    });
  }
}

const appRoot = document.querySelector<HTMLElement>('#app');
if (appRoot) {
  new RgbPocketApp(appRoot);
}
