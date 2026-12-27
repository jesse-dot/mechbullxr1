import * as THREE from 'three';

const ROPE_GRAB_RADIUS = 0.44;
const DAMPED_PITCH_ROLL = 0.35;

export class BullRider {
  constructor({ cameraRig, camera, controllers, renderer, onQuickRetry }) {
    this.rig = cameraRig;
    this.camera = camera;
    this.controllers = controllers;
    this.renderer = renderer;
    this.onQuickRetry = onQuickRetry;

    // Rider virtual lean for desktop fallback (X = roll lean, Z = pitch lean)
    this.desktopLean = new THREE.Vector2(0, 0);
    this.keys = new Set();

    // Hand states (0 = left, 1 = right)
    this.desktopLeftGrab = true;
    this.desktopRightRaised = false;
    this.desktopSwipeTimer = 0;
    this.vrHandGrabbing = [false, false];
    this.vrTriggerDown = [false, false];
    this.vrSqueezeDown = [false, false];

    // Calibrated VR neutral head offset inside cameraRig
    this.neutralHeadLocal = new THREE.Vector3(0, 1.45, 0);
    this.hasCalibratedHead = false;

    // Desktop visible free-hand swipe sphere so desktop players can visually smack tokens
    this.desktopFreeHandMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.9,
        roughness: 0.25,
        metalness: 0.4,
      }),
    );
    this.desktopFreeHandMesh.visible = false;
    this.rig.add(this.desktopFreeHandMesh);

    // Reusable scratch vectors / quaternions to avoid GC spikes in XR
    this._saddlePos = new THREE.Vector3();
    this._ropePos = new THREE.Vector3();
    this._ctrlPos = new THREE.Vector3();
    this._headPos = new THREE.Vector3();
    this._targetEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._targetQuat = new THREE.Quaternion();
    this._freeHandPositions = [];

    this.prevHandsOnRope = 2;
    this.lastState = {
      handsOnRope: 2,
      freeHandRaised: false,
      styleMultiplier: 1,
      balanceError: 0,
      centered: true,
      ropeGrabChanged: false,
      ropeGrabbedNow: false,
      leanVector: { x: 0, z: 0 },
    };

    this._bindKeyboard();
    this._bindControllers();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (event) => {
      const code = event.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        event.preventDefault();
      }
      if (!event.repeat) {
        if (code === 'Space') {
          this.desktopLeftGrab = !this.desktopLeftGrab;
        } else if (code === 'KeyE') {
          this.desktopRightRaised = true;
          this.desktopSwipeTimer = 0.65;
        } else if (code === 'KeyR' && typeof this.onQuickRetry === 'function') {
          this.onQuickRetry();
        }
      }
      this.keys.add(code);
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
      if (event.code === 'KeyE') {
        this.desktopRightRaised = false;
      }
    });
  }

  _bindControllers() {
    this.controllers.forEach((ctrl, idx) => {
      ctrl.addEventListener('selectstart', () => {
        this.vrTriggerDown[idx] = true;
      });
      ctrl.addEventListener('selectend', () => {
        this.vrTriggerDown[idx] = false;
      });
      ctrl.addEventListener('squeezestart', () => {
        this.vrSqueezeDown[idx] = true;
      });
      ctrl.addEventListener('squeezeend', () => {
        this.vrSqueezeDown[idx] = false;
      });
    });
  }

  isVRPresenting() {
    return Boolean(this.renderer?.xr?.isPresenting);
  }

  calibrateHead() {
    if (this.isVRPresenting()) {
      const xrCam = this.renderer.xr.getCamera();
      this.neutralHeadLocal.copy(xrCam.position);
      this.hasCalibratedHead = true;
    } else {
      this.neutralHeadLocal.set(0, 1.45, 0);
      this.hasCalibratedHead = true;
    }
  }

  resetForRide() {
    this.desktopLean.set(0, 0);
    this.desktopLeftGrab = true;
    this.desktopRightRaised = false;
    this.desktopSwipeTimer = 0;
    this.vrHandGrabbing = [false, false];
    this.prevHandsOnRope = this.isVRPresenting() ? 1 : 2;
    this.calibrateHead();
  }

  placeAtSpectatorSpot() {
    this.desktopFreeHandMesh.visible = false;
    if (this.isVRPresenting()) {
      // Safe upright spectator position facing arena scoreboard & retry panel
      this.rig.position.set(0, 0, 3.2);
      this.rig.rotation.set(0, 0, 0);
    } else {
      // Desktop preview camera at (0, 1.6, 2.8)
      this.rig.position.set(0, 0, 0);
      this.rig.rotation.set(0, 0, 0);
      this.camera.position.set(0, 1.6, 2.8);
      this.camera.lookAt(0, 1.45, -1.6);
    }
  }

  triggerHaptics(strength = 0.55, durationMs = 55, handIndex = -1) {
    if (!this.isVRPresenting()) return;
    const session = this.renderer.xr.getSession();
    if (!session) return;
    let i = 0;
    for (const source of session.inputSources) {
      if (handIndex === -1 || handIndex === i) {
        const actuator = source?.gamepad?.hapticActuators?.[0];
        if (actuator && typeof actuator.pulse === 'function') {
          actuator.pulse(Math.min(1, Math.max(0.05, strength)), durationMs).catch(() => {});
        }
      }
      i += 1;
    }
  }

  getFreeHandWorldPositions() {
    return this._freeHandPositions;
  }

  update(dt, bull, bullTelemetry, state) {
    const isRidingOrCountdown = state === 'RIDING' || state === 'COUNTDOWN';
    if (!isRidingOrCountdown) {
      this.placeAtSpectatorSpot();
      this._freeHandPositions.length = 0;
      return this.lastState;
    }

    bull.root.updateMatrixWorld(true);
    bull.saddleAnchor.getWorldPosition(this._saddlePos);
    bull.ropePoint.getWorldPosition(this._ropePos);

    // Anchor camera rig to saddleAnchor with FULL yaw and DAMPED pitch/roll (0.35x)
    const seatHeightOffset = this.isVRPresenting() ? -0.62 : 0.0;
    this.rig.position.set(
      this._saddlePos.x,
      this._saddlePos.y + seatHeightOffset,
      this._saddlePos.z,
    );

    this._targetEuler.set(
      bullTelemetry.pitch * DAMPED_PITCH_ROLL,
      bullTelemetry.yaw,
      bullTelemetry.roll * DAMPED_PITCH_ROLL,
      'YXZ',
    );
    this._targetQuat.setFromEuler(this._targetEuler);
    this.rig.quaternion.slerp(this._targetQuat, Math.min(1, dt * 16));
    this.rig.updateMatrixWorld(true);

    // Desktop keyboard input for leaning + swipe hand
    if (!this.isVRPresenting()) {
      const inputX =
        (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
        (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const inputZ =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

      this.desktopLean.x = THREE.MathUtils.lerp(this.desktopLean.x, inputX, Math.min(1, dt * 8));
      this.desktopLean.y = THREE.MathUtils.lerp(this.desktopLean.y, inputZ, Math.min(1, dt * 8));

      // Place desktop camera cleanly above the saddle looking forward over the bull's horns
      this.camera.position.set(
        this.desktopLean.x * 0.24,
        0.92 - Math.abs(this.desktopLean.x) * 0.04,
        0.34 - this.desktopLean.y * 0.16,
      );
      this.camera.rotation.set(
        -0.14 - this.desktopLean.y * 0.08,
        0,
        -this.desktopLean.x * 0.1,
      );

      if (this.desktopSwipeTimer > 0) {
        this.desktopSwipeTimer = Math.max(0, this.desktopSwipeTimer - dt);
      }
    }

    // Track rope grab, free hand height, and free hand world coordinates
    this._freeHandPositions.length = 0;
    let handsOnRope = 0;
    let freeHandRaised = false;
    let ropeGrabChanged = false;
    let ropeGrabbedNow = false;

    if (this.isVRPresenting()) {
      const xrCam = this.renderer.xr.getCamera();
      this._headPos.copy(xrCam.position);
      const headThresholdY = Math.max(1.15, this._headPos.y - 0.06);

      this.controllers.forEach((ctrl, idx) => {
        ctrl.getWorldPosition(this._ctrlPos);
        const distToRope = this._ctrlPos.distanceTo(this._ropePos);
        const wantsGrab = this.vrSqueezeDown[idx] || this.vrTriggerDown[idx];
        const wasGrabbing = this.vrHandGrabbing[idx];

        // Allow grabbing when hand is near rope and trigger/squeeze held (or keep latched slightly further)
        const grabRadius = wasGrabbing ? ROPE_GRAB_RADIUS * 1.3 : ROPE_GRAB_RADIUS;
        const isGrabbing = wantsGrab && distToRope <= grabRadius;

        if (isGrabbing !== wasGrabbing) {
          this.vrHandGrabbing[idx] = isGrabbing;
          ropeGrabChanged = true;
          if (isGrabbing) {
            ropeGrabbedNow = true;
            this.triggerHaptics(0.65, 55, idx);
          } else {
            this.triggerHaptics(0.25, 25, idx);
          }
        }

        if (isGrabbing) {
          handsOnRope += 1;
        } else {
          this._freeHandPositions.push(this._ctrlPos.clone());
          if (ctrl.position.y >= headThresholdY) {
            freeHandRaised = true;
          }
        }
      });
    } else {
      // Desktop fallback:
      // - Left hand toggles rope grab via Space (starts grabbed)
      // - Right hand is on rope by default unless E is held/swiping (free hand raised)
      //   or when left hand is released AND E is held -> hands-free 3x!
      const rightFree = this.desktopRightRaised || this.desktopSwipeTimer > 0;
      handsOnRope = (this.desktopLeftGrab ? 1 : 0) + (rightFree ? 0 : 1);
      freeHandRaised = rightFree;

      if (handsOnRope !== this.prevHandsOnRope) {
        ropeGrabChanged = true;
        ropeGrabbedNow = handsOnRope > this.prevHandsOnRope;
      }

      this.desktopFreeHandMesh.visible = rightFree;
      if (rightFree) {
        const swipePhase =
          this.desktopSwipeTimer > 0 ? Math.sin((1 - this.desktopSwipeTimer / 0.65) * Math.PI) : 0;
        const reachX = 0.52 + swipePhase * 0.42 + this.desktopLean.x * 0.25;
        const reachY = 1.02 + swipePhase * 0.22;
        const reachZ = -0.35 - swipePhase * 0.58;
        this.desktopFreeHandMesh.position.set(reachX, reachY, reachZ);
        this.desktopFreeHandMesh.updateMatrixWorld(true);
        const handWorld = new THREE.Vector3();
        this.desktopFreeHandMesh.getWorldPosition(handWorld);
        this._freeHandPositions.push(handWorld);
      }
    }

    this.prevHandsOnRope = handsOnRope;

    // Style Multiplier rules:
    // - Both hands on rope: 1x (safer balance threshold)
    // - 1 hand on rope + free hand raised above head height: 2x Style Multiplier
    // - Hands-free (0 hands on rope): 3x Style Multiplier
    let styleMultiplier = 1;
    if (handsOnRope === 0) {
      styleMultiplier = 3;
    } else if (handsOnRope === 1 && freeHandRaised) {
      styleMultiplier = 2;
    }

    // Balance tracking: rider counter-leans against bull pitch, roll, and centrifugal spin force
    let riderLeanX = this.desktopLean.x;
    let riderLeanZ = this.desktopLean.y;
    if (this.isVRPresenting()) {
      const xrCam = this.renderer.xr.getCamera();
      const dx = xrCam.position.x - this.neutralHeadLocal.x;
      const dz = this.neutralHeadLocal.z - xrCam.position.z;
      riderLeanX = THREE.MathUtils.clamp(dx / 0.26, -1.2, 1.2);
      riderLeanZ = THREE.MathUtils.clamp(dz / 0.26, -1.2, 1.2);
    }

    // Required counter-lean vector driven by bull roll/pitch + centrifugal spin torque
    const requiredLeanX = THREE.MathUtils.clamp(
      -bullTelemetry.roll * 1.45 - bullTelemetry.yawVelocity * 0.16,
      -1.15,
      1.15,
    );
    const requiredLeanZ = THREE.MathUtils.clamp(-bullTelemetry.pitch * 1.55, -1.15, 1.15);

    const errX = riderLeanX - requiredLeanX;
    const errZ = riderLeanZ - requiredLeanZ;
    const rawError = Math.hypot(errX, errZ);

    // Two hands on rope provides wider balance forgiveness
    const gripStabilityFactor = handsOnRope === 2 ? 0.78 : handsOnRope === 1 ? 1.0 : 1.22;
    const balanceError = rawError * gripStabilityFactor;
    const centered = balanceError < 0.48 * bullTelemetry.modeConfig.balanceTolerance;

    this.lastState = {
      handsOnRope,
      freeHandRaised,
      styleMultiplier,
      balanceError,
      centered,
      ropeGrabChanged,
      ropeGrabbedNow,
      leanVector: { x: riderLeanX, z: riderLeanZ },
      requiredLean: { x: requiredLeanX, z: requiredLeanZ },
    };

    return this.lastState;
  }
}
