import { RetroAudio } from './audio';
import { DefenseGame } from './games/defense';
import { FusionGame } from './games/fusion';
import { MedleyGame } from './games/medley';
import { MemoryGame } from './games/memory';
import { StroopGame } from './games/stroop';
import { colorLabel, gameTagKey, gameTitleKey, t } from './i18n';
import {
  getFusionBestSummary,
  loadRecords,
  loadSettings,
  saveGameResult,
  saveSettings,
} from './storage';
import './styles/main.css';
import {
  COLOR_SYMBOLS,
  COLORS,
  type ButtonMode,
  type ColorId,
  type FusionMode,
  type GameContext,
  type GameController,
  type GameId,
  type GameResult,
  type Settings,
} from './types';

type ViewMode = 'menu' | 'fusion-mode' | 'playing' | 'result';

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

const KEY_HINTS_RGB: Record<ColorId, string> = {
  red: 'A / 1 / ←',
  green: 'S / 2 / ↓',
  blue: 'D / 3 / →',
};

const KEY_HINTS_DPAD: readonly string[] = ['A / ←', 'S / ↓', 'D / →'] as const;

const GAME_ORDER: readonly GameId[] = [
  'stroop',
  'defense',
  'memory',
  'fusion',
  'medley',
] as const;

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
  if (gameId === 'fusion') {
    return `<svg viewBox="0 0 16 16" class="px-icon" aria-hidden="true">
      <rect x="2" y="2" width="4" height="4" fill="#FF4757"/>
      <rect x="10" y="2" width="4" height="4" fill="#3B82F6"/>
      <rect x="6" y="10" width="4" height="4" fill="#2ED573"/>
      <rect x="5" y="5" width="6" height="6" fill="#FFFFFF"/>
      <rect x="6.5" y="6.5" width="3" height="3" fill="#FFE066"/>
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
  private settingsOpen = false;
  private activeGame: GameController | null = null;
  private lastGameId: GameId = 'stroop';
  private lastFusionMode: FusionMode = 'endless';
  private lastResult: GameResult | null = null;
  private buttonMode: ButtonMode = 'rgb';

  private screenEl!: HTMLElement;
  private settingsOverlayEl!: HTMLElement;
  private btnRowEl!: HTMLElement;
  private keyHintEl!: HTMLElement;
  private brandTitleEl!: HTMLElement;
  private brandSubEl!: HTMLElement;
  private settingsBtn!: HTMLButtonElement;
  private menuBtn!: HTMLButtonElement;
  private footerBadgeEl!: HTMLElement;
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
      this.settings.drums,
      this.settings.echo,
    );

    this.buildShell();
    this.audio.setTrackChangeListener(() => this.updateFooterBadge());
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
            <button type="button" class="mini-btn mini-settings" data-role="settings-btn">⚙ 設定</button>
            <button type="button" class="mini-btn mini-menu" data-role="menu-btn">選單</button>
          </div>
        </header>

        <div class="screen-bezel">
          <div class="bezel-dots" aria-hidden="true">
            <span class="dot-r"></span>
            <span class="dot-g"></span>
            <span class="dot-b"></span>
          </div>
          <div class="lcd-screen" data-role="screen"></div>
          <div class="settings-overlay" data-role="settings-overlay" hidden></div>
          <div class="scanlines" aria-hidden="true"></div>
        </div>

        <section class="hh-controls">
          <div class="key-hint" data-role="key-hint"></div>
          <div class="rgb-btn-row" data-role="rgb-row">
            ${COLORS.map(
              (c, idx) => `
              <button
                type="button"
                class="rgb-btn rgb-btn-${c}"
                data-color="${c}"
                data-slot="${idx}"
                aria-label="${c}"
              >
                <span class="rgb-btn-sym" data-role="sym-${c}">${COLOR_SYMBOLS[c]}</span>
                <span class="rgb-btn-lbl" data-role="lbl-${c}"></span>
                <span class="rgb-btn-key" data-role="key-${c}">${KEY_HINTS_RGB[c]}</span>
              </button>
            `,
            ).join('')}
          </div>
          <div class="hh-footer" aria-hidden="true">
            <div class="speaker">
              <span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
            <div class="hh-badge" data-role="footer-badge">R·G·B 8-BIT</div>
            <div class="speaker">
              <span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
          </div>
        </section>
      </div>
    `;

    this.screenEl = this.mountEl.querySelector('[data-role="screen"]')!;
    this.settingsOverlayEl = this.mountEl.querySelector('[data-role="settings-overlay"]')!;
    this.btnRowEl = this.mountEl.querySelector('[data-role="rgb-row"]')!;
    this.keyHintEl = this.mountEl.querySelector('[data-role="key-hint"]')!;
    this.brandTitleEl = this.mountEl.querySelector('[data-role="brand-title"]')!;
    this.brandSubEl = this.mountEl.querySelector('[data-role="brand-sub"]')!;
    this.settingsBtn = this.mountEl.querySelector('[data-role="settings-btn"]')!;
    this.menuBtn = this.mountEl.querySelector('[data-role="menu-btn"]')!;
    this.footerBadgeEl = this.mountEl.querySelector('[data-role="footer-badge"]')!;

    COLORS.forEach((c, idx) => {
      const slot = idx as 0 | 1 | 2;
      const btn = this.mountEl.querySelector<HTMLButtonElement>(`[data-color="${c}"]`)!;
      this.colorBtns[c] = btn;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.audio.unlock();
        if (this.settingsOpen) return;
        if (this.view === 'playing' && this.buttonMode === 'dpad') {
          btn.classList.add('is-pressed');
          this.activeGame?.handleButtonDown?.(slot);
        } else {
          this.triggerColorInput(c);
        }
      });

      const release = () => {
        if (this.buttonMode === 'dpad') {
          btn.classList.remove('is-pressed');
          this.activeGame?.handleButtonUp?.(slot);
        }
      };
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });

    this.settingsBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.toggleSettings();
    });

    this.menuBtn.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.closeSettings();
      this.showMenu();
    });
  }

  private openSettings(): void {
    if (this.settingsOpen) return;
    this.settingsOpen = true;
    this.settingsOverlayEl.hidden = false;
    this.settingsBtn.classList.add('is-on');
    this.settingsBtn.setAttribute('aria-expanded', 'true');
    this.audio.setDuck('settings', 0.3);
    this.activeGame?.setPaused?.(true);
    this.renderSettingsMenu();
  }

  private closeSettings(): void {
    if (!this.settingsOpen) return;
    this.settingsOpen = false;
    this.settingsOverlayEl.hidden = true;
    this.settingsOverlayEl.innerHTML = '';
    this.settingsBtn.classList.remove('is-on');
    this.settingsBtn.setAttribute('aria-expanded', 'false');
    this.audio.setDuck('settings', 1);
    this.activeGame?.setPaused?.(false);
  }

  private toggleSettings(): void {
    if (this.settingsOpen) {
      this.closeSettings();
    } else {
      this.openSettings();
    }
  }

  private renderSettingsMenu(): void {
    if (!this.settingsOpen) return;
    const { lang, sfx, bgm, drums, echo, colorblind, volume, muted } = this.settings;
    const effectiveMuted = muted || volume === 0;
    const litCount = muted ? 0 : Math.ceil(volume / 20);
    const fsSupported = Boolean(document.fullscreenEnabled);
    const isFs = Boolean(document.fullscreenElement);

    const meterSegs = [0, 1, 2, 3, 4]
      .map((i) => {
        const classes = ['vol-seg'];
        if (i < litCount) classes.push('is-lit');
        if (i === 3) classes.push('seg-mid');
        if (i === 4) classes.push('seg-hi');
        return `<span class="${classes.join(' ')}"></span>`;
      })
      .join('');

    this.settingsOverlayEl.innerHTML = `
      <div class="settings-panel" role="dialog" aria-modal="true" aria-label="${t(lang, 'settings')}">
        <div class="settings-header">
          <span class="settings-title">⚙ ${t(lang, 'settings')}</span>
          <button type="button" class="mini-btn settings-close-x" data-role="st-close-x" aria-label="${t(lang, 'close')}">✕</button>
        </div>

        <div class="settings-list">
          <div class="setting-row">
            <span class="setting-lbl">${t(lang, 'volume')}</span>
            <div class="setting-vol-ctl ${effectiveMuted ? 'is-muted' : ''}">
              <button type="button" class="st-btn st-mute ${effectiveMuted ? 'is-muted' : 'is-active'}" data-role="st-mute" title="${t(lang, muted ? 'unmute' : 'mute')}">${effectiveMuted ? '🔇' : '🔊'}</button>
              <button type="button" class="st-btn st-step" data-role="st-vol-down" ${volume <= 0 ? 'disabled' : ''} title="${t(lang, 'volDown')}">−</button>
              <div class="vol-meter" aria-hidden="true">${meterSegs}</div>
              <span class="vol-val">${muted ? 'OFF' : `${volume}%`}</span>
              <button type="button" class="st-btn st-step" data-role="st-vol-up" ${volume >= 100 ? 'disabled' : ''} title="${t(lang, 'volUp')}">+</button>
            </div>
          </div>

          <div class="setting-row setting-row-quad">
            <div class="setting-pair-item">
              <span class="setting-lbl">${t(lang, 'sfxLabel')}</span>
              <button type="button" class="st-btn st-toggle ${sfx ? 'is-active' : ''}" data-role="st-sfx">${t(lang, sfx ? 'on' : 'off')}</button>
            </div>
            <div class="setting-pair-item">
              <span class="setting-lbl">${t(lang, 'bgmLabel')}</span>
              <button type="button" class="st-btn st-toggle ${bgm ? 'is-active' : ''}" data-role="st-bgm">${t(lang, bgm ? 'on' : 'off')}</button>
            </div>
            <div class="setting-pair-item">
              <span class="setting-lbl">${t(lang, 'drumsLabel')}</span>
              <button type="button" class="st-btn st-toggle ${drums ? 'is-active' : ''}" data-role="st-drums">${t(lang, drums ? 'on' : 'off')}</button>
            </div>
            <div class="setting-pair-item">
              <span class="setting-lbl">${t(lang, 'echoLabel')}</span>
              <button type="button" class="st-btn st-toggle ${echo ? 'is-active' : ''}" data-role="st-echo">${t(lang, echo ? 'on' : 'off')}</button>
            </div>
          </div>

          <div class="setting-row">
            <span class="setting-lbl">${t(lang, 'language')}</span>
            <div class="st-seg">
              <button type="button" class="st-btn st-seg-btn ${lang === 'zh' ? 'is-active-blue' : ''}" data-role="st-lang-zh">繁體中文</button>
              <button type="button" class="st-btn st-seg-btn ${lang === 'en' ? 'is-active-blue' : ''}" data-role="st-lang-en">English</button>
            </div>
          </div>

          <div class="setting-row">
            <span class="setting-lbl">${t(lang, 'colorblindLabel')}</span>
            <button type="button" class="st-btn st-toggle ${colorblind ? 'is-active' : ''}" data-role="st-cb">${t(lang, colorblind ? 'on' : 'off')}</button>
          </div>

          <div class="setting-row">
            <span class="setting-lbl">${t(lang, 'fullscreen')}</span>
            <button type="button" class="st-btn st-fs ${isFs ? 'is-active-blue' : ''}" data-role="st-fs" ${fsSupported ? '' : 'disabled'}>
              ${!fsSupported ? t(lang, 'fullscreenUnavailable') : isFs ? t(lang, 'fullscreenExit') : t(lang, 'fullscreenEnter')}
            </button>
          </div>
        </div>

        <div class="settings-footer">
          <div class="settings-hint">${t(lang, 'settingsHint')}</div>
          <button type="button" class="action-btn action-primary st-done-btn" data-role="st-done">${t(lang, 'close')}</button>
        </div>
      </div>
    `;

    this.settingsOverlayEl.querySelector('[data-role="st-close-x"]')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.closeSettings();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-done"]')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.closeSettings();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-mute"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.toggleMute();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-vol-down"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.adjustVolume(-10);
    });
    this.settingsOverlayEl.querySelector('[data-role="st-vol-up"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.adjustVolume(10);
    });
    this.settingsOverlayEl.querySelector('[data-role="st-sfx"]')?.addEventListener('click', () => {
      this.settings.sfx = !this.settings.sfx;
      this.audio.setSfx(this.settings.sfx);
      saveSettings(this.settings);
      if (this.settings.sfx) this.audio.playUiClick();
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-bgm"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.bgm = !this.settings.bgm;
      this.audio.setBgm(this.settings.bgm);
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-drums"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.drums = !this.settings.drums;
      this.audio.setDrums(this.settings.drums);
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-echo"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.echo = !this.settings.echo;
      this.audio.setEcho(this.settings.echo);
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-lang-zh"]')?.addEventListener('click', () => {
      if (this.settings.lang === 'zh') return;
      this.settings.lang = 'zh';
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.applyShellSettings();
      this.refreshCurrentView();
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-lang-en"]')?.addEventListener('click', () => {
      if (this.settings.lang === 'en') return;
      this.settings.lang = 'en';
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.applyShellSettings();
      this.refreshCurrentView();
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-cb"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.settings.colorblind = !this.settings.colorblind;
      saveSettings(this.settings);
      this.audio.playUiClick();
      this.applyShellSettings();
      this.activeGame?.onSettingsChange?.(this.settings);
      this.renderSettingsMenu();
    });
    this.settingsOverlayEl.querySelector('[data-role="st-fs"]')?.addEventListener('click', () => {
      this.audio.playUiClick();
      this.toggleFullscreen();
    });
  }

  private toggleMute(): void {
    this.settings.muted = !this.settings.muted;
    this.audio.setMuted(this.settings.muted);
    saveSettings(this.settings);
    if (!this.settings.muted) {
      this.audio.playUiClick();
    }
    if (this.settingsOpen) this.renderSettingsMenu();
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
    if (!this.settings.muted && next > 0) {
      this.audio.playUiClick();
    }
    if (this.settingsOpen) this.renderSettingsMenu();
  }

  private toggleFullscreen(): void {
    if (!document.fullscreenEnabled) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  }

  private bindGlobalEvents(): void {
    const unlockOnce = () => {
      this.audio.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });

    document.addEventListener('fullscreenchange', () => {
      document.body.classList.toggle('is-fullscreen', Boolean(document.fullscreenElement));
      if (this.settingsOpen) this.renderSettingsMenu();
    });

    window.addEventListener('keyup', (e) => {
      if (this.view === 'playing' && this.activeGame) {
        this.activeGame.handleKeyUp?.(e);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.audio.unlock();

      if (e.code === 'Escape') {
        if (this.settingsOpen) {
          e.preventDefault();
          this.audio.playUiClick();
          this.closeSettings();
          return;
        }
        if (this.view !== 'menu') {
          e.preventDefault();
          this.audio.playUiClick();
          this.showMenu();
          return;
        }
      }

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
      if (e.code === 'KeyF') {
        e.preventDefault();
        this.toggleFullscreen();
        return;
      }

      if (this.settingsOpen) return;

      if (this.view === 'fusion-mode') {
        if (e.code === 'Digit1' || e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playCartridgeSwap();
          this.startGame('fusion', 'endless');
        } else if (e.code === 'Digit2' || e.code === 'ArrowRight' || e.code === 'ArrowDown') {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playCartridgeSwap();
          this.startGame('fusion', 'timed');
        }
        return;
      }

      if (this.view === 'result') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          this.audio.unlock();
          this.audio.playUiClick();
          this.startGame(this.lastGameId, this.lastFusionMode);
        }
        return;
      }

      if (this.view === 'playing' && this.activeGame) {
        this.audio.unlock();
        // Give active game priority (Game 3 QWE/ASD/ZXC & Game 4 D-pad/Hard Drop)
        if (this.activeGame.handleKeyDown(e)) {
          return;
        }
        if (this.buttonMode === 'rgb') {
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
    if (this.view === 'playing' && this.activeGame && this.buttonMode === 'rgb') {
      this.activeGame.handleColorPress(color);
    } else if (this.view === 'menu' || this.view === 'fusion-mode') {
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

  private setButtonMode(mode: ButtonMode): void {
    this.buttonMode = mode;
    this.btnRowEl.classList.toggle('is-dimmed', mode === 'none');
    this.btnRowEl.classList.toggle('is-dpad', mode === 'dpad');
    this.renderButtonLabels();
    this.updateKeyHint();
  }

  private renderButtonLabels(): void {
    const { lang, colorblind } = this.settings;
    const isDpad = this.buttonMode === 'dpad';
    const dpadSyms = ['◀', '▼', '▶'];
    const dpadLbls = [
      t(lang, 'dpad_left'),
      t(lang, 'dpad_down'),
      t(lang, 'dpad_right'),
    ];

    COLORS.forEach((c, idx) => {
      const lbl = this.mountEl.querySelector(`[data-role="lbl-${c}"]`);
      const sym = this.mountEl.querySelector(`[data-role="sym-${c}"]`);
      const key = this.mountEl.querySelector(`[data-role="key-${c}"]`);
      if (isDpad) {
        if (sym) {
          sym.textContent = dpadSyms[idx];
          sym.classList.add('show-sym');
        }
        if (lbl) lbl.textContent = dpadLbls[idx];
        if (key) key.textContent = KEY_HINTS_DPAD[idx];
      } else {
        if (sym) {
          sym.textContent = COLOR_SYMBOLS[c];
          sym.classList.toggle('show-sym', colorblind);
        }
        if (lbl) lbl.textContent = colorLabel(lang, c);
        if (key) key.textContent = KEY_HINTS_RGB[c];
      }
    });
  }

  private updateKeyHint(): void {
    const lang = this.settings.lang;
    if (this.view === 'playing' && this.buttonMode === 'none') {
      this.keyHintEl.textContent = t(lang, 'keys_memory_hint');
    } else if (this.view === 'playing' && this.buttonMode === 'dpad') {
      this.keyHintEl.textContent = t(lang, 'keys_fusion_hint');
    } else if (this.view === 'result') {
      this.keyHintEl.textContent = t(lang, 'press_enter_retry');
    } else if (this.view === 'menu' || this.view === 'fusion-mode') {
      this.keyHintEl.textContent = t(lang, 'footer_tip');
    } else {
      this.keyHintEl.textContent = t(lang, 'keys_rgb_hint');
    }
  }

  private applyShellSettings(): void {
    const { lang } = this.settings;
    document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';

    this.brandTitleEl.textContent = t(lang, 'appTitle');
    this.brandSubEl.textContent = t(lang, 'appSubtitle');
    this.settingsBtn.textContent = `⚙ ${t(lang, 'settings')}`;
    this.settingsBtn.setAttribute('aria-expanded', String(this.settingsOpen));
    this.menuBtn.textContent = t(lang, 'menu');
    this.menuBtn.disabled = this.view === 'menu';

    this.renderButtonLabels();
    this.updateKeyHint();
  }

  private refreshCurrentView(): void {
    if (this.view === 'menu') {
      this.renderMenu();
    } else if (this.view === 'fusion-mode') {
      this.renderFusionModeSelect();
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

  private updateFooterBadge(): void {
    if (!this.footerBadgeEl) return;
    const title = this.audio.getActiveTrackTitle();
    if (title) {
      this.footerBadgeEl.textContent = `♪ ${title}`;
      this.footerBadgeEl.classList.add('is-playing');
    } else {
      this.footerBadgeEl.textContent = 'R·G·B 8-BIT';
      this.footerBadgeEl.classList.remove('is-playing');
    }
  }

  private showMenu(): void {
    this.unmountActiveGame();
    this.audio.setDuck('game', 1);
    this.audio.startBgm('menu', 1);
    this.view = 'menu';
    this.setButtonMode('rgb');
    this.menuBtn.disabled = true;
    this.renderMenu();
    this.updateKeyHint();
  }

  private renderMenu(): void {
    const lang = this.settings.lang;
    const records = loadRecords();

    const cardsHtml = GAME_ORDER.map((id) => {
      const rec =
        id === 'fusion' ? getFusionBestSummary(records) : records[id];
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
        if (gameId === 'fusion') {
          this.audio.playUiClick();
          this.showFusionModeSelect();
          return;
        }
        this.audio.playCartridgeSwap();
        this.startGame(gameId);
      });
    });
  }

  private showFusionModeSelect(): void {
    this.unmountActiveGame();
    this.view = 'fusion-mode';
    this.menuBtn.disabled = false;
    this.setButtonMode('rgb');
    this.renderFusionModeSelect();
  }

  private renderFusionModeSelect(): void {
    const lang = this.settings.lang;
    const records = loadRecords();
    const endRec = records.fusion_endless;
    const timRec = records.fusion_timed;

    this.screenEl.innerHTML = `
      <div class="mode-select-view">
        <div class="mode-header">
          <div class="mode-icon">${pixelIconSvg('fusion')}</div>
          <div class="mode-title">${t(lang, 'game_fusion_title')}</div>
          <div class="mode-sub">${t(lang, 'fusion_select_mode')}</div>
        </div>
        <div class="mode-cards">
          <button type="button" class="mode-card mode-endless" data-mode="endless">
            <div class="mode-card-top">
              <span class="mode-card-name">∞ ${t(lang, 'fusion_endless')}</span>
              <span class="cart-rank ${endRec.bestRank === '-' ? 'rank-none' : `rank-${endRec.bestRank}`}">${endRec.bestRank}</span>
            </div>
            <div class="mode-card-desc">${t(lang, 'fusion_endless_desc')}</div>
            <div class="mode-card-best">${t(lang, 'highScore')} ${endRec.highScore}</div>
          </button>

          <button type="button" class="mode-card mode-timed" data-mode="timed">
            <div class="mode-card-top">
              <span class="mode-card-name">⏱ ${t(lang, 'fusion_timed')}</span>
              <span class="cart-rank ${timRec.bestRank === '-' ? 'rank-none' : `rank-${timRec.bestRank}`}">${timRec.bestRank}</span>
            </div>
            <div class="mode-card-desc">${t(lang, 'fusion_timed_desc')}</div>
            <div class="mode-card-best">${t(lang, 'highScore')} ${timRec.highScore}</div>
          </button>
        </div>
        <button type="button" class="action-btn mode-back-btn" data-role="mode-back">${t(lang, 'menu')}</button>
      </div>
    `;

    this.screenEl.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mode as FusionMode;
        this.audio.unlock();
        this.audio.playCartridgeSwap();
        this.startGame('fusion', mode);
      });
    });

    this.screenEl.querySelector('[data-role="mode-back"]')?.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.playUiClick();
      this.showMenu();
    });
  }

  private startGame(gameId: GameId, fusionMode?: FusionMode): void {
    this.closeSettings();
    this.unmountActiveGame();
    this.view = 'playing';
    this.lastGameId = gameId;
    if (fusionMode) this.lastFusionMode = fusionMode;
    this.lastResult = null;
    this.menuBtn.disabled = false;

    const ctx: GameContext = {
      audio: this.audio,
      getSettings: () => this.settings,
      fusionMode: gameId === 'fusion' ? (fusionMode ?? this.lastFusionMode) : undefined,
      onFinish: (raw) => {
        this.handleGameFinish(raw);
      },
      onButtonModeChange: (mode) => {
        this.setButtonMode(mode);
      },
    };

    const controller: GameController =
      gameId === 'stroop'
        ? new StroopGame(ctx)
        : gameId === 'defense'
          ? new DefenseGame(ctx)
          : gameId === 'memory'
            ? new MemoryGame(ctx)
            : gameId === 'fusion'
              ? new FusionGame(ctx)
              : new MedleyGame(ctx);

    this.activeGame = controller;
    this.setButtonMode(controller.buttonMode);
    this.audio.setDuck('game', 1);
    if (gameId !== 'medley') {
      this.audio.startBgm(gameId, 1);
    }
    controller.mount(this.screenEl);
  }

  private handleGameFinish(raw: Omit<GameResult, 'rank' | 'isNewRecord'>): void {
    this.unmountActiveGame();
    this.audio.setDuck('game', 1);
    this.audio.stopBgm();
    this.audio.playGameOver();

    const { rank, isNewRecord } = saveGameResult(raw.recordId, raw.score, raw.maxCombo);
    const result: GameResult = {
      ...raw,
      rank,
      isNewRecord,
    };
    this.lastResult = result;
    this.view = 'result';
    this.setButtonMode('rgb');
    this.renderResult(result);
    this.updateKeyHint();
  }

  private renderResult(res: GameResult): void {
    const lang = this.settings.lang;
    const records = loadRecords();
    const best = records[res.recordId].highScore;
    const modeTag =
      res.gameId === 'fusion' && res.fusionMode
        ? ` · ${t(lang, res.fusionMode === 'timed' ? 'fusion_timed' : 'fusion_endless')}`
        : '';

    this.screenEl.innerHTML = `
      <div class="result-view">
        <div class="result-kicker">${t(lang, gameTitleKey(res.gameId))}${modeTag}</div>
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
      this.startGame(res.gameId, res.fusionMode);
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
