import * as THREE from 'three';
import {
  ARENA_THEMES,
  BULL_SKINS,
  CUSTOM_DEFAULTS,
  DURATION_OPTIONS,
  RAMP_PROFILES,
} from './progression.js';

export class DiegeticMenu3D {
  constructor(scene, progression, callbacks) {
    this.scene = scene;
    this.progression = progression;
    this.callbacks = callbacks;

    this.root = new THREE.Group();
    this.root.name = 'DiegeticMenu3D';
    this.root.position.set(0, 1.44, 1.15);
    scene.add(this.root);

    this.state = 'MENU';
    this.view = 'main'; // 'main' | 'custom'
    this.selectedMode = 'pro';
    this.skinBrowseIndex = 0;
    this.lastResults = null;
    this.audioMuted = false;
    this.ghostEnabled = true;
    this.themeInfo = ARENA_THEMES[0];
    this.customPreset = { ...CUSTOM_DEFAULTS };

    this.mainButtons = [];
    this.customButtons = [];
    this.hoveredButton = null;

    this.mainViewGroup = new THREE.Group();
    this.customViewGroup = new THREE.Group();
    this.customViewGroup.visible = false;

    this._buildPanel();
    this._syncSkinBrowseIndex();
    this.refresh();
  }

  _syncSkinBrowseIndex() {
    const selectedId = this.progression.getSelectedSkinId();
    const idx = BULL_SKINS.findIndex((s) => s.id === selectedId);
    this.skinBrowseIndex = idx >= 0 ? idx : 0;
  }

