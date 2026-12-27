import * as THREE from 'three';
import { BULL_SKINS } from './progression.js';

export class DiegeticMenu3D {
  constructor(scene, progression, callbacks) {
    this.scene = scene;
    this.progression = progression;
    this.callbacks = callbacks;

    this.root = new THREE.Group();
    this.root.name = 'DiegeticMenu3D';
    // Positioned cleanly in front of spectator rig (0, 0, 3.2) / desktop camera (0, 1.6, 2.8)
    this.root.position.set(0, 1.42, 1.15);
    scene.add(this.root);

    this.state = 'MENU';
    this.selectedMode = 'pro';
    this.skinBrowseIndex = 0;
    this.lastResults = null;

    this.buttons = [];
    this.interactables = [];
    this.hoveredButton = null;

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
    // Sleek curved-feel arcade frame backing
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(2.18, 1.56, 0.06),
      new THREE.MeshStandardMaterial({
        color: 0x0b1222,
        roughness: 0.45,
        metalness: 0.55,
      }),
    );
    backing.position.z = -0.04;
    this.root.add(backing);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(2.24, 1.62, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      }),
    );
    trim.position.z = -0.06;
    this.root.add(trim);

    // Header / Results summary banner canvas
    this.headerCanvas = document.createElement('canvas');
    this.headerCanvas.width = 1024;
    this.headerCanvas.height = 280;
    this.headerCtx = this.headerCanvas.getContext('2d');
    this.headerTex = new THREE.CanvasTexture(this.headerCanvas);
    this.headerTex.colorSpace = THREE.SRGBColorSpace;

    const headerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.02, 0.54),
      new THREE.MeshBasicMaterial({ map: this.headerTex }),
    );
    headerMesh.position.set(0, 0.46, 0.01);
    this.root.add(headerMesh);

    // Mode Selection Row (4 buttons)
    const modeSpecs = [
      { id: 'mode_rookie', mode: 'rookie', label: 'ROOKIE', sub: 'Warmup', x: -0.75 },
      { id: 'mode_pro', mode: 'pro', label: 'PRO', sub: 'Layered Spins', x: -0.25 },
      { id: 'mode_mad_bull', mode: 'mad_bull', label: 'MAD BULL', sub: 'Chaos Mode', x: 0.25 },
      { id: 'mode_daily', mode: 'daily', label: 'DAILY', sub: 'Seeded Rodeo', x: 0.75 },
    ];
    for (const spec of modeSpecs) {
      this._createButton({
        id: spec.id,
        label: spec.label,
        sub: spec.sub,
        width: 0.45,
        height: 0.23,
        x: spec.x,
        y: 0.02,
        accent: spec.mode === 'mad_bull' ? '#f43f5e' : spec.mode === 'daily' ? '#a855f7' : '#38bdf8',
        onClick: () => {
          this.selectedMode = spec.mode;
          this.callbacks.onSelectMode?.(spec.mode);
          this.refresh();
        },
        modeKey: spec.mode,
      });
    }

    // Skin Selector Row (< | Skin Card | >)
    this._createButton({
      id: 'skin_prev',
      label: '◀',
      sub: '',
      width: 0.22,
      height: 0.21,
      x: -0.84,
      y: -0.27,
      accent: '#f59e0b',
      onClick: () => this._stepSkin(-1),
    });

    this.skinDisplayButton = this._createButton({
      id: 'skin_info',
      label: 'SKIN: CLASSIC BROWN',
      sub: 'Unlocked',
      width: 1.38,
      height: 0.21,
      x: 0,
      y: -0.27,
      accent: '#facc15',
      onClick: () => this._stepSkin(1),
    });

    this._createButton({
      id: 'skin_next',
      label: '▶',
      sub: '',
      width: 0.22,
      height: 0.21,
      x: 0.84,
      y: -0.27,
      accent: '#f59e0b',
      onClick: () => this._stepSkin(1),
    });

    // Primary Action Button: START (in MENU) / RETRY (in RESULTS)
    this.primaryButton = this._createButton({
      id: 'primary_action',
      label: 'START RIDE',
      sub: 'Pull Trigger or Press Space',
      width: 1.28,
      height: 0.27,
      x: -0.32,
      y: -0.57,
      accent: '#22c55e',
      onClick: () => {
        if (this.state === 'RESULTS') {
          this.callbacks.onRetry?.();
        } else {
          this.callbacks.onStart?.();
        }
      },
    });

    // VR Audio Mute Toggle Button
    this.audioMuted = false;
    this.muteButton = this._createButton({
      id: 'audio_mute',
      label: 'AUDIO: ON',
      sub: 'Tap to Mute',
      width: 0.56,
      height: 0.27,
      x: 0.67,
      y: -0.57,
      accent: '#38bdf8',
      onClick: () => {
        this.callbacks.onToggleMute?.();
      },
    });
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

  _createButton({ id, label, sub, width, height, x, y, accent, onClick, modeKey = null }) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * 360);
    canvas.height = Math.round(height * 360);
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

    this.root.add(mesh);
    this.buttons.push(btn);
    this.interactables.push(mesh);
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
    this._roundRect(ctx, 4, 4, w - 8, h - 8, 18);
    ctx.fill();

    ctx.strokeStyle = locked ? '#64748b' : hovered || active ? '#ffffff' : accent;
    ctx.lineWidth = hovered || active ? 6 : 4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = active && !locked ? '#090d16' : locked ? '#94a3b8' : '#ffffff';

    const mainFontSize = sub ? Math.min(26, h * 0.31) : Math.min(40, h * 0.48);
    ctx.font = `900 ${Math.round(mainFontSize)}px system-ui, sans-serif`;
    ctx.fillText(label, w / 2, sub ? h * 0.38 : h * 0.52, w - 22);

    if (sub) {
      ctx.fillStyle = active && !locked ? '#0f172a' : locked ? '#f59e0b' : '#cbd5e1';
      ctx.font = `bold ${Math.round(Math.min(17, h * 0.21))}px system-ui, sans-serif`;
      ctx.fillText(sub, w / 2, h * 0.72, w - 20);
    }

    btn.texture.needsUpdate = true;
    btn.mesh.scale.setScalar(hovered ? 1.055 : 1.0);
  }

  _drawHeader() {
    const ctx = this.headerCtx;
    const w = this.headerCanvas.width;
    const h = this.headerCanvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    if (this.state === 'RESULTS' && this.lastResults) {
      ctx.fillStyle = '#f43f5e';
      ctx.font = '900 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('BUCKED OFF! — RIDE RESULTS', w / 2, 54, w - 48);

      ctx.fillStyle = '#fde047';
      ctx.font = '900 58px system-ui, sans-serif';
      ctx.fillText(
        `${Math.round(this.lastResults.score).toLocaleString()} PTS   •   ${this.lastResults.time.toFixed(1)}s`,
        w / 2,
        132,
        w - 48,
      );

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 28px system-ui, sans-serif';
      const bestBanner = this.lastResults.isNewBestScore
        ? '★ NEW HIGH SCORE! ★'
        : `ROUND ${this.lastResults.round}   •   TOKENS: ${this.lastResults.tokensCollected}`;
      ctx.fillText(bestBanner, w / 2, 194, w - 48);

      const unlockList = [
        ...(this.lastResults.newlyUnlockedSkins ?? []).map((s) => `SKIN: ${s.name}`),
        ...(this.lastResults.newlyUnlockedAchievements ?? []).map((a) => `BADGE: ${a.name}`),
      ];
      ctx.fillStyle = unlockList.length > 0 ? '#4ade80' : '#94a3b8';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText(
        unlockList.length > 0
          ? `UNLOCKED: ${unlockList.join(' • ')}`
          : 'Point & pull trigger to Retry or switch Mode / Skin',
        w / 2,
        244,
        w - 48,
      );
    } else {
      ctx.fillStyle = '#facc15';
      ctx.font = '900 56px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MECH BULL XR', w / 2, 66, w - 48);

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('HOLD ROPE • LEAN INTO THE BUCK • SMACK TOKENS FOR FEVER!', w / 2, 130, w - 48);

      const daily = this.progression.getDailyBest();
      const badges = this.progression.getUnlockedAchievements().length;
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 25px system-ui, sans-serif';
      ctx.fillText(
        `DAILY (${daily.date}) BEST: ${daily.score.toLocaleString()} pts   •   BADGES: ${badges}/5`,
        w / 2,
        196,
        w - 48,
      );

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.fillText(
        'VR: Trigger Ray to Select   |   Desktop: Click Panel or Press Start',
        w / 2,
        246,
        w - 48,
      );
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

  setState(state, results = null) {
    this.state = state;
    if (results) this.lastResults = results;
    this.root.visible = state === 'MENU' || state === 'RESULTS';
    if (this.root.visible) {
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

  refresh() {
    this._drawHeader();

    const browsedSkin = BULL_SKINS[this.skinBrowseIndex] ?? BULL_SKINS[0];
    const unlocked = this.progression.isSkinUnlocked(browsedSkin.id);
    const activeSkin = this.progression.getSelectedSkinId() === browsedSkin.id;

    this.skinDisplayButton.label = unlocked
      ? `BULL SKIN: ${browsedSkin.name.toUpperCase()}`
      : `🔒 ${browsedSkin.name.toUpperCase()}`;
    this.skinDisplayButton.sub = unlocked
      ? activeSkin
        ? 'Equipped — Click to Cycle'
        : 'Unlocked'
      : `Unlock: ${browsedSkin.requirement}`;
    this.skinDisplayButton.locked = !unlocked;
    this.skinDisplayButton.active = activeSkin && unlocked;

    this.primaryButton.label = this.state === 'RESULTS' ? 'RETRY RIDE' : 'START RIDE';
    this.primaryButton.sub =
      this.state === 'RESULTS' ? 'Jump Back in the Saddle' : 'Climb Aboard (3s Countdown)';
    this.primaryButton.accent = this.state === 'RESULTS' ? '#f97316' : '#22c55e';

    if (this.muteButton) {
      this.muteButton.label = this.audioMuted ? 'AUDIO: OFF' : 'AUDIO: ON';
      this.muteButton.sub = this.audioMuted ? 'Tap to Unmute' : 'Tap to Mute';
      this.muteButton.accent = this.audioMuted ? '#ef4444' : '#38bdf8';
      this.muteButton.active = false;
    }

    for (const btn of this.buttons) {
      if (btn.modeKey) {
        btn.active = btn.modeKey === this.selectedMode;
        if (btn.modeKey === 'daily') {
          btn.sub = this.progression.getDailyDate();
        }
      }
      this._drawButton(btn);
    }
  }

  updateHover(raycaster) {
    if (!this.root.visible) return null;
    const hits = raycaster.intersectObjects(this.interactables, false);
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
    const hits = raycaster.intersectObjects(this.interactables, false);
    const hitBtn = hits[0]?.object?.userData?.menuButton ?? null;
    if (!hitBtn) return false;
    this.callbacks.onClickSound?.();
    hitBtn.onClick?.();
    return true;
  }
}
