import * as THREE from 'three';

export class DiegeticHUD {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'DiegeticHUD';
    scene.add(this.root);

    this.popups = [];
    this._redrawTimer = 0;
    this._lastGripFill = -1;

    this._buildScoreboard();
    this._buildRadialGripMeter();
  }

  _buildScoreboard() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;

    const frameGroup = new THREE.Group();
    frameGroup.position.set(0, 3.25, -5.2);

    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(5.55, 2.85, 0.22),
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.45,
        metalness: 0.7,
      }),
    );
    backing.position.z = -0.12;
    frameGroup.add(backing);

    this.borderMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });

    const borderFrame = new THREE.Mesh(new THREE.BoxGeometry(5.68, 2.98, 0.14), this.borderMat);
    borderFrame.position.z = -0.17;
    frameGroup.add(borderFrame);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(5.32, 2.66),
      new THREE.MeshBasicMaterial({ map: this.texture }),
    );
    frameGroup.add(screen);

    // Support pillars under the scoreboard
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.5,
      metalness: 0.75,
    });
    for (const sx of [-2.2, 2.2]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.1, 10), pillarMat);
      leg.position.set(sx, -2.25, -0.15);
      frameGroup.add(leg);
    }

    this.scoreboardGroup = frameGroup;
    this.root.add(frameGroup);
  }

  _buildRadialGripMeter() {
    this.gripGroup = new THREE.Group();
    this.gripGroup.position.set(0, 1.45, -4.6);

    const track = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 48),
      new THREE.MeshBasicMaterial({
        color: 0x1e293b,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
      }),
    );
    this.gripGroup.add(track);

    this.gripArcMat = new THREE.MeshBasicMaterial({
      color: 0x22c55e,
      side: THREE.DoubleSide,
    });
    this.gripArcMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.33, 0.43, 48, 1, Math.PI * 0.5, Math.PI * 2),
      this.gripArcMat,
    );
    this.gripArcMesh.position.z = 0.01;
    this.gripGroup.add(this.gripArcMesh);

    // Crisp center grip label sprite on the radial ring
    this.gripLabelCanvas = document.createElement('canvas');
    this.gripLabelCanvas.width = 256;
    this.gripLabelCanvas.height = 256;
    this.gripLabelCtx = this.gripLabelCanvas.getContext('2d');
    this.gripLabelTex = new THREE.CanvasTexture(this.gripLabelCanvas);
    this.gripLabelTex.colorSpace = THREE.SRGBColorSpace;

    const labelPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.58, 0.58),
      new THREE.MeshBasicMaterial({
        map: this.gripLabelTex,
        transparent: true,
      }),
    );
    labelPlane.position.z = 0.02;
    this.gripGroup.add(labelPlane);

    this.root.add(this.gripGroup);
  }

  _updateRadialGrip(gripPercent, shieldActive, regrabTimer) {
    const ratio = Math.max(0.001, Math.min(1, gripPercent / 100));
    const quantized = Math.round(ratio * 60);
    if (quantized !== this._lastGripFill) {
      this._lastGripFill = quantized;
      this.gripArcMesh.geometry.dispose();
      this.gripArcMesh.geometry = new THREE.RingGeometry(
        0.33,
        0.43,
        48,
        1,
        Math.PI * 0.5,
        Math.max(0.01, ratio * Math.PI * 2),
      );
    }

    if (shieldActive) {
      this.gripArcMat.color.setHex(0x00f0ff);
    } else if (regrabTimer > 0 || gripPercent < 30) {
      this.gripArcMat.color.setHex(0xef4444);
    } else if (gripPercent < 60) {
      this.gripArcMat.color.setHex(0xfacc15);
    } else {
      this.gripArcMat.color.setHex(0x22c55e);
    }

    const ctx = this.gripLabelCtx;
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(shieldActive ? 'SHIELD' : 'GRIP', 128, 88);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 68px system-ui, sans-serif';
    ctx.fillText(`${Math.round(gripPercent)}%`, 128, 162);

    this.gripLabelTex.needsUpdate = true;
  }

  spawnPopup(text, { color = '#facc15', position = null, scale = 1.0 } = {}) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    this._roundRect(ctx, 18, 18, 476, 92, 24);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 66, 440);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 20;

    const startPos = position
      ? position.clone()
      : new THREE.Vector3((Math.random() - 0.5) * 1.4, 2.35 + Math.random() * 0.35, -2.5);
    sprite.position.copy(startPos);
    sprite.scale.set(2.1 * scale, 0.52 * scale, 1);
    this.root.add(sprite);

    this.popups.push({
      sprite,
      tex,
      mat,
      life: 1.55,
      maxLife: 1.55,
    });
  }

  clearPopups() {
    for (const p of this.popups) {
      this.root.remove(p.sprite);
      p.tex.dispose();
      p.mat.dispose();
    }
    this.popups.length = 0;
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

  update(dt, hudData) {
    const safeDt = Math.min(dt, 0.05);

    // Animate floating pop-up sprites
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.life -= safeDt;
      if (p.life <= 0) {
        this.root.remove(p.sprite);
        p.tex.dispose();
        p.mat.dispose();
        this.popups.splice(i, 1);
        continue;
      }
      p.sprite.position.y += safeDt * 0.65;
      p.mat.opacity = Math.min(1, (p.life / p.maxLife) * 1.6);
    }

    // Throttle CanvasTexture scoreboard redraws to ~15 Hz for rock-solid Quest 3 FPS
    this._redrawTimer -= safeDt;
    if (this._redrawTimer > 0) return;
    this._redrawTimer = 0.065;

    this._updateRadialGrip(hudData.grip, hudData.chalkShieldActive, hudData.regrabTimer);
    this._drawScoreboard(hudData);
  }

  _drawScoreboard(data) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // Border tint highlights rope grab state / Fever / Critical alert
    let borderHex = '#22d3ee';
    let borderThree = 0x22d3ee;
    if (data.feverActive) {
      borderHex = '#facc15';
      borderThree = 0xfacc15;
    } else if (data.regrabTimer > 0 || data.grip < 28) {
      borderHex = '#ef4444';
      borderThree = 0xef4444;
    } else if (data.handsOnRope === 0) {
      borderHex = '#f472b6';
      borderThree = 0xf472b6;
    } else if (data.handsOnRope === 1 && data.freeHandRaised) {
      borderHex = '#fb923c';
      borderThree = 0xfb923c;
    } else if (data.handsOnRope >= 1) {
      borderHex = '#22c55e';
      borderThree = 0x22c55e;
    }

    this.borderMat.color.setHex(borderThree);
    this.borderMat.emissive.setHex(borderThree);

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0b1120');
    bg.addColorStop(1, '#172038');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Glowing outer border
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);

    // Top Header Bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(20, 20, w - 40, 74);

    ctx.fillStyle = '#facc15';
    ctx.font = '900 38px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`MECH BULL XR  •  ${data.modeLabel}`, 40, 68);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`ROUND ${data.round}`, w - 40, 67);

    // Left Telemetry Panel (Time, Score, Multiplier, Grip, Flow Meter)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('RIDE TIME', 44, 134);
    ctx.fillText('SCORE', 250, 134);
    ctx.fillText('MULTIPLIER', 465, 134);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.fillText(`${data.time.toFixed(1)}s`, 44, 194);

    ctx.fillStyle = '#fde047';
    ctx.fillText(`${Math.round(data.score).toLocaleString()}`, 250, 194);

    ctx.fillStyle = data.feverActive ? '#facc15' : data.totalMultiplier >= 3 ? '#f472b6' : '#38bdf8';
    ctx.fillText(`${data.totalMultiplier.toFixed(1)}x`, 465, 194);

    // Grip Bar
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 22px system-ui, sans-serif';
    const ropeTag =
      data.handsOnRope === 2
        ? '2 HANDS (SAFE)'
        : data.handsOnRope === 1
          ? data.freeHandRaised
            ? '1 HAND + STYLE 2X'
            : '1 HAND ON ROPE'
          : 'HANDS FREE 3X!';
    ctx.fillText(`GRIP  ${Math.round(data.grip)}%   •   ${ropeTag}`, 44, 248);

    ctx.fillStyle = '#1e293b';
    this._roundRect(ctx, 44, 260, 560, 32, 10);
    ctx.fill();

    const gripFillW = Math.max(0, Math.min(1, data.grip / 100)) * 560;
    ctx.fillStyle = data.chalkShieldActive
      ? '#00f0ff'
      : data.grip < 30
        ? '#ef4444'
        : data.grip < 60
          ? '#facc15'
          : '#22c55e';
    if (gripFillW > 2) {
      this._roundRect(ctx, 44, 260, gripFillW, 32, 10);
      ctx.fill();
    }

    // Flow Meter Bar
    ctx.fillStyle = data.feverActive ? '#facc15' : '#cbd5e1';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText(
      data.feverActive
        ? `★ FEVER MODE ACTIVE! (${data.feverTimer.toFixed(1)}s) ★`
        : `FLOW METER  ${Math.round(data.flow)}%`,
      44,
      332,
    );

    ctx.fillStyle = '#1e293b';
    this._roundRect(ctx, 44, 344, 560, 28, 10);
    ctx.fill();

    const flowRatio = data.feverActive ? data.feverTimer / 5.0 : data.flow / 100;
    const flowFillW = Math.max(0, Math.min(1, flowRatio)) * 560;
    const flowGrad = ctx.createLinearGradient(44, 0, 604, 0);
    flowGrad.addColorStop(0, '#38bdf8');
    flowGrad.addColorStop(0.5, '#c084fc');
    flowGrad.addColorStop(1, '#facc15');
    ctx.fillStyle = flowGrad;
    if (flowFillW > 2) {
      this._roundRect(ctx, 44, 344, flowFillW, 28, 10);
      ctx.fill();
    }

    // Status Banner
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    this._roundRect(ctx, 44, 396, 560, 74, 14);
    ctx.fill();

    ctx.fillStyle = data.statusColor || '#f8fafc';
    ctx.font = '900 32px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(data.statusText, 324, 444);

    // Right Panel: Top 5 Leaderboard
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    this._roundRect(ctx, 634, 114, 354, 356, 16);
    ctx.fill();

    ctx.fillStyle = '#facc15';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`TOP 5 — ${data.modeLabel}`, 658, 154);

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.fillText(`BEST TIME: ${data.bestTime.toFixed(1)}s`, 658, 182);

    const scores = data.topScores ?? [];
    for (let i = 0; i < 5; i += 1) {
      const y = 230 + i * 46;
      const entry = scores[i];
      ctx.fillStyle = i === 0 ? '#fde047' : '#e2e8f0';
      ctx.font = i === 0 ? '900 24px system-ui, sans-serif' : 'bold 22px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`#${i + 1}`, 658, y);

      if (entry) {
        ctx.fillText(`${entry.score.toLocaleString()} pts`, 706, y);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`${entry.time.toFixed(1)}s`, 966, y);
      } else {
        ctx.fillStyle = '#475569';
        ctx.fillText('---', 706, y);
      }
    }

    this.texture.needsUpdate = true;
  }
}
