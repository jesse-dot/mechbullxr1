import * as THREE from 'three';

const GHOST_STORAGE_KEY = 'mechbull_xr_ghosts_v2';
const GHOST_TOGGLE_KEY = 'mechbull_xr_ghost_enabled_v1';
const SAMPLE_INTERVAL = 0.1;
const MAX_RECORD_SECONDS = 90;
const MAX_KEYFRAMES = Math.floor(MAX_RECORD_SECONDS / SAMPLE_INTERVAL);
const DAMPED_PITCH_ROLL = 0.35;

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class GhostRiderSystem {
  constructor(scene, saddleAnchor) {
    this.scene = scene;
    this.saddleAnchor = saddleAnchor;
    this.enabled = this._loadToggle();
    this.savedRuns = this._loadRuns();

    this.recording = false;
    this.recordSampleAccum = 0;
    this.currentRecording = [];
    this.activePlayback = null;
    this.playbackIndex = 0;
    this.beatGhostTriggered = false;

    this._saddlePos = new THREE.Vector3();
    this._frameEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._frameQuat = new THREE.Quaternion();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._headWorldPos = new THREE.Vector3();
    this._leftShoulder = new THREE.Vector3();
    this._rightShoulder = new THREE.Vector3();
    this._armDir = new THREE.Vector3();
    this._armMid = new THREE.Vector3();
    this._upAxis = new THREE.Vector3(0, 1, 0);

    this._currentFade = 1;
    this._currentHeadNearFade = 1;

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
      // If storage is full, drop oldest mode ghost and retry once.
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

    // Separate materials for head/torso (near-camera faded in first-person) vs hands/arms (always visible)
    this.headFillMat = new THREE.MeshBasicMaterial({
      color: 0x00f5ff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.headWireMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.limbFillMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.limbWireMat = new THREE.MeshBasicMaterial({
      color: 0xa5f3fc,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });

    // Head + neon cowboy hat
    this.headGroup = new THREE.Group();
    const headCore = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), this.headFillMat);
    const headWire = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), this.headWireMat);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.02, 14), this.headWireMat);
    hatBrim.position.y = 0.085;
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.125, 0.11, 12), this.headFillMat);
    hatCrown.position.y = 0.145;
    this.headGroup.add(headCore, headWire, hatBrim, hatCrown);
    this.root.add(this.headGroup);

    // Translucent wireframe torso
    this.torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.34, 6, 12), this.headWireMat);
    this.root.add(this.torsoMesh);

    // Holographic shoulder lean ring (subtle visual indicator in peripheral view)
    this.leanRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.012, 8, 20),
      this.limbFillMat,
    );
    this.leanRing.rotation.x = Math.PI / 2;
    this.root.add(this.leanRing);

    // Glowing left & right hands + connecting neon arm cylinders
    const handGeo = new THREE.SphereGeometry(0.06, 10, 8);
    this.leftHand = new THREE.Mesh(handGeo, this.limbFillMat);
    this.leftHand.add(new THREE.Mesh(handGeo, this.limbWireMat));
    this.rightHand = new THREE.Mesh(handGeo, this.limbFillMat);
    this.rightHand.add(new THREE.Mesh(handGeo, this.limbWireMat));

    const armGeo = new THREE.CylinderGeometry(0.024, 0.028, 1, 8);
    this.leftArm = new THREE.Mesh(armGeo, this.limbFillMat);
    this.rightArm = new THREE.Mesh(armGeo, this.limbFillMat);

    this.root.add(this.leftHand, this.rightHand, this.leftArm, this.rightArm);

    // Mounted in scene root so we match the exact damped 0.35x rider frame (never double-tilted!)
    this.scene.add(this.root);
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

  getSavedInfo(modeId) {
    const run = this.savedRuns[modeId];
    if (!run || !Array.isArray(run.frames) || run.frames.length < 2) {
      return { hasGhost: false, duration: 0, score: 0 };
    }
    return {
      hasGhost: true,
      duration: run.duration ?? run.frames[run.frames.length - 1][0] ?? 0,
      score: run.score ?? 0,
    };
  }

  hasGhostForMode(modeId) {
    return this.getSavedInfo(modeId).hasGhost;
  }

  startRide(modeId) {
    this.recording = true;
    this.recordSampleAccum = 0;
    this.currentRecording = [];
    this.playbackIndex = 0;
    this.beatGhostTriggered = false;

    const saved = this.savedRuns[modeId];
    this.activePlayback =
      saved && Array.isArray(saved.frames) && saved.frames.length >= 2 ? saved : null;

    if (this.enabled && this.activePlayback) {
      // Snap to saddle and apply frame 0 immediately so the ghost never flashes at world origin
      this.saddleAnchor.updateMatrixWorld(true);
      this.saddleAnchor.getWorldPosition(this._saddlePos);
      this.root.position.copy(this._saddlePos);
      this._applyInterpolatedFrame(0);
      this.root.visible = true;
    } else {
      this.root.visible = false;
    }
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

    if (frames.length < 2) return false;

    const roundedScore = Math.round(score);
    const existing = this.savedRuns[modeId];
    const isBest =
      !existing ||
      roundedScore > (existing.score ?? 0) ||
      (roundedScore === existing.score && duration > (existing.duration ?? 0));

    if (isBest) {
      this.savedRuns[modeId] = {
        score: roundedScore,
        duration: round3(duration),
        frames,
      };
      this._saveRuns();
      return true;
    }
    return false;
  }

  // Called by Jumbotron during its offscreen third-person pass so the full cowboy silhouette always appears on the big screen
  setThirdPersonOverride(isThirdPerson) {
    if (!this.root.visible) return;
    if (isThirdPerson) {
      this.headFillMat.opacity = 0.34 * this._currentFade;
      this.headWireMat.opacity = 0.56 * this._currentFade;
    } else {
      this.headFillMat.opacity = 0.28 * this._currentFade * this._currentHeadNearFade;
      this.headWireMat.opacity = 0.48 * this._currentFade * this._currentHeadNearFade;
    }
  }

  _positionArm(armMesh, startVec, endVec) {
    this._armDir.subVectors(endVec, startVec);
    const len = this._armDir.length();
    if (len < 0.02) {
      armMesh.visible = false;
      return;
    }
    armMesh.visible = true;
    this._armMid.addVectors(startVec, endVec).multiplyScalar(0.5);
    armMesh.position.copy(this._armMid);
    armMesh.scale.set(1, len, 1);
    armMesh.quaternion.setFromUnitVectors(this._upAxis, this._armDir.normalize());
  }

  _applyInterpolatedFrame(rideTime) {
    const frames = this.activePlayback.frames;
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
      lerpAngle(a[4], b[4], alpha),
      lerpAngle(a[5], b[5], alpha),
      lerpAngle(a[6], b[6], alpha),
      'YXZ',
    );

    const torsoY = Math.max(0.28, hy - 0.34);
    this.torsoMesh.position.set(hx * 0.72, torsoY, hz * 0.72);
    this.torsoMesh.rotation.z = THREE.MathUtils.clamp(-hx * 0.65, -0.5, 0.5);
    this.torsoMesh.rotation.x = THREE.MathUtils.clamp(hz * 0.45, -0.4, 0.4);

    this.leanRing.position.set(hx * 0.8, torsoY + 0.14, hz * 0.8);
    this.leanRing.rotation.y = this.headGroup.rotation.y;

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

    this._leftShoulder.set(hx * 0.72 - 0.17, torsoY + 0.13, hz * 0.72);
    this._rightShoulder.set(hx * 0.72 + 0.17, torsoY + 0.13, hz * 0.72);
    this._positionArm(this.leftArm, this._leftShoulder, this.leftHand.position);
    this._positionArm(this.rightArm, this._rightShoulder, this.rightHand.position);
  }

  update(dt, rideTime, bullTelemetry, normalizedPose, viewerCameraWorldPos = null) {
    // 1. Align ghost rig to the EXACT damped 0.35x saddle rider frame
    this.saddleAnchor.getWorldPosition(this._saddlePos);
    this.root.position.copy(this._saddlePos);
    if (bullTelemetry) {
      this._frameEuler.set(
        bullTelemetry.pitch * DAMPED_PITCH_ROLL,
        bullTelemetry.yaw,
        bullTelemetry.roll * DAMPED_PITCH_ROLL,
        'YXZ',
      );
      this._frameQuat.setFromEuler(this._frameEuler);
      this.root.quaternion.slerp(this._frameQuat, Math.min(1, dt * 16));
    }

    // 2. Sample lightweight normalized keyframes every ~0.1s
    if (this.recording && normalizedPose && this.currentRecording.length < MAX_KEYFRAMES) {
      this.recordSampleAccum += dt;
      if (this.currentRecording.length === 0 || this.recordSampleAccum >= SAMPLE_INTERVAL) {
        this.recordSampleAccum = 0;
        this._euler.setFromQuaternion(normalizedPose.headQuat, 'YXZ');

        this.currentRecording.push([
          round3(rideTime),
          round3(normalizedPose.headPos.x),
          round3(normalizedPose.headPos.y),
          round3(normalizedPose.headPos.z),
          round3(this._euler.x),
          round3(this._euler.y),
          round3(this._euler.z),
          round3(normalizedPose.leftHandPos.x),
          round3(normalizedPose.leftHandPos.y),
          round3(normalizedPose.leftHandPos.z),
          round3(normalizedPose.rightHandPos.x),
          round3(normalizedPose.rightHandPos.y),
          round3(normalizedPose.rightHandPos.z),
        ]);
      }
    }

    // 3. Playback interpolation + near-camera anti-clip fade
    let beatGhost = false;
    let ghostDuration = 0;

    if (!this.enabled || !this.activePlayback) {
      this.root.visible = false;
      return { beatGhost, ghostDuration };
    }

    const frames = this.activePlayback.frames;
    const lastTime = frames[frames.length - 1][0];
    ghostDuration = this.activePlayback.duration ?? lastTime;

    if (!this.beatGhostTriggered && rideTime >= lastTime && lastTime >= 2.0) {
      this.beatGhostTriggered = true;
      beatGhost = true;
    }

    if (rideTime > lastTime + 0.7) {
      this.root.visible = false;
      return { beatGhost, ghostDuration };
    }

    this.root.visible = true;
    this._applyInterpolatedFrame(rideTime);
    this.root.updateMatrixWorld(true);

    // End-of-ghost gentle fade-out
    const fade = rideTime > lastTime ? Math.max(0, 1 - (rideTime - lastTime) / 0.7) : 1;
    this._currentFade = fade;

    // Smoothly fade ONLY head/torso when close to the viewer's eyes so wireframe never clips the camera
    let headNearFade = 1;
    if (viewerCameraWorldPos) {
      this.headGroup.getWorldPosition(this._headWorldPos);
      const dist = this._headWorldPos.distanceTo(viewerCameraWorldPos);
      headNearFade = THREE.MathUtils.clamp((dist - 0.34) / 0.32, 0, 1);
    }
    this._currentHeadNearFade = headNearFade;

    this.headFillMat.opacity = 0.28 * fade * headNearFade;
    this.headWireMat.opacity = 0.48 * fade * headNearFade;
    this.limbFillMat.opacity = 0.44 * fade;
    this.limbWireMat.opacity = 0.68 * fade;

    return { beatGhost, ghostDuration };
  }
}
