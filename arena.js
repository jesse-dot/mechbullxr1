import * as THREE from 'three';

const ROUND_MOODS = [
  { key: 0xffd194, accent: 0xff7b29, fog: 0x1e131c }, // Round 1
  { key: 0xff9e64, accent: 0xef4444, fog: 0x22111c }, // Round 2
  { key: 0x38bdf8, accent: 0xa855f7, fog: 0x0d1526 }, // Round 3
  { key: 0xf43f5e, accent: 0xfacc15, fog: 0x220c18 }, // Round 4+
];

const FEVER_MOOD = { key: 0xffd700, accent: 0xfff099, fog: 0x241908 };

const THEME_CONFIGS = {
  dusk: {
    skyTop: 0x28163a,
    skyHorizon: 0xd96b38,
    fogColor: 0x2a1820,
    fogDensity: 0.032,
    keyTint: 0xffc88a,
    accentTint: 0xff7b29,
  },
  cyber: {
    skyTop: 0x070a24,
    skyHorizon: 0x2b1055,
    fogColor: 0x0b0d24,
    fogDensity: 0.026,
    keyTint: 0x00f5ff,
    accentTint: 0xff2bd6,
  },
  storm: {
    skyTop: 0x101827,
    skyHorizon: 0x334155,
    fogColor: 0x162030,
    fogDensity: 0.038,
    keyTint: 0x93c5fd,
    accentTint: 0x60a5fa,
  },
};

export class RodeoArena {
  constructor(scene, { onThunder = null } = {}) {
    this.scene = scene;
    this.onThunder = onThunder;
    this.root = new THREE.Group();
    this.root.name = 'RodeoArena';
    scene.add(this.root);

    this.time = 0;
    this.crowdExcitement = 0;
    this.currentRound = 1;
    this.feverActive = false;
    this.themeId = 'dusk';

    this.stadiumLights = [];
    this.lightFixtureMats = [];
    this.crowdMembers = [];
    this.confettiParticles = [];
    this.dustPuffs = [];
    this.shockwaveRings = [];

    // Storm weather state
    this.lightningTimer = 4.5;
    this.lightningFlash = 0;

    this._buildSkyDome();
    this._buildFloorAndMat();
    this._buildMatRippleOverlay();
    this._buildFenceAndChute();
    this._buildThemeProps();
    this._buildStadiumRigAndLights();
    this._buildCrowdRing();
    this._initConfettiPool();
    this._initDustPool();

    this.setTheme('dusk');
  }