  _buildPanel() {
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(2.32, 1.72, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x0b1222,
        roughness: 0.45,
        metalness: 0.55,
      }),
    );
    backing.position.z = -0.04;
    this.root.add(backing);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(2.38, 1.78, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      }),
    );
    trim.position.z = -0.06;
    this.root.add(trim);

    // Header banner canvas shared across views
    this.headerCanvas = document.createElement('canvas');
    this.headerCanvas.width = 1024;
    this.headerCanvas.height = 260;
    this.headerCtx = this.headerCanvas.getContext('2d');
    this.headerTex = new THREE.CanvasTexture(this.headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;

    const headerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.16, 0.52),
      new THREE.MeshBasicMaterial({ map: this.headerTex }),
    );
    headerMesh.position.set(0, 0.55, 0.01);
    this.root.add(headerMesh);

    this.root.add(this.mainViewGroup, this.customViewGroup);

    this._buildMainView();
    this._buildCustomView();
  }

  _buildMainView() {
    // Row 1: 5 Modes (Rookie, Pro, Mad Bull, Daily, Custom)
    const modeSpecs = [
      { id: 'mode_rookie', mode: 'rookie', label: 'ROOKIE', sub: 'Warmup', x: -0.84 },
      { id: 'mode_pro', mode: 'pro', label: 'PRO', sub: 'Spins', x: -0.42 },
      { id: 'mode_mad_bull', mode: 'mad_bull', label: 'MAD BULL', sub: 'Chaos', x: 0.0 },
      { id: 'mode_daily', mode: 'daily', label: 'DAILY', sub: 'Seeded', x: 0.42 },
      { id: 'mode_custom', mode: 'custom', label: 'CUSTOM', sub: 'Builder', x: 0.84 },
    ];
    for (const spec of modeSpecs) {
      this._createButton(this.mainViewGroup, this.mainButtons, {
        id: spec.id,
        label: spec.label,
        sub: spec.sub,
        width: 0.39,
        height: 0.21,
        x: spec.x,
        y: 0.14,
        accent:
          spec.mode === 'mad_bull'
            ? '#f43f5e'
            : spec.mode === 'daily'
              ? '#a855f7'
              : spec.mode === 'custom'
                ? '#14b8a6'
                : '#38bdf8',
        onClick: () => {
          this.selectedMode = spec.mode;
          this.callbacks.onSelectMode?.(spec.mode);
          if (spec.mode === 'custom') {
            this.setView('custom');
          } else {
            this.refresh();
          }
        },
        modeKey: spec.mode,
      });
    }

    // Row 2: Bull Skin Selector + Venue Theme Selector
    this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'skin_prev',
      label: '◀',
      sub: '',
      width: 0.18,
      height: 0.2,
      x: -0.94,
      y: -0.11,
      accent: '#f59e0b',
      onClick: () => this._stepSkin(-1),
    });

    this.skinDisplayButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'skin_info',
      label: 'SKIN: CLASSIC',
      sub: 'Equipped',
      width: 0.84,
      height: 0.2,
      x: -0.4,
      y: -0.11,
      accent: '#facc15',
      onClick: () => this._stepSkin(1),
    });

    this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'skin_next',
      label: '▶',
      sub: '',
      width: 0.18,
      height: 0.2,
      x: 0.14,
      y: -0.11,
      accent: '#f59e0b',
      onClick: () => this._stepSkin(1),
    });

    this.themeButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'venue_theme',
      label: 'VENUE: FAIR DUSK',
      sub: 'Tap to Switch Theme',
      width: 0.76,
      height: 0.2,
      x: 0.65,
      y: -0.11,
      accent: '#c084fc',
      onClick: () => this.callbacks.onCycleTheme?.(),
    });

    // Row 3: Ghost Toggle | Recenter Saddle | Audio Mute
    this.ghostButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'ghost_toggle',
      label: 'GHOST: ON',
      sub: 'Best Replay',
      width: 0.66,
      height: 0.2,
      x: -0.7,
      y: -0.36,
      accent: '#22d3ee',
      onClick: () => this.callbacks.onToggleGhost?.(),
    });

    this.recenterButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'recenter_saddle',
      label: 'RECENTER SADDLE',
      sub: 'Seated / Standing',
      width: 0.7,
      height: 0.2,
      x: 0.0,
      y: -0.36,
      accent: '#4ade80',
      onClick: () => this.callbacks.onRecenterSaddle?.(),
    });

    this.muteButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'audio_mute',
      label: 'AUDIO: ON',
      sub: 'Tap to Mute',
      width: 0.66,
      height: 0.2,
      x: 0.7,
      y: -0.36,
      accent: '#38bdf8',
      onClick: () => this.callbacks.onToggleMute?.(),
    });

    // Row 4: Primary Action (START / RETRY) + Contextual Secondary Action (SAVE SHARE CARD or TUNE CUSTOM)
    this.primaryButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'primary_action',
      label: 'START RIDE',
      sub: 'Climb Aboard (3s Countdown)',
      width: 1.32,
      height: 0.25,
      x: -0.36,
      y: -0.65,
      accent: '#22c55e',
      onClick: () => {
        if (this.state === 'RESULTS') {
          this.callbacks.onRetry?.();
        } else {
          this.callbacks.onStart?.();
        }
      },
    });

    this.secondaryActionButton = this._createButton(this.mainViewGroup, this.mainButtons, {
      id: 'secondary_action',
      label: 'TUNE CUSTOM',
      sub: 'Sandbox Sliders',
      width: 0.68,
      height: 0.25,
      x: 0.68,
      y: -0.65,
      accent: '#14b8a6',
      onClick: () => {
        if (this.state === 'RESULTS') {
          this.callbacks.onSaveShareCard?.();
        } else {
          this.selectedMode = 'custom';
          this.callbacks.onSelectMode?.('custom');
          this.setView('custom');
        }
      },
    });
  }

  _buildCustomView() {
    const rows = [
      { key: 'spin', label: 'SPIN SPEED', y: 0.16, step: 0.1, min: 0.5, max: 2.0 },
      { key: 'buck', label: 'BUCK INTENSITY', y: -0.02, step: 0.1, min: 0.5, max: 2.0 },
      { key: 'freq', label: 'ATTACK FREQ', y: -0.2, step: 0.2, min: 0.4, max: 2.0 },
      { key: 'ramp', label: 'SPIN-RAMP PROFILE', y: -0.38 },
      { key: 'duration', label: 'RIDE DURATION', y: -0.56 },
    ];

    this.customValueButtons = {};

    for (const row of rows) {
      this._createButton(this.customViewGroup, this.customButtons, {
        id: `custom_${row.key}_dec`,
        label: '−',
        sub: '',
        width: 0.24,
        height: 0.15,
        x: -0.88,
        y: row.y,
        accent: '#38bdf8',
        onClick: () => this._adjustCustom(row.key, -1),
      });

      this.customValueButtons[row.key] = this._createButton(
        this.customViewGroup,
        this.customButtons,
        {
          id: `custom_${row.key}_val`,
          label: `${row.label}: 1.0x`,
          sub: '',
          width: 1.44,
          height: 0.15,
          x: 0,
          y: row.y,
          accent: '#14b8a6',
          onClick: () => this._adjustCustom(row.key, 1),
        },
      );

      this._createButton(this.customViewGroup, this.customButtons, {
        id: `custom_${row.key}_inc`,
        label: '+',
        sub: '',
        width: 0.24,
        height: 0.15,
        x: 0.88,
        y: row.y,
        accent: '#38bdf8',
        onClick: () => this._adjustCustom(row.key, 1),
      });
    }

    // Bottom row: Back | Start Custom Ride
    this._createButton(this.customViewGroup, this.customButtons, {
      id: 'custom_back',
      label: '◀ BACK',
      sub: '',
      width: 0.62,
      height: 0.16,
      x: -0.69,
      y: -0.75,
      accent: '#94a3b8',
      onClick: () => this.setView('main'),
    });

    this._createButton(this.customViewGroup, this.customButtons, {
      id: 'custom_start',
      label: 'START CUSTOM RIDE',
      sub: '',
      width: 1.32,
      height: 0.16,
      x: 0.34,
      y: -0.75,
      accent: '#22c55e',
      onClick: () => {
        this.setView('main');
        this.callbacks.onStart?.();
      },
    });
  }

  _adjustCustom(key, dir) {
    const p = { ...this.customPreset };
    if (key === 'spin') {
      p.spin = Math.round(Math.min(2.0, Math.max(0.5, p.spin + dir * 0.1)) * 10) / 10;
    } else if (key === 'buck') {
      p.buck = Math.round(Math.min(2.0, Math.max(0.5, p.buck + dir * 0.1)) * 10) / 10;
    } else if (key === 'freq') {
      p.freq = Math.round(Math.min(2.0, Math.max(0.4, p.freq + dir * 0.2)) * 10) / 10;
    } else if (key === 'ramp') {
      const idx = RAMP_PROFILES.findIndex((r) => r.id === p.ramp);
      const next = RAMP_PROFILES[(idx + dir + RAMP_PROFILES.length) % RAMP_PROFILES.length];
      p.ramp = next.id;
    } else if (key === 'duration') {
      const idx = DURATION_OPTIONS.indexOf(p.duration);
      const baseIdx = idx >= 0 ? idx : 0;
      p.duration =
        DURATION_OPTIONS[(baseIdx + dir + DURATION_OPTIONS.length) % DURATION_OPTIONS.length];
    }
    this.customPreset = p;
    this.callbacks.onCustomPresetChange?.(p);
    this.refresh();
  }

  _stepSkin(dir) {
    this.skinBrowseIndex = (this.skinBrowseIndex + dir + BULL_SKINS.length) % BULL_SKINS.length;
    const candidate = BULL_SKINS[this.skinBrowseIndex];
    if (this.progression.isSkinUnlocked(candidate.id)) {
      this.progression.setSelectedSkin(candidate.id);
      this.callbacks.onSelectSkin?.(candidate.id);
    }
    this.refresh();
  }

  _createButton(parentGroup, list, { id, label, sub, width, height, x, y, accent, onClick, modeKey = null }) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(96, Math.round(width * 360));
    canvas.height = Math.max(64, Math.round(height * 360));
    const ctx = canvas.getContext('2d');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture }),
    );
    mesh.position.set(x, y, 0.02);

    const btn = {
      id,
      label,
      sub,
      accent,
      onClick,
      modeKey,
      canvas,
      ctx,
      texture,
      mesh,
      hovered: false,
      active: false,
      locked: false,
    };
    mesh.userData.menuButton = btn;

    parentGroup.add(mesh);
    list.push(btn);
    return btn;
  }

  _drawButton(btn) {
    const { ctx, canvas, label, sub, accent, hovered, active, locked } = btn;
    const w = canvas.width;
    const h = canvas.height;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = locked
      ? '#1e1b2e'
      : active
        ? accent
        : hovered
          ? '#1e293b'
          : '#0f172a';
    this._roundRect(ctx, 4, 4, w - 8, h - 8, 16);
    ctx.fill();

    ctx.strokeStyle = locked ? '#64748b' : hovered || active ? '#ffffff' : accent;
    ctx.lineWidth = hovered || active ? 6 : 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active && !locked ? '#090d16' : locked ? '#94a3b8' : '#ffffff';

    const mainFontSize = sub ? Math.min(25, h * 0.34) : Math.min(34, h * 0.5);
    ctx.font = `900 ${Math.round(mainFontSize)}px system-ui, sans-serif`;
    ctx.fillText(label, w / 2, sub ? h * 0.37 : h * 0.52, w - 20);

    if (sub) {
      ctx.fillStyle = active && !locked ? '#0f172a' : locked ? '#f59e0b' : '#cbd5e1';
      ctx.font = `bold ${Math.round(Math.min(16, h * 0.22))}px system-ui, sans-serif`;
      ctx.fillText(sub, w / 2, h * 0.72, w - 18);
    }

    btn.texture.needsUpdate = true;
    btn.mesh.scale.setScalar(hovered ? 1.05 : 1.0);
  }

  _drawHeader() {
    const ctx = this.headerCtx;
    const w = this.headerCanvas.width;
    const h = this.headerCanvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    if (this.view === 'custom') {
      ctx.fillStyle = '#2dd4bf';
      ctx.font = '900 50px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('CUSTOM RIDE BUILDER', w / 2, 62, w - 48);

      const rampLabel =
        RAMP_PROFILES.find((r) => r.id === this.customPreset.ramp)?.label ?? 'Smooth';
      const durLabel =
        this.customPreset.duration > 0 ? `${this.customPreset.duration}s` : 'Endless';
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 28px system-ui, sans-serif';
      ctx.fillText(
        `SPIN ${this.customPreset.spin.toFixed(1)}x • BUCK ${this.customPreset.buck.toFixed(1)}x • FREQ ${this.customPreset.freq.toFixed(1)}x`,
        w / 2,
        134,
        w - 48,
      );

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(`RAMP: ${rampLabel.toUpperCase()}   •   DURATION: ${durLabel.toUpperCase()}`, w / 2, 186, w - 48);

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('URL hash updates live — share the link to challenge friends!', w / 2, 232, w - 48);
    } else if (this.state === 'RESULTS' && this.lastResults) {
      ctx.fillStyle = this.lastResults.victory ? '#4ade80' : '#f43f5e';
      ctx.font = '900 42px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        this.lastResults.victory ? 'RIDE COMPLETE! — VICTORY!' : 'BUCKED OFF! — RIDE RESULTS',
        w / 2,
        48,
        w - 48,
      );

      ctx.fillStyle = '#fde047';
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.fillText(
        `${Math.round(this.lastResults.score).toLocaleString()} PTS   •   ${this.lastResults.time.toFixed(1)}s`,
        w / 2,
        118,
        w - 48,
      );

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 26px system-ui, sans-serif';
      const peakPct = Math.round((this.lastResults.peakIntensity || 0) * 100);
      const bestBanner = this.lastResults.isNewBestScore
        ? `★ NEW HIGH SCORE! • PEAK ${peakPct}% • ROUND ${this.lastResults.round} ★`
        : `ROUND ${this.lastResults.round} • PEAK ${peakPct}% • TOKENS ${this.lastResults.tokensCollected}`;
      ctx.fillText(bestBanner, w / 2, 178, w - 48);

      const unlockList = [
        ...(this.lastResults.newlyUnlockedSkins ?? []).map((s) => `SKIN: ${s.name}`),
        ...(this.lastResults.newlyUnlockedAchievements ?? []).map((a) => `BADGE: ${a.name}`),
      ];
      ctx.fillStyle = unlockList.length > 0 ? '#4ade80' : '#94a3b8';
      ctx.font = 'bold 22px system-ui, sans-serif';
      ctx.fillText(
        unlockList.length > 0
          ? `UNLOCKED: ${unlockList.join(' • ')}`
          : 'Tap RETRY RIDE or SAVE SHARE CARD (PNG)',
        w / 2,
        228,
        w - 48,
      );
    } else {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 54px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MECH BULL XR', w / 2, 58, w - 48);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 23px system-ui, sans-serif';
      ctx.fillText('HOLD ROPE • LEAN INTO THE BUCK • SMACK TOKENS FOR FEVER!', w / 2, 118, w - 48);

      const daily = this.progression.getDailyBest();
      const badges = this.progression.getUnlockedAchievements().length;
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(
        `DAILY (${daily.date}) BEST: ${daily.score.toLocaleString()} pts   •   BADGES: ${badges}/5`,
        w / 2,
        178,
        w - 48,
      );

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Hold VR Thumbstick (1s) or tap Recenter Saddle for Seated/Standing', w / 2, 228, w - 48);
    }

    this.headerTex.needsUpdate = true;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  setView(view) {
    this.view = view === 'custom' ? 'custom' : 'main';
    this.mainViewGroup.visible = this.view === 'main';
    this.customViewGroup.visible = this.view === 'custom';
    this.hoveredButton = null;
    this.refresh();
  }

  setState(state, results = null) {
    this.state = state;
    if (results) this.lastResults = results;
    this.root.visible = state === 'MENU' || state === 'RESULTS';
    if (this.root.visible) {
      this.view = 'main';
      this.mainViewGroup.visible = true;
      this.customViewGroup.visible = false;
      this._syncSkinBrowseIndex();
      this.refresh();
    }
  }

  setMode(modeId) {
    this.selectedMode = modeId;
    this.refresh();
  }

  setAudioMuted(muted) {
    this.audioMuted = Boolean(muted);
    this.refresh();
  }

  setGhostEnabled(enabled) {
    this.ghostEnabled = Boolean(enabled);
    this.refresh();
  }

  setGhostInfo(info) {
    this.ghostInfo = info || { hasGhost: false, duration: 0, score: 0 };
    this.refresh();
  }

  setThemeInfo(info) {
    if (info) this.themeInfo = info;
    this.refresh();
  }

  setCustomPreset(preset) {
    if (preset) this.customPreset = { ...preset };
    this.refresh();
  }

  _getActiveButtons() {
    return this.view === 'custom' ? this.customButtons : this.mainButtons;
  }

  refresh() {
    this._drawHeader();

    const browsedSkin = BULL_SKINS[this.skinBrowseIndex] ?? BULL_SKINS[0];
    const unlocked = this.progression.isSkinUnlocked(browsedSkin.id);
    const activeSkin = this.progression.getSelectedSkinId() === browsedSkin.id;

    this.skinDisplayButton.label = unlocked
      ? `SKIN: ${browsedSkin.name.toUpperCase()}`
      : `🔒 ${browsedSkin.name.toUpperCase()}`;
    this.skinDisplayButton.sub = unlocked
      ? activeSkin
        ? 'Equipped'
        : 'Unlocked'
      : browsedSkin.requirement;
    this.skinDisplayButton.locked = !unlocked;
    this.skinDisplayButton.active = activeSkin && unlocked;

    this.themeButton.label = `VENUE: ${this.themeInfo.shortName}`;
    this.themeButton.sub = this.themeInfo.name;

    this.ghostButton.label = this.ghostEnabled ? 'GHOST: ON' : 'GHOST: OFF';
    const gInfo = this.ghostInfo;
    this.ghostButton.sub = !this.ghostEnabled
      ? 'Hidden'
      : gInfo?.hasGhost
        ? `PB ${gInfo.duration.toFixed(1)}s`
        : 'No PB Yet';
    this.ghostButton.accent = this.ghostEnabled ? '#22d3ee' : '#64748b';

    this.muteButton.label = this.audioMuted ? 'AUDIO: OFF' : 'AUDIO: ON';
    this.muteButton.sub = this.audioMuted ? 'Tap to Unmute' : 'Tap to Mute';
    this.muteButton.accent = this.audioMuted ? '#ef4444' : '#38bdf8';

    this.primaryButton.label = this.state === 'RESULTS' ? 'RETRY RIDE' : 'START RIDE';
    this.primaryButton.sub =
      this.state === 'RESULTS' ? 'Jump Back in the Saddle' : 'Climb Aboard (3s Countdown)';
    this.primaryButton.accent = this.state === 'RESULTS' ? '#f97316' : '#22c55e';

    if (this.state === 'RESULTS') {
      this.secondaryActionButton.label = 'SAVE SHARE CARD';
      this.secondaryActionButton.sub = 'Download 1080×1350 PNG';
      this.secondaryActionButton.accent = '#facc15';
    } else {
      this.secondaryActionButton.label = 'CUSTOM BUILDER';
      this.secondaryActionButton.sub = 'Spin / Buck / Ramp';
      this.secondaryActionButton.accent = '#14b8a6';
    }

    for (const btn of this.mainButtons) {
      if (btn.modeKey) {
        btn.active = btn.modeKey === this.selectedMode;
        if (btn.modeKey === 'daily') {
          btn.sub = this.progression.getDailyDate().slice(5);
        }
      }
      this._drawButton(btn);
    }

    // Update Custom Builder value labels
    const rampLabel =
      RAMP_PROFILES.find((r) => r.id === this.customPreset.ramp)?.label ?? 'Smooth';
    const durLabel =
      this.customPreset.duration > 0 ? `${this.customPreset.duration}s` : 'Endless';

    this.customValueButtons.spin.label = `SPIN SPEED: ${this.customPreset.spin.toFixed(1)}x`;
    this.customValueButtons.buck.label = `BUCK INTENSITY: ${this.customPreset.buck.toFixed(1)}x`;
    this.customValueButtons.freq.label = `ATTACK FREQUENCY: ${this.customPreset.freq.toFixed(1)}x`;
    this.customValueButtons.ramp.label = `SPIN-RAMP: ${rampLabel.toUpperCase()}`;
    this.customValueButtons.duration.label = `RIDE DURATION: ${durLabel.toUpperCase()}`;

    for (const btn of this.customButtons) {
      this._drawButton(btn);
    }
  }

  updateHover(raycaster) {
    if (!this.root.visible) return null;
    const meshes = this._getActiveButtons().map((b) => b.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    const hitBtn = hits[0]?.object?.userData?.menuButton ?? null;

    if (hitBtn !== this.hoveredButton) {
      const prev = this.hoveredButton;
      this.hoveredButton = hitBtn;
      if (prev) {
        prev.hovered = false;
        this._drawButton(prev);
      }
      if (hitBtn) {
        hitBtn.hovered = true;
        this._drawButton(hitBtn);
        this.callbacks.onHover?.();
      }
    }
    return hits[0] ?? null;
  }

  triggerSelect(raycaster) {
    if (!this.root.visible) return false;
    const meshes = this._getActiveButtons().map((b) => b.mesh);
    const hits = raycaster.intersectObjects(meshes, false);
    const hitBtn = hits[0]?.object?.userData?.menuButton ?? null;
    if (!hitBtn) return false;
    this.callbacks.onClickSound?.();
    hitBtn.onClick?.();
    return true;
  }
}
