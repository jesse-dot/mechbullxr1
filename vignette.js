import * as THREE from 'three';

const SPIN_THRESHOLD_RAD_S = 1.3;
const MAX_OPACITY = 0.65;

export class ComfortVignette {
  constructor(camera) {
    this.uniforms = {
      uOpacity: { value: 0.0 },
      uInnerRadius: { value: 0.56 },
      uOuterRadius: { value: 0.92 },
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
        varying vec2 vUv;
        void main() {
          vec2 centered = (vUv - 0.5) * 2.0;
          float dist = length(centered);
          float vignette = smoothstep(uInnerRadius, uOuterRadius, dist);
          gl_FragColor = vec4(0.0, 0.0, 0.0, vignette * uOpacity);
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
  }

  update(dt, spinSpeedRadPerSec = 0) {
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

    if (this.currentOpacity < 0.005) {
      this.currentOpacity = 0;
      this.mesh.visible = false;
    } else {
      this.mesh.visible = true;
      this.uniforms.uOpacity.value = this.currentOpacity;
    }
  }
}
