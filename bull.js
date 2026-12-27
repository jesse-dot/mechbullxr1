import * as THREE from 'three';
import {
  BULL_SKINS,
  CUSTOM_DEFAULTS,
  MODES,
  createSeededRng,
  getDailyDateString,
  sanitizeCustomPreset,
} from './progression.js';

const EYE_IDLE_COLOR = new THREE.Color(0x38ff8c);
const EYE_ATTACK_COLORS = {
  whip: new THREE.Color(0xffaa00),
  piston: new THREE.Color(0xff1e2d),
  corkscrew: new THREE.Color(0xff00dd),
};

export const ATTACK_LABELS = {
  whip: 'THE WHIP!',
  piston: 'THE PISTON!',
  corkscrew: 'THE CORKSCREW!',
};

export class MechanicalBull {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'MechanicalBullRoot';

    // Articulation hierarchy: base -> yawPivot -> pitchRollPivot -> bodyGroup
    this.yawPivot = new THREE.Group();
    this.yawPivot.position.set(0, 0.92, 0);
    this.root.add(this.yawPivot);

    this.motionPivot = new THREE.Group();
    this.yawPivot.add(this.motionPivot);

    this.bodyGroup = new THREE.Group();
    this.motionPivot.add(this.bodyGroup);

    // Key gameplay anchors
    this.saddleAnchor = new THREE.Object3D();
    this.saddleAnchor.name = 'saddleAnchor';
    this.saddleAnchor.position.set(0, 0.44, 0.06);
    this.bodyGroup.add(this.saddleAnchor);

    this.ropePoint = new THREE.Object3D();
    this.ropePoint.name = 'ropePoint';
    this.ropePoint.position.set(0, 0.46, -0.34);
    this.bodyGroup.add(this.ropePoint);

    this.materials = {};
    this.tailSegments = [];
    this.steamParticles = [];
    this._steamEmitAccum = 0;
    this._tempNostrilPos = new THREE.Vector3();
    this._tempHeadForward = new THREE.Vector3();

    this._buildPedestal();
    this._buildBullMesh();
    this._initSteamPool();

    // Simulation state
    this.modeId = 'pro';
    this.modeConfig = MODES.pro;
    this.customPreset = { ...CUSTOM_DEFAULTS };
    this.rng = Math.random;
    this.rideTime = 0;
    this.idleTime = 0;
    this.intensity = 0.25;

    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.yawVelocity = 0;
    this.pitchVelocity = 0;
    this.rollVelocity = 0;
    this.verticalOffset = 0;

    this.spinDir = 1;
    this.phaseOffset = 0;
    this.nextAttackTimer = 5.0;
    this.activeAttack = null;
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.pistonKickCount = 0;
    this.lastPeriodicKickTime = 0;

