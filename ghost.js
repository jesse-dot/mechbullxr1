import * as THREE from 'three';

const GHOST_STORAGE_KEY = 'mechbull_xr_ghosts_v1';
const GHOST_TOGGLE_KEY = 'mechbull_xr_ghost_enabled_v1';
const SAMPLE_INTERVAL = 0.1;
const MAX_RECORD_SECONDS = 90;
const MAX_KEYFRAMES = Math.floor(MAX_RECORD_SECONDS / SAMPLE_INTERVAL);

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

export class GhostRiderSystem {
  constructor(saddleAnchor) {
    this.saddleAnchor = saddleAnchor;
    this.enabled = this._loadToggle();
    this.savedRuns = this._loadRuns();

    this.recording = false;
    this.recordSampleAccum = 0;
    this.currentRecording = [];
    this.activePlayback = null;
    this.playbackIndex = 0;

    this._invAnchorMatrix = new THREE.Matrix4();
    this._localPos = new THREE.Vector3();
    this._worldPos = new THREE.Vector3();
    this._worldQuat = new THREE.Quaternion();
    this._anchorQuat = new THREE.Quaternion();
    this._localQuat = new THREE.Quaternion();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');

    this._buildGhostVisual();
  }

  _loadToggle() {
    try {
      const raw = window.localStorage.getItem(GHOST_TOGGLE_KEY);
      return raw === null ? true : raw === 'true';
    } catch {
      return true;
    }
  }

  _saveToggle() {
    try {
      window.localStorage.setItem(GHOST_TOGGLE_KEY, String(this.enabled));
    } catch {
      // Ignore storage quota or private mode errors.
    }
  }

