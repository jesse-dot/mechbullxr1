import * as THREE from 'three';

const SPIN_THRESHOLD_RAD_S = 1.3;
const MAX_OPACITY = 0.65;

export class ComfortVignette {
  constructor(camera) {
    this.uniforms = {
      uOpacity: { value: 0.0 },
      uInnerRadius: { value: 0.56 },
      uOuterRadius: { value: 0.92 },
      uWarningPulse: { value: 0.0 },
      uWarningColor: { value: new THREE.Color(0xff4d1a) },
    };

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform float uInnerRadius;
        uniform float uOuterRadius;
        uniform float uWarningPulse;
        uniform vec3 uWarningColor;
        varying vec2 vUv;
        void main() {
          vec2 centered = (vUv - 0.5) * 2.0;
          float dist = length(centered);
          float vignette = smoothstep(uInnerRadius, uOuterRadius, dist);
          float warnBand = smoothstep(0.48, 0.96, dist);
          float darkAlpha = vignette * uOpacity;
          float warnAlpha = warnBand * uWarningPulse * 0.62;
          float outAlpha = clamp(max(darkAlpha, warnAlpha), 0.0, 0.72);
          vec3 color = mix(vec3(0.0), uWarningColor, clamp(warnAlpha / max(outAlpha, 0.001), 0.0, 1.0));
          gl_FragColor = vec4(color, outAlpha);
        }
      `,
    });

    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), material);
    this.mesh.name = 'ComfortVignetteQuad';
    this.mesh.position.set(0, 0, -0.22);
    this.mesh.renderOrder = 999;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;

    camera.add(this.mesh);
    this.currentOpacity = 0;
    this.currentWarning = 0;
    this.pulsePhase = 0;
  }

  update(dt, spinSpeedRadPerSec = 0, { warningActive = false } = {}) {
    const absSpin = Math.abs(spinSpeedRadPerSec);
    let targetOpacity = 0;
    if (absSpin > SPIN_THRESHOLD_RAD_S) {
      const normalized = (absSpin - SPIN_THRESHOLD_RAD_S) / 2.2;
      targetOpacity = Math.min(MAX_OPACITY, normalized * MAX_OPACITY);
    }

    const lerpRate = targetOpacity > this.currentOpacity ? 6.5 : 4.2;
    this.currentOpacity = THREE.MathUtils.lerp(
      this.currentOpacity,
      targetOpacity,
      Math.min(1, dt * lerpRate),
    );

    if (warningActive) {
      this.pulsePhase += dt * 22;
      const targetWarn = 0.55 + 0.45 * Math.sin(this.pulsePhase);
      this.currentWarning = THREE.MathUtils.lerp(this.currentWarning, targetWarn, Math.min(1, dt * 16));
      // Alternate warm amber <-> red urgency tint
      const rMix = 0.5 + 0.5 * Math.sin(this.pulsePhase * 0.7);
      this.uniforms.uWarningColor.value.setRGB(1.0, 0.16 + 0.42 * rMix, 0.06);
    } else {
      this.pulsePhase = 0;
      this.currentWarning = THREE.MathUtils.lerp(this.currentWarning, 0, Math.min(1, dt * 10));
    }

    if (this.currentOpacity < 0.005 && this.currentWarning < 0.005) {
      this.currentOpacity = 0;
      this.currentWarning = 0;
      this.mesh.visible = false;
    } else {
      this.mesh.visible = true;
      this.uniforms.uOpacity.value = this.currentOpacity;
      this.uniforms.uWarningPulse.value = this.currentWarning;
    }
  }
}