    this.applySkin('classic');
  }

  _buildPedestal() {
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.75,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.88,
      metalness: 0.1,
    });

    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.14, 24), steelMat);
    plate.position.y = 0.07;
    plate.receiveShadow = true;
    this.root.add(plate);

    for (let i = 0; i < 4; i += 1) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.28 - i * 0.02, 0.06, 10, 20),
        rubberMat,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.22 + i * 0.14;
      this.root.add(ring);
    }

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 16), steelMat);
    shaft.position.y = 0.5;
    shaft.castShadow = true;
    this.root.add(shaft);
  }

  _buildBullMesh() {
    this.materials.body = new THREE.MeshStandardMaterial({
      color: 0x6b3a1e,
      roughness: 0.72,
      metalness: 0.12,
    });
    this.materials.accent = new THREE.MeshStandardMaterial({
      color: 0xc98b44,
      roughness: 0.35,
      metalness: 0.65,
    });
    this.materials.saddle = new THREE.MeshStandardMaterial({
      color: 0x3a1c0d,
      roughness: 0.82,
      metalness: 0.08,
    });
    this.materials.horn = new THREE.MeshStandardMaterial({
      color: 0xe8dcc4,
      roughness: 0.32,
      metalness: 0.15,
    });
    this.materials.eye = new THREE.MeshStandardMaterial({
      color: EYE_IDLE_COLOR.clone(),
      emissive: EYE_IDLE_COLOR.clone(),
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.2,
    });
    this.materials.rope = new THREE.MeshStandardMaterial({
      color: 0xe7c68b,
      roughness: 0.9,
      metalness: 0.02,
      emissive: 0x221605,
      emissiveIntensity: 0.2,
    });

    // Main barrel torso
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.36, 0.92, 10, 18),
      this.materials.body,
    );
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.12, 0.04);
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.bodyGroup.add(torso);

    // Muscular front shoulder hump
    const shoulders = new THREE.Mesh(
      new THREE.SphereGeometry(0.41, 18, 14),
      this.materials.body,
    );
    shoulders.scale.set(1.02, 1.06, 0.96);
    shoulders.position.set(0, 0.2, -0.44);
    shoulders.castShadow = true;
    this.bodyGroup.add(shoulders);

    // Hindquarters
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), this.materials.body);
    rump.position.set(0, 0.13, 0.54);
    rump.castShadow = true;
    this.bodyGroup.add(rump);

    // Mechanical armor ribs
    for (const zPos of [-0.26, 0.06, 0.34]) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.365, 0.024, 8, 22),
        this.materials.accent,
      );
      band.position.set(0, 0.12, zPos);
      this.bodyGroup.add(band);
    }

    // Leather saddle pad & cantle
    const saddleSeat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.39, 0.39, 0.56, 16, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
      this.materials.saddle,
    );
    saddleSeat.rotation.x = Math.PI / 2;
    saddleSeat.position.set(0, 0.15, 0.05);
    this.bodyGroup.add(saddleSeat);

    const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.15, 0.1), this.materials.saddle);
    cantle.position.set(0, 0.46, 0.34);
    cantle.rotation.x = -0.25;
    this.bodyGroup.add(cantle);

    // Braided bull rope loop & handle
    const ropeLoop = new THREE.Mesh(
      new THREE.TorusGeometry(0.38, 0.032, 10, 24),
      this.materials.rope,
    );
    ropeLoop.position.set(0, 0.13, -0.32);
    this.bodyGroup.add(ropeLoop);

    const ropeHandle = new THREE.Mesh(
      new THREE.TorusGeometry(0.085, 0.024, 10, 18, Math.PI),
      this.materials.rope,
    );
    ropeHandle.position.set(0, 0.46, -0.34);
    ropeHandle.rotation.y = Math.PI / 2;
    this.bodyGroup.add(ropeHandle);

    // Neck & Head Group
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.32, -0.76);
    this.bodyGroup.add(this.headGroup);

    const neck = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.32, 0.36, 14),
      this.materials.body,
    );
    neck.rotation.x = Math.PI * 0.38;
    neck.position.set(0, -0.04, 0.1);
    neck.castShadow = true;
    this.headGroup.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.44), this.materials.body);
    skull.position.set(0, 0.04, -0.14);
    skull.castShadow = true;
    this.headGroup.add(skull);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.24), this.materials.saddle);
    snout.position.set(0, -0.05, -0.4);
    this.headGroup.add(snout);

    // Nostril anchors + visible dark nostril ports for telegraph steam puffs
    const nostrilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
    const nostrilGeo = new THREE.CircleGeometry(0.026, 8);
    this.nostrils = [];
    for (const side of [-1, 1]) {
      const port = new THREE.Mesh(nostrilGeo, nostrilMat);
      port.position.set(side * 0.075, -0.03, -0.525);
      port.rotation.y = Math.PI;
      this.headGroup.add(port);

      const anchor = new THREE.Object3D();
      anchor.position.set(side * 0.08, -0.03, -0.54);
      this.headGroup.add(anchor);
      this.nostrils.push({ anchor, side });
    }

    // Brass nose ring
    const noseRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.07, 0.016, 8, 16),
      this.materials.accent,
    );
    noseRing.position.set(0, -0.15, -0.5);
    this.headGroup.add(noseRing);

    // Glowing LED Eyes
    const eyeGeo = new THREE.SphereGeometry(0.048, 12, 12);
    this.leftEye = new THREE.Mesh(eyeGeo, this.materials.eye);
    this.leftEye.position.set(-0.15, 0.09, -0.34);
    this.headGroup.add(this.leftEye);

    this.rightEye = new THREE.Mesh(eyeGeo, this.materials.eye);
    this.rightEye.position.set(0.15, 0.09, -0.34);
    this.headGroup.add(this.rightEye);

    // Curved segmented horns
    for (const side of [-1, 1]) {
      const hornGroup = new THREE.Group();
      hornGroup.position.set(side * 0.19, 0.16, -0.14);
      hornGroup.rotation.z = side * -0.55;
      hornGroup.rotation.x = -0.25;

      const hornBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.042, 0.062, 0.26, 10),
        this.materials.horn,
      );
      hornBase.position.y = 0.12;
      hornGroup.add(hornBase);

      const hornTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.042, 0.28, 10),
        this.materials.horn,
      );
      hornTip.position.set(side * -0.05, 0.34, -0.08);
      hornTip.rotation.z = side * 0.45;
      hornTip.rotation.x = -0.55;
      hornGroup.add(hornTip);

      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.09), this.materials.body);
      ear.position.set(side * 0.26, 0.06, -0.06);
      ear.rotation.z = side * -0.25;
      this.headGroup.add(ear);

      this.headGroup.add(hornGroup);
    }

    // Tucked mechanical legs
    const legGeo = new THREE.CapsuleGeometry(0.085, 0.34, 6, 10);
    const legPositions = [
      [-0.28, -0.22, -0.44],
      [0.28, -0.22, -0.44],
      [-0.26, -0.22, 0.46],
      [0.26, -0.22, 0.46],
    ];
    for (const [lx, ly, lz] of legPositions) {
      const leg = new THREE.Mesh(legGeo, this.materials.body);
      leg.position.set(lx, ly, lz);
      leg.rotation.x = lz < 0 ? 0.35 : -0.35;
      this.bodyGroup.add(leg);
    }

    // Segmented braided whipping tail (5 articulated links + tufted tip)
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.25, 0.84);
    this.bodyGroup.add(this.tailGroup);

    let parentNode = this.tailGroup;
    const segmentLen = 0.13;
    for (let i = 0; i < 5; i += 1) {
      const pivot = new THREE.Group();
      if (i > 0) {
        pivot.position.set(0, -segmentLen, 0.025);
      }
      const radiusTop = 0.036 - i * 0.004;
      const radiusBot = Math.max(0.015, radiusTop - 0.004);
      const linkMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusBot, radiusTop, segmentLen, 7),
        i % 2 === 0 ? this.materials.rope : this.materials.body,
      );
      linkMesh.position.y = -segmentLen * 0.5;
      pivot.add(linkMesh);

      if (i === 4) {
        const tuft = new THREE.Mesh(
          new THREE.ConeGeometry(0.055, 0.16, 8),
          this.materials.accent,
        );
        tuft.position.y = -segmentLen - 0.05;
        tuft.rotation.x = Math.PI;
        pivot.add(tuft);
      }

      parentNode.add(pivot);
      this.tailSegments.push(pivot);
      parentNode = pivot;
    }
  }

  _initSteamPool() {
    // Lightweight white nostril steam puffs in bull root space (no extra draw calls when hidden)
    const geo = new THREE.SphereGeometry(0.075, 7, 7);
    for (let i = 0; i < 18; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.steamParticles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.45,
      });
    }
  }

  _emitNostrilSteam() {
    this.root.updateMatrixWorld(true);
    const invRoot = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const headQuat = new THREE.Quaternion();
    this.headGroup.getWorldQuaternion(headQuat);

    for (const { anchor, side } of this.nostrils) {
      const particle = this.steamParticles.find((p) => p.life <= 0);
      if (!particle) return;

      anchor.getWorldPosition(this._tempNostrilPos);
      this._tempNostrilPos.applyMatrix4(invRoot);

      // Jet outward & slightly down/forward from snout nostrils
      this._tempHeadForward
        .set(side * (0.45 + Math.random() * 0.25), -0.18 + Math.random() * 0.22, -1.25)
        .applyQuaternion(headQuat);

      particle.mesh.position.copy(this._tempNostrilPos);
      particle.mesh.scale.setScalar(0.55 + Math.random() * 0.25);
      particle.mesh.visible = true;
      particle.vel.copy(this._tempHeadForward);
      particle.life = 0.38 + Math.random() * 0.16;
      particle.maxLife = particle.life;
    }
  }

  _updateSteam(dt) {
    for (const p of this.steamParticles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const ratio = p.life / p.maxLife;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 2.8);
      p.vel.y += dt * 0.9; // Warm steam rises slightly as it dissipates
      p.mesh.scale.addScalar(dt * 2.6);
      p.mesh.material.opacity = ratio * 0.62;
    }
  }

  _updateWhippingTail(dt, timeVal) {
    const absSpin = Math.abs(this.yawVelocity);
    const spinSign = this.yawVelocity >= 0 ? 1 : -1;
    // Centrifugal lift swings the braided tail outward & backward as spin rises
    const centrifugalLiftX = Math.min(1.15, 0.24 + absSpin * 0.34);
    const centrifugalWhipZ = THREE.MathUtils.clamp(-spinSign * absSpin * 0.26, -0.82, 0.82);

    this.tailSegments.forEach((seg, idx) => {
      const wave = Math.sin(timeVal * (7.5 + absSpin * 2.2) - idx * 0.7) * (0.14 + this.intensity * 0.12);
      const targetX = (idx === 0 ? centrifugalLiftX : centrifugalLiftX * 0.18) + this.pitch * 0.12;
      const targetZ =
        (idx === 0 ? centrifugalWhipZ : centrifugalWhipZ * 0.32) + wave;
      seg.rotation.x = THREE.MathUtils.lerp(seg.rotation.x, targetX, Math.min(1, dt * 12));
      seg.rotation.z = THREE.MathUtils.lerp(seg.rotation.z, targetZ, Math.min(1, dt * 12));
    });
  }

  applySkin(skinId) {
    const skin = BULL_SKINS.find((s) => s.id === skinId) ?? BULL_SKINS[0];
    this.skinId = skin.id;
    this.materials.body.color.setHex(skin.bodyColor);
    this.materials.body.roughness = skin.bodyRoughness;
    this.materials.body.metalness = skin.bodyMetalness;
    this.materials.body.emissive.setHex(skin.emissiveColor);
    this.materials.body.emissiveIntensity = skin.emissiveIntensity;

    this.materials.accent.color.setHex(skin.accentColor);
    this.materials.accent.emissive.setHex(skin.id === 'neon' ? skin.accentColor : 0x000000);
    this.materials.accent.emissiveIntensity = skin.id === 'neon' ? 0.75 : 0;

    this.materials.saddle.color.setHex(skin.saddleColor);
    this.materials.horn.color.setHex(skin.hornColor);
    this.materials.horn.emissive.setHex(skin.id === 'neon' ? skin.hornColor : 0x000000);
    this.materials.horn.emissiveIntensity = skin.id === 'neon' ? 0.55 : 0;
  }

  setRopeGlow(isGrabbed, isWarning = false) {
    if (isWarning) {
      this.materials.rope.emissive.setHex(0xff3b30);
      this.materials.rope.emissiveIntensity = 1.2;
    } else if (isGrabbed) {
      this.materials.rope.emissive.setHex(0x22d3ee);
      this.materials.rope.emissiveIntensity = 0.85;
    } else {
      this.materials.rope.emissive.setHex(0x221605);
      this.materials.rope.emissiveIntensity = 0.2;
    }
  }

  setCustomPreset(preset) {
    this.customPreset = sanitizeCustomPreset(preset);
  }

  configureMode(modeId, dailyDate = getDailyDateString(), customPreset = null) {
    this.modeId = MODES[modeId] ? modeId : 'pro';
    if (customPreset) {
      this.customPreset = sanitizeCustomPreset(customPreset);
    }

    if (this.modeId === 'custom') {
      const p = this.customPreset;
      const baseInt = p.ramp === 'instant' ? 0.88 : p.ramp === 'heavy' ? 0.38 : 0.42;
      const rampRate = p.ramp === 'instant' ? 0.014 : p.ramp === 'heavy' ? 0.032 : 0.022;
      const maxInt = Math.min(1.5, 0.72 + Math.max(p.spin, p.buck) * 0.38);
      const minAttack = Math.max(1.8, 4.6 / p.freq);
      const maxAttack = Math.max(2.6, 7.2 / p.freq);

      this.modeConfig = {
        ...MODES.custom,
        baseIntensity: baseInt,
        rampRate,
        maxIntensity: maxInt,
        balanceTolerance: THREE.MathUtils.clamp(1.18 - (p.buck - 0.8) * 0.22, 0.74, 1.35),
        attackMinInterval: minAttack,
        attackMaxInterval: maxAttack,
        scoreRate: Math.round(55 * (0.5 + (p.spin + p.buck) * 0.3)),
      };
    } else {
      this.modeConfig = MODES[this.modeId];
    }

    this.rng =
      this.modeId === 'daily'
        ? createSeededRng(`mechbull-daily-${dailyDate}`)
        : Math.random;
  }

  resetPose(modeId = this.modeId) {
    this.configureMode(modeId);
    this.rideTime = 0;
    this.intensity = this.modeConfig.baseIntensity;
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.yawVelocity = 0;
    this.pitchVelocity = 0;
    this.rollVelocity = 0;
    this.verticalOffset = 0;
    this.spinDir = this.rng() > 0.5 ? 1 : -1;
    this.phaseOffset = this.rng() * Math.PI * 2;
    this.activeAttack = null;
    this.attackPhase = 'idle';
    this.attackTimer = 0;
    this.pistonKickCount = 0;
    this.lastPeriodicKickTime = 0;
    this.nextAttackTimer =
      this.modeConfig.attackMinInterval +
      this.rng() * (this.modeConfig.attackMaxInterval - this.modeConfig.attackMinInterval);

    for (const p of this.steamParticles) {
      p.life = 0;
      p.mesh.visible = false;
    }

    this._applyTransforms();
    this._setEyeColor(EYE_IDLE_COLOR, 1.8);
  }

  _setEyeColor(color, emissiveIntensity = 2.4) {
    this.materials.eye.color.copy(color);
    this.materials.eye.emissive.copy(color);
    this.materials.eye.emissiveIntensity = emissiveIntensity;
  }

  _startNextAttack() {
    const roll = this.rng();
    let attackType = 'whip';
    if (this.modeId === 'rookie') {
      attackType = roll < 0.45 ? 'whip' : roll < 0.8 ? 'piston' : 'corkscrew';
    } else if (this.modeId === 'mad_bull') {
      attackType = roll < 0.34 ? 'whip' : roll < 0.67 ? 'piston' : 'corkscrew';
    } else {
      attackType = roll < 0.38 ? 'whip' : roll < 0.72 ? 'piston' : 'corkscrew';
    }

    this.activeAttack = attackType;
    this.attackPhase = 'telegraph';
    this.attackTimer = 0;
    this.pistonKickCount = 0;
    this._emitNostrilSteam();
    return attackType;
  }

  update(dt, { active = false, countdown = false, feverActive = false, timeScale = 1 } = {}) {
    const safeRawDt = Math.min(dt, 0.05);
    const scaledDt = safeRawDt * timeScale;
    let telegraphEvent = null;
    let kickEvent = false;

    this._updateSteam(safeRawDt);

    if (!active) {
      this.idleTime += safeRawDt;
      const breathAmp = countdown ? 0.06 : 0.025;
      const breathSpeed = countdown ? 5.5 : 2.1;
      this.pitch = THREE.MathUtils.lerp(this.pitch, Math.sin(this.idleTime * breathSpeed) * breathAmp, 0.12);
      this.roll = THREE.MathUtils.lerp(this.roll, Math.cos(this.idleTime * breathSpeed * 0.7) * breathAmp * 0.6, 0.12);
      this.yaw = THREE.MathUtils.lerp(this.yaw, 0, 0.08);
      this.yawVelocity = 0;
      this.pitchVelocity = 0;
      this.rollVelocity = 0;
      this.verticalOffset = Math.sin(this.idleTime * breathSpeed) * 0.02;
      this.headGroup.rotation.x = countdown ? -0.18 + Math.sin(this.idleTime * 9) * 0.06 : 0;
      this._updateWhippingTail(safeRawDt, this.idleTime);
      this._setEyeColor(countdown ? EYE_ATTACK_COLORS.whip : EYE_IDLE_COLOR, countdown ? 2.8 : 1.8);
      this._applyTransforms();
      return this.getTelemetry({ telegraphEvent, kickEvent });
    }

    const attackDt =
      feverActive && this.attackPhase === 'telegraph' ? scaledDt * 0.62 : scaledDt;

    this.rideTime += scaledDt;
    const cfg = this.modeConfig;
    const isCustom = this.modeId === 'custom';
    const spinScale = isCustom ? this.customPreset.spin : 1.0;
    const buckScale = isCustom ? this.customPreset.buck : 1.0;

    if (isCustom && this.customPreset.ramp === 'heavy') {
      // Heavy Galaxy-Style: curved acceleration that surges dramatically after initial seconds
      const tNorm = Math.min(1, this.rideTime / 24);
      const curved = tNorm * tNorm * (3 - 2 * tNorm);
      this.intensity = cfg.baseIntensity + (cfg.maxIntensity - cfg.baseIntensity) * curved;
    } else {
      this.intensity = Math.min(cfg.maxIntensity, cfg.baseIntensity + this.rideTime * cfg.rampRate);
    }

    const prevPitch = this.pitch;
    const prevRoll = this.roll;

    let targetPitch = 0;
    let targetRoll = 0;
    let targetYawVel = 0;
    let targetVertical = 0;

    if (!this.activeAttack) {
      this.nextAttackTimer -= scaledDt;
      if (this.nextAttackTimer <= 0) {
        telegraphEvent = this._startNextAttack();
      }
    }

    if (this.activeAttack) {
      this.attackTimer += attackDt;
      const telegraphDuration = this.activeAttack === 'piston' ? 0.42 : 0.45;
      const executeDuration =
        this.activeAttack === 'whip' ? 1.55 : this.activeAttack === 'piston' ? 1.65 : 2.1;

      if (this.attackPhase === 'telegraph') {
        const pulse = 0.5 + 0.5 * Math.sin(this.attackTimer * 36);
        this._setEyeColor(EYE_ATTACK_COLORS[this.activeAttack], 2.4 + pulse * 2.2);
        targetPitch = 0.24 * buckScale;
        targetRoll = Math.sin(this.attackTimer * 24) * 0.05;
        targetYawVel = this.yawVelocity * 0.25;
        targetVertical = -0.09;
        this.headGroup.rotation.x = 0.28;

        // Emit rapid white steam puffs from nostrils during telegraph crouch
        this._steamEmitAccum += safeRawDt;
        if (this._steamEmitAccum >= 0.09) {
          this._steamEmitAccum = 0;
          this._emitNostrilSteam();
        }

        if (this.attackTimer >= telegraphDuration) {
          this.attackPhase = 'execute';
          this.attackTimer = 0;
          if (this.activeAttack === 'whip') {
            this.spinDir *= -1;
            kickEvent = true;
          }
        }
      } else if (this.attackPhase === 'execute') {
        const t = this.attackTimer;
        const progress = Math.min(1, t / executeDuration);
        this._setEyeColor(EYE_ATTACK_COLORS[this.activeAttack], 3.6);
        this.headGroup.rotation.x = -0.15;

        if (this.activeAttack === 'whip') {
          const env = Math.sin(progress * Math.PI);
          targetYawVel = this.spinDir * (2.25 + this.intensity * 1.45) * (0.45 + 0.75 * env) * spinScale;
          targetRoll = -this.spinDir * (0.28 + this.intensity * 0.16) * env * buckScale;
          targetPitch = Math.sin(t * 9.5) * 0.22 * this.intensity * buckScale;
          targetVertical = Math.sin(t * 10) * 0.05 * buckScale;
        } else if (this.activeAttack === 'piston') {
          const cycle = progress * 3;
          const kickIndex = Math.floor(cycle) + 1;
          if (kickIndex > this.pistonKickCount && kickIndex <= 3) {
            this.pistonKickCount = kickIndex;
            kickEvent = true;
          }
          const wave = Math.sin(cycle * Math.PI * 2);
          targetPitch = wave * (0.44 + this.intensity * 0.14) * buckScale;
          targetRoll = Math.cos(cycle * Math.PI * 2) * 0.14 * buckScale;
          targetYawVel = this.spinDir * (0.55 + this.intensity * 0.5) * spinScale;
          targetVertical = Math.max(0, -wave) * 0.14 * buckScale;
        } else {
          const env = Math.sin(progress * Math.PI);
          targetYawVel = this.spinDir * (2.0 + this.intensity * 1.25) * (0.5 + 0.6 * env) * spinScale;
          targetRoll = Math.sin(t * 8.2) * (0.36 + this.intensity * 0.15) * buckScale;
          targetPitch = Math.cos(t * 6.4) * (0.24 + this.intensity * 0.1) * buckScale;
          targetVertical = Math.sin(t * 8.2) * 0.06 * buckScale;
        }

        if (t >= executeDuration) {
          this.activeAttack = null;
          this.attackPhase = 'idle';
          this.attackTimer = 0;
          const speedScale = Math.max(0.62, 1.08 - this.intensity * 0.34);
          this.nextAttackTimer =
            (cfg.attackMinInterval +
              this.rng() * (cfg.attackMaxInterval - cfg.attackMinInterval)) *
            speedScale;
          this._setEyeColor(EYE_IDLE_COLOR, 2.0);
        }
      }
    } else {
      const t = this.rideTime + this.phaseOffset;
      const feverDamp = feverActive ? 0.85 : 1.0;

      if (this.modeId === 'rookie') {
        targetYawVel = this.spinDir * (0.65 + 0.55 * Math.sin(t * 0.7)) * this.intensity * 1.65;
        targetPitch = Math.sin(t * 2.5) * 0.24 * this.intensity;
        targetRoll = Math.cos(t * 1.9) * 0.2 * this.intensity;
      } else if (this.modeId === 'mad_bull') {
        const flip = Math.sin(t * 0.95) >= 0 ? 1 : -1;
        targetYawVel =
          flip * this.spinDir * (1.2 + 0.85 * Math.sin(t * 1.65)) * this.intensity * 1.55;
        targetPitch =
          (Math.sin(t * 4.2) * 0.28 + Math.sin(t * 7.1) * 0.14) * this.intensity;
        targetRoll =
          (Math.cos(t * 3.6) * 0.26 + Math.sin(t * 5.8) * 0.12) * this.intensity;
      } else {
        targetYawVel =
          this.spinDir *
          (0.85 + 0.75 * Math.sin(t * 0.85) + 0.35 * Math.cos(t * 1.9)) *
          this.intensity *
          1.55 *
          spinScale;
        targetPitch =
          (Math.sin(t * 3.3) * 0.25 + Math.sin(t * 5.7) * 0.11) * this.intensity * buckScale;
        targetRoll =
          (Math.cos(t * 2.7) * 0.23 + Math.sin(t * 4.4) * 0.09) * this.intensity * buckScale;
      }

      const kickInterval =
        this.modeId === 'rookie'
          ? 4.8
          : this.modeId === 'mad_bull'
            ? 2.4
            : isCustom
              ? Math.max(1.8, 3.2 / this.customPreset.freq)
              : 3.2;
      if (this.rideTime - this.lastPeriodicKickTime >= kickInterval) {
        this.lastPeriodicKickTime = this.rideTime;
        kickEvent = true;
      }
      const sinceKick = this.rideTime - this.lastPeriodicKickTime;
      if (sinceKick < 0.38) {
        const kickWave = Math.sin((sinceKick / 0.38) * Math.PI);
        targetPitch -= kickWave * (0.24 + this.intensity * 0.14) * buckScale;
        targetVertical += kickWave * 0.11 * buckScale;
      }

      targetYawVel *= feverDamp;
      targetPitch *= feverDamp;
      targetRoll *= feverDamp;
      this.headGroup.rotation.x = THREE.MathUtils.lerp(this.headGroup.rotation.x, -targetPitch * 0.5, 0.15);
      this._setEyeColor(EYE_IDLE_COLOR, 1.9 + this.intensity * 0.6);
    }

    const blend = Math.min(1, scaledDt * 9.5);
    this.yawVelocity = THREE.MathUtils.lerp(this.yawVelocity, targetYawVel, blend);
    this.pitch = THREE.MathUtils.lerp(this.pitch, THREE.MathUtils.clamp(targetPitch, -0.78, 0.78), blend);
    this.roll = THREE.MathUtils.lerp(this.roll, THREE.MathUtils.clamp(targetRoll, -0.72, 0.72), blend);
    this.verticalOffset = THREE.MathUtils.lerp(this.verticalOffset, targetVertical, blend);

    this.yaw += this.yawVelocity * scaledDt;
    this.pitchVelocity = scaledDt > 0 ? (this.pitch - prevPitch) / scaledDt : 0;
    this.rollVelocity = scaledDt > 0 ? (this.roll - prevRoll) / scaledDt : 0;

    this._updateWhippingTail(safeRawDt, this.rideTime);
    this._applyTransforms();

    return this.getTelemetry({ telegraphEvent, kickEvent });
  }

  _applyTransforms() {
    this.yawPivot.rotation.y = this.yaw;
    this.yawPivot.position.y = 0.92 + this.verticalOffset;
    this.motionPivot.rotation.x = this.pitch;
    this.motionPivot.rotation.z = this.roll;
  }

  getTelemetry({ telegraphEvent = null, kickEvent = false } = {}) {
    return {
      modeId: this.modeId,
      modeConfig: this.modeConfig,
      intensity: this.intensity,
      yaw: this.yaw,
      pitch: this.pitch,
      roll: this.roll,
      yawVelocity: this.yawVelocity,
      pitchVelocity: this.pitchVelocity,
      rollVelocity: this.rollVelocity,
      activeAttack: this.activeAttack,
      attackPhase: this.attackPhase,
      attackLabel: this.activeAttack ? ATTACK_LABELS[this.activeAttack] : null,
      telegraphEvent,
      kickEvent,
    };
  }
}