  _buildSkyDome() {
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(THEME_CONFIGS.dusk.skyTop) },
      uHorizonColor: { value: new THREE.Color(THEME_CONFIGS.dusk.skyHorizon) },
      uFlash: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTopColor;
        uniform vec3 uHorizonColor;
        uniform float uFlash;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.65));
          col += vec3(0.68, 0.8, 1.0) * uFlash * 0.55;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    const dome = new THREE.Mesh(new THREE.SphereGeometry(38, 24, 16), skyMat);
    dome.name = 'ArenaSkyDome';
    this.root.add(dome);
  }

  _buildFloorAndMat() {
    const dirtGeo = new THREE.CircleGeometry(22, 48);
    const dirtMat = new THREE.MeshStandardMaterial({
      color: 0x3b2c20,
      roughness: 0.96,
      metalness: 0.02,
    });
    const dirtFloor = new THREE.Mesh(dirtGeo, dirtMat);
    dirtFloor.rotation.x = -Math.PI / 2;
    dirtFloor.position.y = -0.02;
    dirtFloor.receiveShadow = true;
    this.root.add(dirtFloor);

    const matRed = new THREE.MeshStandardMaterial({
      color: 0xc81e2b,
      roughness: 0.55,
      metalness: 0.08,
    });
    const matStripe = new THREE.MeshStandardMaterial({
      color: 0x8f121d,
      roughness: 0.62,
      metalness: 0.05,
    });
    const matCenter = new THREE.MeshStandardMaterial({
      color: 0x26262e,
      roughness: 0.72,
      metalness: 0.12,
    });

    const baseCushion = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.4, 0.24, 36), matRed);
    baseCushion.position.y = 0.06;
    baseCushion.receiveShadow = true;
    this.root.add(baseCushion);

    const bumperTorus = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.36, 14, 42), matRed);
    bumperTorus.rotation.x = Math.PI / 2;
    bumperTorus.position.y = 0.24;
    bumperTorus.castShadow = true;
    bumperTorus.receiveShadow = true;
    this.root.add(bumperTorus);

    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 3.1), matStripe);
      rib.position.set(Math.sin(angle) * 2.55, 0.19, Math.cos(angle) * 2.55);
      rib.rotation.y = angle;
      this.root.add(rib);
    }

    const pitRing = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.25, 0.26, 28), matCenter);
    pitRing.position.y = 0.07;
    pitRing.receiveShadow = true;
    this.root.add(pitRing);

    const yellowSafetyRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.22, 0.045, 8, 32),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0x713f12,
        emissiveIntensity: 0.35,
        roughness: 0.4,
      }),
    );
    yellowSafetyRing.rotation.x = Math.PI / 2;
    yellowSafetyRing.position.y = 0.21;
    this.root.add(yellowSafetyRing);
  }

  // Animated concentric ripple shader overlaid cleanly across the red inflatable mat
  _buildMatRippleOverlay() {
    this.rippleUniforms = {
      uProgress: { value: 1.0 },
      uStrength: { value: 0.0 },
      uColor: { value: new THREE.Color(0xffe082) },
    };

    const rippleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.rippleUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        uniform float uStrength;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          if (uStrength <= 0.01) discard;
          float r = length((vUv - 0.5) * 2.0);
          if (r > 1.0 || r < 0.22) discard;
          float wavePos = mix(0.24, 0.98, uProgress);
          float ring1 = exp(-pow((r - wavePos) * 18.0, 2.0));
          float ring2 = exp(-pow((r - (wavePos - 0.14)) * 22.0, 2.0)) * 0.55;
          float alpha = (ring1 + ring2) * (1.0 - uProgress) * uStrength * 0.85;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    this.matRippleMesh = new THREE.Mesh(new THREE.CircleGeometry(4.15, 40), rippleMat);
    this.matRippleMesh.rotation.x = -Math.PI / 2;
    this.matRippleMesh.position.y = 0.235;
    this.matRippleMesh.visible = false;
    this.root.add(this.matRippleMesh);
  }

  _buildFenceAndChute() {
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x6f472b,
      roughness: 0.88,
      metalness: 0.05,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({
      color: 0x4b2e1b,
      roughness: 0.9,
      metalness: 0.05,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.35,
      metalness: 0.78,
    });

    const fenceRadius = 5.65;
    const postCount = 24;
    const postGeo = new THREE.CylinderGeometry(0.075, 0.09, 1.38, 8);

    for (let i = 0; i < postCount; i += 1) {
      const a0 = (i / postCount) * Math.PI * 2;
      const a1 = ((i + 1) / postCount) * Math.PI * 2;
      const x0 = Math.sin(a0) * fenceRadius;
      const z0 = Math.cos(a0) * fenceRadius;

      const post = new THREE.Mesh(postGeo, darkWoodMat);
      post.position.set(x0, 0.69, z0);
      post.castShadow = true;
      this.root.add(post);

      const x1 = Math.sin(a1) * fenceRadius;
      const z1 = Math.cos(a1) * fenceRadius;
      const mx = (x0 + x1) * 0.5;
      const mz = (z0 + z1) * 0.5;
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      const segAngle = Math.atan2(x1 - x0, z1 - z0);

      for (const railY of [0.48, 0.96]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, segLen), woodMat);
        rail.position.set(mx, railY, mz);
        rail.rotation.y = segAngle;
        this.root.add(rail);
      }
    }

    // Wooden Bucking Chute Gate
    const chuteGroup = new THREE.Group();
    chuteGroup.position.set(-5.35, 0, -1.6);
    chuteGroup.rotation.y = Math.PI * 0.42;

    for (const side of [-1.05, 1.05]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.75, 0.24), darkWoodMat);
      pillar.position.set(side, 1.38, 0);
      pillar.castShadow = true;
      chuteGroup.add(pillar);
    }
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.24, 0.28), woodMat);
    topBeam.position.set(0, 2.72, 0);
    chuteGroup.add(topBeam);

    for (let b = 0; b < 4; b += 1) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.9, 8), steelMat);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.42 + b * 0.38, 0.06);
      chuteGroup.add(bar);
    }

    const signCanvas = document.createElement('canvas');
    signCanvas.width = 512;
    signCanvas.height = 128;
    const ctx = signCanvas.getContext('2d');
    ctx.fillStyle = '#3d1d0c';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 112);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CHUTE #1', 256, 66);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.52),
      new THREE.MeshBasicMaterial({ map: signTex }),
    );
    signMesh.position.set(0, 2.72, 0.16);
    chuteGroup.add(signMesh);

    this.root.add(chuteGroup);
  }

  _buildThemeProps() {
    // 1. County Fair Dusk: Warm overhead festoon string lights draped around fence ring
    this.duskGroup = new THREE.Group();
    const bulbGeo = new THREE.SphereGeometry(0.075, 8, 6);
    const bulbColors = [0xffdf8e, 0xffb347, 0xfff3c4];
    const bulbMats = bulbColors.map(
      (c) => new THREE.MeshBasicMaterial({ color: c }),
    );
    const bulbCount = 36;
    for (let i = 0; i < bulbCount; i += 1) {
      const a = (i / bulbCount) * Math.PI * 2;
      const sag = Math.abs(Math.sin(i * 0.65)) * 0.35;
      const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
      bulb.position.set(Math.sin(a) * 6.3, 4.95 - sag, Math.cos(a) * 6.3);
      this.duskGroup.add(bulb);
    }
    this.root.add(this.duskGroup);

    // 2. Cyber Rodeo Dome: Neon magenta/cyan fence trims + pulsing neon floor grid
    this.cyberGroup = new THREE.Group();
    const cyanRail = new THREE.Mesh(
      new THREE.TorusGeometry(5.65, 0.04, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x00f5ff }),
    );
    cyanRail.rotation.x = Math.PI / 2;
    cyanRail.position.y = 1.24;
    this.cyberGroup.add(cyanRail);

    const magentaRail = new THREE.Mesh(
      new THREE.TorusGeometry(5.65, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xff2bd6 }),
    );
    magentaRail.rotation.x = Math.PI / 2;
    magentaRail.position.y = 0.25;
    this.cyberGroup.add(magentaRail);

    this.cyberGridUniforms = { uTime: { value: 0 } };
    const cyberGridMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.cyberGridUniforms,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xy);
          if (r < 4.5 || r > 18.0) discard;
          vec2 grid = abs(fract(vPos.xy * 0.85 - 0.5) - 0.5) / 0.045;
          float line = 1.0 - min(min(grid.x, grid.y), 1.0);
          float pulse = 0.55 + 0.45 * sin(r * 0.9 - uTime * 3.0);
          vec3 col = mix(vec3(0.0, 0.95, 1.0), vec3(1.0, 0.16, 0.84), 0.5 + 0.5 * sin(uTime * 0.7 + r * 0.2));
          float fade = smoothstep(18.0, 10.0, r);
          gl_FragColor = vec4(col, line * pulse * fade * 0.48);
        }
      `,
    });
    const cyberGrid = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), cyberGridMat);
    cyberGrid.rotation.x = -Math.PI / 2;
    cyberGrid.position.y = 0.02;
    this.cyberGroup.add(cyberGrid);
    this.cyberGroup.visible = false;
    this.root.add(this.cyberGroup);

    // 3. Stormy Stadium: Lightweight falling raindrop LineSegments (~220 streaks)
    this.stormGroup = new THREE.Group();
    const dropCount = 220;
    const positions = new Float32Array(dropCount * 6);
    this.rainSpeeds = new Float32Array(dropCount);
    for (let i = 0; i < dropCount; i += 1) {
      const rx = (Math.random() - 0.5) * 18;
      const ry = Math.random() * 10 + 0.5;
      const rz = (Math.random() - 0.5) * 18;
      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx - 0.06;
      positions[i * 6 + 4] = ry - 0.42;
      positions[i * 6 + 5] = rz;
      this.rainSpeeds[i] = 8.5 + Math.random() * 4.5;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.42,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.stormGroup.add(this.rainLines);
    this.stormGroup.visible = false;
    this.root.add(this.stormGroup);
  }

  _buildStadiumRigAndLights() {
    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.8,
    });

    const truss = new THREE.Mesh(new THREE.TorusGeometry(6.8, 0.16, 8, 32), trussMat);
    truss.rotation.x = Math.PI / 2;
    truss.position.y = 7.4;
    this.root.add(truss);

    const towerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const angle of towerAngles) {
      const tx = Math.sin(angle) * 7.2;
      const tz = Math.cos(angle) * 7.2;
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 8.2, 8), trussMat);
      tower.position.set(tx, 4.1, tz);
      this.root.add(tower);
    }

    const lightPositions = [
      [-4.6, 7.1, -4.6],
      [4.6, 7.1, -4.6],
      [-4.6, 7.1, 4.6],
      [4.6, 7.1, 4.6],
    ];

    lightPositions.forEach(([lx, ly, lz], idx) => {
      const lampMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: idx % 2 === 0 ? 0xffd194 : 0xff7b29,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      });
      this.lightFixtureMats.push(lampMat);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.45), trussMat);
      housing.position.set(lx, ly + 0.12, lz);
      housing.lookAt(0, 1, 0);
      this.root.add(housing);

      const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.26), lampMat);
      bulb.position.set(lx, ly, lz);
      bulb.lookAt(0, 1, 0);
      this.root.add(bulb);

      const light = new THREE.PointLight(
        idx % 2 === 0 ? 0xffd194 : 0xff7b29,
        24,
        22,
        1.4,
      );
      light.position.set(lx, ly - 0.35, lz);
      this.root.add(light);
      this.stadiumLights.push(light);
    });
  }

  _buildCrowdRing() {
    const bleacherMat = new THREE.MeshStandardMaterial({
      color: 0x262936,
      roughness: 0.85,
      metalness: 0.2,
    });

    for (let tier = 0; tier < 3; tier += 1) {
      const innerR = 6.9 + tier * 1.15;
      const outerR = innerR + 1.05;
      const height = 0.55 + tier * 0.62;
      const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(outerR, outerR, height, 36, 1, true),
        bleacherMat,
      );
      ring.position.y = height * 0.5;
      this.root.add(ring);

      const bench = new THREE.Mesh(
        new THREE.RingGeometry(innerR, outerR, 36),
        bleacherMat,
      );
      bench.rotation.x = -Math.PI / 2;
      bench.position.y = height;
      this.root.add(bench);
    }

    const shirtPalette = [
      0xe11d48, 0x2563eb, 0x16a34a, 0xd97706, 0x9333ea, 0x0891b2, 0xf97316, 0xec4899,
    ];
    const skinPalette = [0xf5cfa8, 0xdba97c, 0xa8754e, 0x6f4931];
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x92623a, roughness: 0.85 });

    const torsoGeo = new THREE.BoxGeometry(0.42, 0.52, 0.26);
    const headGeo = new THREE.SphereGeometry(0.16, 8, 8);
    const armGeo = new THREE.BoxGeometry(0.11, 0.36, 0.11);
    const brimGeo = new THREE.CylinderGeometry(0.26, 0.26, 0.03, 10);
    const crownGeo = new THREE.CylinderGeometry(0.12, 0.15, 0.13, 10);

    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let tier = 0; tier < 3; tier += 1) {
      const count = 16 + tier * 6;
      const radius = 7.45 + tier * 1.15;
      const baseY = 0.72 + tier * 0.62;

      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + tier * 0.18;
        if (Math.abs(Math.sin(angle)) < 0.22 && Math.cos(angle) < -0.8) continue;

        const person = new THREE.Group();
        const px = Math.sin(angle) * radius;
        const pz = Math.cos(angle) * radius;
        person.position.set(px, baseY, pz);
        person.lookAt(0, baseY, 0);

        const shirtMat = new THREE.MeshStandardMaterial({
          color: shirtPalette[Math.floor(rand() * shirtPalette.length)],
          roughness: 0.78,
        });
        const skinMat = new THREE.MeshStandardMaterial({
          color: skinPalette[Math.floor(rand() * skinPalette.length)],
          roughness: 0.82,
        });

        const torso = new THREE.Mesh(torsoGeo, shirtMat);
        torso.position.y = 0.26;
        person.add(torso);

        const head = new THREE.Mesh(headGeo, skinMat);
        head.position.y = 0.68;
        person.add(head);

        if (rand() > 0.32) {
          const brim = new THREE.Mesh(brimGeo, hatMat);
          brim.position.y = 0.8;
          person.add(brim);
          const crown = new THREE.Mesh(crownGeo, hatMat);
          crown.position.y = 0.88;
          person.add(crown);
        }

        const leftArm = new THREE.Mesh(armGeo, shirtMat);
        leftArm.position.set(-0.28, 0.36, 0);
        person.add(leftArm);

        const rightArm = new THREE.Mesh(armGeo, shirtMat);
        rightArm.position.set(0.28, 0.36, 0);
        person.add(rightArm);

        this.root.add(person);
        this.crowdMembers.push({
          group: person,
          leftArm,
          rightArm,
          baseY,
          phase: rand() * Math.PI * 2,
        });
      }
    }
  }

  _initConfettiPool() {
    const colors = [0xffd700, 0x00f5ff, 0xff2bd6, 0x22c55e, 0xf97316, 0xffffff];
    const geo = new THREE.PlaneGeometry(0.11, 0.065);

    for (let i = 0; i < 140; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.confettiParticles.push({
        mesh,
        vel: new THREE.Vector3(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
      });
    }
  }

  _initDustPool() {
    const geo = new THREE.SphereGeometry(0.16, 8, 8);
    for (let i = 0; i < 36; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe6d5c1,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.root.add(mesh);
      this.dustPuffs.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.7,
      });
    }
  }

  setTheme(themeId) {
    const id = THEME_CONFIGS[themeId] ? themeId : 'dusk';
    this.themeId = id;
    const cfg = THEME_CONFIGS[id];

    this.duskGroup.visible = id === 'dusk';
    this.cyberGroup.visible = id === 'cyber';
    this.stormGroup.visible = id === 'storm';

    this.skyUniforms.uTopColor.value.setHex(cfg.skyTop);
    this.skyUniforms.uHorizonColor.value.setHex(cfg.skyHorizon);
    this.skyUniforms.uFlash.value = 0;

    if (this.scene.fog) {
      this.scene.fog.color.setHex(cfg.fogColor);
      this.scene.fog.density = cfg.fogDensity;
    }
  }

  setRoundMood(round, feverActive = false) {
    this.currentRound = Math.max(1, round);
    this.feverActive = Boolean(feverActive);
  }

  exciteCrowd(amount = 0.85) {
    this.crowdExcitement = Math.min(1.5, Math.max(this.crowdExcitement, amount));
  }

  triggerMatRipple(strength = 0.75, colorHex = 0xffe082) {
    this.rippleUniforms.uProgress.value = 0.0;
    this.rippleUniforms.uStrength.value = Math.min(1.2, strength);
    this.rippleUniforms.uColor.value.setHex(colorHex);
    this.matRippleMesh.visible = true;
  }

  triggerConfettiBurst(origin = new THREE.Vector3(0, 4.6, 0), count = 90) {
    let spawned = 0;
    for (const p of this.confettiParticles) {
      if (p.life <= 0 && spawned < count) {
        p.life = 2.4 + Math.random() * 1.4;
        p.maxLife = p.life;
        p.mesh.visible = true;
        p.mesh.position.set(
          origin.x + (Math.random() - 0.5) * 3.8,
          origin.y + (Math.random() - 0.5) * 0.9,
          origin.z + (Math.random() - 0.5) * 3.8,
        );
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.4 + Math.random() * 3.2;
        p.vel.set(Math.cos(angle) * speed, 1.4 + Math.random() * 2.8, Math.sin(angle) * speed);
        p.rotVel.set(
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
          (Math.random() - 0.5) * 12,
        );
        spawned += 1;
      }
    }
    this.exciteCrowd(1.2);
  }

  triggerDustPuff(origin = new THREE.Vector3(0, 0.3, 0), count = 10) {
    let spawned = 0;
    for (const puff of this.dustPuffs) {
      if (puff.life <= 0 && spawned < count) {
        puff.life = 0.55 + Math.random() * 0.35;
        puff.maxLife = puff.life;
        puff.mesh.visible = true;
        const a = Math.random() * Math.PI * 2;
        const r = 0.45 + Math.random() * 0.45;
        puff.mesh.position.set(origin.x + Math.cos(a) * r, origin.y, origin.z + Math.sin(a) * r);
        puff.mesh.scale.setScalar(0.6 + Math.random() * 0.4);
        puff.vel.set(
          Math.cos(a) * (1.2 + Math.random()),
          0.55 + Math.random() * 0.6,
          Math.sin(a) * (1.2 + Math.random()),
        );
        spawned += 1;
      }
    }
    this.triggerMatRipple(0.7, 0xffd194);
  }

  triggerShockwave(origin = new THREE.Vector3(0, 0.28, 0)) {
    const geo = new THREE.RingGeometry(0.45, 0.72, 40);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff4d4d,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(geo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(origin);
    this.root.add(ring);
    this.shockwaveRings.push({ mesh: ring, life: 0.85, maxLife: 0.85 });
    this.triggerDustPuff(origin, 16);
    this.triggerMatRipple(1.15, 0xff4d4d);
  }

  update(dt) {
    const safeDt = Math.min(dt, 0.05);
    this.time += safeDt;

    // 1. Update mat ripple shader
    if (this.matRippleMesh.visible) {
      this.rippleUniforms.uProgress.value += safeDt * 1.45;
      if (this.rippleUniforms.uProgress.value >= 1.0) {
        this.rippleUniforms.uStrength.value = 0;
        this.matRippleMesh.visible = false;
      }
    }

    // 2. Theme-specific weather & ambient updates
    if (this.themeId === 'cyber') {
      this.cyberGridUniforms.uTime.value = this.time;
    } else if (this.themeId === 'storm') {
      const attr = this.rainLines.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < this.rainSpeeds.length; i += 1) {
        const drop = this.rainSpeeds[i] * safeDt;
        const idx = i * 6;
        arr[idx + 1] -= drop;
        arr[idx + 4] -= drop;
        if (arr[idx + 1] < 0.2) {
          const resetY = 9.5 + Math.random() * 2.5;
          arr[idx + 1] = resetY;
          arr[idx + 4] = resetY - 0.42;
        }
      }
      attr.needsUpdate = true;

      // Subtle distant lightning flash + thunder swell
      this.lightningTimer -= safeDt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 7.5 + Math.random() * 8.5;
        this.onThunder?.();
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - safeDt * 3.8);
      }
      this.skyUniforms.uFlash.value = this.lightningFlash;
    }

    // 3. Dynamic arena lighting mood blended with venue theme
    const themeCfg = THEME_CONFIGS[this.themeId] ?? THEME_CONFIGS.dusk;
    const roundMood = ROUND_MOODS[Math.min(this.currentRound - 1, ROUND_MOODS.length - 1)];

    const keyColor = this.feverActive
      ? new THREE.Color(FEVER_MOOD.key)
      : new THREE.Color(roundMood.key).lerp(new THREE.Color(themeCfg.keyTint), 0.55);
    const accentColor = this.feverActive
      ? new THREE.Color(FEVER_MOOD.accent)
      : new THREE.Color(roundMood.accent).lerp(new THREE.Color(themeCfg.accentTint), 0.55);

    const feverPulse = this.feverActive ? 1.0 + 0.35 * Math.sin(this.time * 12) : 1.0;
    const lightningBoost = this.themeId === 'storm' ? this.lightningFlash * 28 : 0;

    this.stadiumLights.forEach((light, idx) => {
      const target = idx % 2 === 0 ? keyColor : accentColor;
      light.color.lerp(target, Math.min(1, safeDt * 4));
      light.intensity = THREE.MathUtils.lerp(
        light.intensity,
        (this.feverActive ? 38 : 24) * feverPulse + lightningBoost,
        Math.min(1, safeDt * 6),
      );
      this.lightFixtureMats[idx].emissive.copy(light.color);
      this.lightFixtureMats[idx].emissiveIntensity = this.feverActive ? 3.2 : 2.0;
    });

    if (this.scene.fog) {
      const fogTarget = this.feverActive
        ? new THREE.Color(FEVER_MOOD.fog)
        : new THREE.Color(themeCfg.fogColor);
      this.scene.fog.color.lerp(fogTarget, Math.min(1, safeDt * 2.5));
    }

    // 4. Animate crowd bobbing & excitement
    this.crowdExcitement = Math.max(
      this.feverActive ? 1.1 : 0,
      this.crowdExcitement - safeDt * 0.55,
    );
    const beatFreq = (124 / 60) * Math.PI * 2;
    for (const member of this.crowdMembers) {
      const bob = Math.abs(Math.sin(this.time * beatFreq * 0.5 + member.phase));
      const jumpAmp = 0.045 + this.crowdExcitement * 0.22;
      member.group.position.y = member.baseY + bob * jumpAmp;

      const waveAngle =
        this.crowdExcitement > 0.18
          ? Math.PI * 0.72 + Math.sin(this.time * 14 + member.phase) * 0.45 * Math.min(1, this.crowdExcitement)
          : 0.15 + bob * 0.25;
      member.leftArm.rotation.z = -waveAngle;
      member.rightArm.rotation.z = waveAngle;
    }

    // 5. Confetti physics
    for (const p of this.confettiParticles) {
      if (p.life <= 0) continue;
      p.life -= safeDt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 3.6 * safeDt;
      p.vel.x *= 1 - safeDt * 0.9;
      p.vel.z *= 1 - safeDt * 0.9;
      p.mesh.position.addScaledVector(p.vel, safeDt);
      p.mesh.rotation.x += p.rotVel.x * safeDt;
      p.mesh.rotation.y += p.rotVel.y * safeDt;
      p.mesh.rotation.z += p.rotVel.z * safeDt;
      if (p.mesh.position.y < 0.22) {
        p.mesh.position.y = 0.22;
        p.vel.set(0, 0, 0);
      }
    }

    // 6. Dust puffs
    for (const puff of this.dustPuffs) {
      if (puff.life <= 0) continue;
      puff.life -= safeDt;
      if (puff.life <= 0) {
        puff.mesh.visible = false;
        continue;
      }
      const ratio = puff.life / puff.maxLife;
      puff.mesh.position.addScaledVector(puff.vel, safeDt);
      puff.vel.multiplyScalar(1 - safeDt * 2.4);
      puff.mesh.scale.addScalar(safeDt * 2.1);
      puff.mesh.material.opacity = ratio * 0.48;
    }

    // 7. Ejection shockwave rings
    for (let i = this.shockwaveRings.length - 1; i >= 0; i -= 1) {
      const entry = this.shockwaveRings[i];
      entry.life -= safeDt;
      if (entry.life <= 0) {
        this.root.remove(entry.mesh);
        entry.mesh.geometry.dispose();
        entry.mesh.material.dispose();
        this.shockwaveRings.splice(i, 1);
        continue;
      }
      const progress = 1 - entry.life / entry.maxLife;
      const scale = 1 + progress * 7.5;
      entry.mesh.scale.setScalar(scale);
      entry.mesh.material.opacity = (1 - progress) * 0.85;
    }
  }
}