  _loadRuns() {
    try {
      const raw = window.localStorage.getItem(GHOST_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  _saveRuns() {
    try {
      window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(this.savedRuns));
    } catch {
      // If storage is full, drop oldest mode ghost except current and retry once.
      const keys = Object.keys(this.savedRuns);
      if (keys.length > 1) {
        delete this.savedRuns[keys[0]];
        try {
          window.localStorage.setItem(GHOST_STORAGE_KEY, JSON.stringify(this.savedRuns));
        } catch {
          // Gracefully skip persistence if quota remains unavailable.
        }
      }
    }
  }

  _buildGhostVisual() {
    this.root = new THREE.Group();
    this.root.name = 'GhostRiderRig';
    this.root.visible = false;

    this.ghostMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.wireMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });

    // Head + neon cowboy hat
    this.headGroup = new THREE.Group();
    const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), this.ghostMat);
    const headWire = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), this.wireMat);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14), this.wireMat);
    hatBrim.position.y = 0.09;
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.12, 12), this.ghostMat);
    hatCrown.position.y = 0.15;
    this.headGroup.add(headCore, headWire, hatBrim, hatCrown);
    this.root.add(this.headGroup);

    // Translucent wireframe torso anchored beneath head
    this.torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.34, 6, 12), this.wireMat);
    this.root.add(this.torsoMesh);

    // Glowing left & right hands
    const handGeo = new THREE.SphereGeometry(0.065, 10, 8);
    this.leftHand = new THREE.Mesh(handGeo, this.ghostMat);
    this.leftHand.add(new THREE.Mesh(handGeo, this.wireMat));
    this.rightHand = new THREE.Mesh(handGeo, this.ghostMat);
    this.rightHand.add(new THREE.Mesh(handGeo, this.wireMat));
    this.root.add(this.leftHand, this.rightHand);

    this.saddleAnchor.add(this.root);
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(flag) {
    this.enabled = Boolean(flag);
    this._saveToggle();
    if (!this.enabled) {
      this.root.visible = false;
    }
  }

  toggleEnabled() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  hasGhostForMode(modeId) {
    const run = this.savedRuns[modeId];
    return Boolean(run && Array.isArray(run.frames) && run.frames.length >= 2);
  }

  startRide(modeId) {
    this.recording = true;
    this.recordSampleAccum = 0;
    this.currentRecording = [];
    this.playbackIndex = 0;

    const saved = this.savedRuns[modeId];
    this.activePlayback =
      saved && Array.isArray(saved.frames) && saved.frames.length >= 2 ? saved : null;
    this.root.visible = Boolean(this.enabled && this.activePlayback);
  }

  stopRide() {
    this.recording = false;
    this.activePlayback = null;
    this.root.visible = false;
  }

  finishRide(modeId, score, duration) {
    const frames = this.currentRecording;
    this.recording = false;
    this.activePlayback = null;
    this.root.visible = false;

    if (frames.length < 4) return false;

    const existing = this.savedRuns[modeId];
    const isBest =
      !existing ||
      score > (existing.score ?? 0) ||
      (score === existing.score && duration > (existing.duration ?? 0));

    if (isBest) {
      this.savedRuns[modeId] = {
        score: Math.round(score),
        duration: round3(duration),
        frames,
      };
      this._saveRuns();
      return true;
    }
    return false;
  }

  update(dt, rideTime, riderPoseWorld) {
    // 1. Sample lightweight keyframes every ~0.1s relative to saddleAnchor
    if (this.recording && riderPoseWorld && this.currentRecording.length < MAX_KEYFRAMES) {
      this.recordSampleAccum += dt;
      if (this.currentRecording.length === 0 || this.recordSampleAccum >= SAMPLE_INTERVAL) {
        this.recordSampleAccum = 0;
        this.saddleAnchor.updateMatrixWorld(true);
        this._invAnchorMatrix.copy(this.saddleAnchor.matrixWorld).invert();
        this.saddleAnchor.getWorldQuaternion(this._anchorQuat).invert();

        // Head local pos + euler
        this._localPos.copy(riderPoseWorld.headPos).applyMatrix4(this._invAnchorMatrix);
        const hx = round3(this._localPos.x);
        const hy = round3(this._localPos.y);
        const hz = round3(this._localPos.z);

        this._localQuat.copy(this._anchorQuat).multiply(riderPoseWorld.headQuat);
        this._euler.setFromQuaternion(this._localQuat, 'YXZ');
        const hrx = round3(this._euler.x);
        const hry = round3(this._euler.y);
        const hrz = round3(this._euler.z);

        // Left hand local pos
        this._localPos.copy(riderPoseWorld.leftHandPos).applyMatrix4(this._invAnchorMatrix);
        const lx = round3(this._localPos.x);
        const ly = round3(this._localPos.y);
        const lz = round3(this._localPos.z);

        // Right hand local pos
        this._localPos.copy(riderPoseWorld.rightHandPos).applyMatrix4(this._invAnchorMatrix);
        const rx = round3(this._localPos.x);
        const ry = round3(this._localPos.y);
        const rz = round3(this._localPos.z);

        this.currentRecording.push([
          round3(rideTime),
          hx, hy, hz,
          hrx, hry, hrz,
          lx, ly, lz,
          rx, ry, rz,
        ]);
      }
    }

    // 2. Interpolate & render saved Ghost Rider if enabled
    if (!this.enabled || !this.activePlayback) {
      this.root.visible = false;
      return;
    }

    const frames = this.activePlayback.frames;
    const lastFrame = frames[frames.length - 1];
    if (rideTime > lastFrame[0] + 0.6) {
      this.root.visible = false;
      return;
    }

    this.root.visible = true;
    while (
      this.playbackIndex < frames.length - 2 &&
      frames[this.playbackIndex + 1][0] <= rideTime
    ) {
      this.playbackIndex += 1;
    }

    const a = frames[this.playbackIndex];
    const b = frames[Math.min(frames.length - 1, this.playbackIndex + 1)];
    const span = Math.max(0.001, b[0] - a[0]);
    const alpha = THREE.MathUtils.clamp((rideTime - a[0]) / span, 0, 1);

    const hx = THREE.MathUtils.lerp(a[1], b[1], alpha);
    const hy = THREE.MathUtils.lerp(a[2], b[2], alpha);
    const hz = THREE.MathUtils.lerp(a[3], b[3], alpha);
    this.headGroup.position.set(hx, hy, hz);
    this.headGroup.rotation.set(
      THREE.MathUtils.lerp(a[4], b[4], alpha),
      THREE.MathUtils.lerp(a[5], b[5], alpha),
      THREE.MathUtils.lerp(a[6], b[6], alpha),
      'YXZ',
    );

    this.torsoMesh.position.set(hx * 0.65, Math.max(0.25, hy - 0.38), hz * 0.65);
    this.torsoMesh.rotation.z = -hx * 0.55;
    this.torsoMesh.rotation.x = hz * 0.45;

    this.leftHand.position.set(
      THREE.MathUtils.lerp(a[7], b[7], alpha),
      THREE.MathUtils.lerp(a[8], b[8], alpha),
      THREE.MathUtils.lerp(a[9], b[9], alpha),
    );
    this.rightHand.position.set(
      THREE.MathUtils.lerp(a[10], b[10], alpha),
      THREE.MathUtils.lerp(a[11], b[11], alpha),
      THREE.MathUtils.lerp(a[12], b[12], alpha),
    );

    // Gentle fade-out after passing the ghost's recorded finish
    const fade = rideTime > lastFrame[0] ? Math.max(0, 1 - (rideTime - lastFrame[0]) / 0.6) : 1;
    this.ghostMat.opacity = 0.34 * fade;
    this.wireMat.opacity = 0.55 * fade;
  }
}
