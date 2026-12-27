import * as THREE from 'three';

export const TOKEN_DEFS = {
  chalk: {
    id: 'chalk',
    name: 'Chalk Bag',
    color: 0x00f0ff,
    emissive: 0x06b6d4,
    popupText: 'CHALK +35% GRIP!',
    popupColor: '#22d3ee',
  },
  horseshoe: {
    id: 'horseshoe',
    name: 'Golden Horseshoe',
    color: 0xffd700,
    emissive: 0xf59e0b,
    popupText: 'GOLDEN +250!',
    popupColor: '#facc15',
  },
  double_time: {
    id: 'double_time',
    name: 'Double Time',
    color: 0xc04dff,
    emissive: 0x9333ea,
    popupText: 'DOUBLE TIME 1.5X!',
    popupColor: '#d946ef',
  },
};

const HIT_RADIUS = 0.48;

export class TokenEventManager {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'TokenEventGroup';
    scene.add(this.group);

    this.tokens = [];
    this.bursts = [];
    this.spawnTimer = 2.8;
    this.rng = Math.random;
    this._tempPos = new THREE.Vector3();
  }

  reset(rng = Math.random) {
    this.rng = rng;
    this.spawnTimer = 2.4;
    for (const token of this.tokens) {
      this._disposeTokenMesh(token.mesh);
      this.group.remove(token.mesh);
    }
    this.tokens.length = 0;

    for (const burst of this.bursts) {
      this.group.remove(burst.mesh);
      burst.mesh.geometry.dispose();
      burst.mesh.material.dispose();
    }
    this.bursts.length = 0;
  }

  _disposeTokenMesh(group) {
    group.traverse((child) => {
      if (child.isMesh) {
        child.geometry.dispose();
        child.material.dispose();
      }
    });
  }

  _createTokenVisual(def) {
    const holder = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: def.emissive,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.55,
    });

    if (def.id === 'chalk') {
      const bag = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 1), coreMat);
      holder.add(bag);
    } else if (def.id === 'horseshoe') {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 10, 20, Math.PI * 1.35), coreMat);
      arc.rotation.z = Math.PI * 0.82;
      holder.add(arc);
    } else {
      // Double Time spinning hourglass / crystal
      const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 8), coreMat);
      topCone.position.y = 0.07;
      topCone.rotation.x = Math.PI;
      const botCone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.14, 8), coreMat);
      botCone.position.y = -0.07;
      holder.add(topCone, botCone);
    }

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.21, 0.015, 8, 24),
      new THREE.MeshBasicMaterial({
        color: def.color,
        transparent: true,
        opacity: 0.72,
      }),
    );
    holder.add(halo);
    holder.userData.halo = halo;
    return holder;
  }

  _spawnToken(bullYaw, lowGripBias = false) {
    let type = 'horseshoe';
    const roll = this.rng();
    if (lowGripBias && roll < 0.52) {
      type = 'chalk';
    } else if (roll < 0.34) {
      type = 'chalk';
    } else if (roll < 0.72) {
      type = 'horseshoe';
    } else {
      type = 'double_time';
    }

    const def = TOKEN_DEFS[type];
    const mesh = this._createTokenVisual(def);

    // Spawn on reachable arc ahead/beside the rider so free hand can smack it
    const sideOffset = (this.rng() > 0.35 ? 1 : -1) * (0.35 + this.rng() * 0.55);
    const orbitAngle = bullYaw + Math.PI + sideOffset;
    const radius = 0.82 + this.rng() * 0.24;
    const baseY = 1.85 + this.rng() * 0.42;

    mesh.position.set(Math.sin(orbitAngle) * radius, baseY, Math.cos(orbitAngle) * radius);
    this.group.add(mesh);

    this.tokens.push({
      type,
      def,
      mesh,
      orbitAngle,
      orbitSpeed: (this.rng() > 0.5 ? 1 : -1) * (0.45 + this.rng() * 0.35),
      radius,
      baseY,
      age: 0,
      maxAge: 8.5,
    });
  }

  _spawnHitBurst(position, colorHex) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.025, 8, 20),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.95,
      }),
    );
    ring.position.copy(position);
    this.group.add(ring);
    this.bursts.push({ mesh: ring, life: 0.42, maxLife: 0.42 });
  }

  update(dt, { active, bullYaw, gripPercent, freeHandPositions }) {
    const collected = [];
    const safeDt = Math.min(dt, 0.05);

    // Update collection bursts even after ride ends
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const b = this.bursts[i];
      b.life -= safeDt;
      if (b.life <= 0) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mesh.material.dispose();
        this.bursts.splice(i, 1);
        continue;
      }
      const p = 1 - b.life / b.maxLife;
      b.mesh.scale.setScalar(1 + p * 3.2);
      b.mesh.material.opacity = 1 - p;
    }

    if (!active) return collected;

    this.spawnTimer -= safeDt;
    if (this.spawnTimer <= 0 && this.tokens.length < 3) {
      this._spawnToken(bullYaw, gripPercent < 55);
      this.spawnTimer = 2.9 + this.rng() * 1.6;
    }

    for (let i = this.tokens.length - 1; i >= 0; i -= 1) {
      const token = this.tokens[i];
      token.age += safeDt;
      if (token.age >= token.maxAge) {
        this._disposeTokenMesh(token.mesh);
        this.group.remove(token.mesh);
        this.tokens.splice(i, 1);
        continue;
      }

      token.orbitAngle += token.orbitSpeed * safeDt;
      const bob = Math.sin(token.age * 4.5) * 0.09;
      token.mesh.position.set(
        Math.sin(token.orbitAngle) * token.radius,
        token.baseY + bob,
        Math.cos(token.orbitAngle) * token.radius,
      );
      token.mesh.rotation.y += safeDt * 2.6;
      if (token.mesh.userData.halo) {
        token.mesh.userData.halo.rotation.x += safeDt * 3.4;
      }

      // Scale-in and fade-out pulse
      const intro = Math.min(1, token.age / 0.25);
      const outro = token.maxAge - token.age < 0.7 ? (token.maxAge - token.age) / 0.7 : 1;
      token.mesh.scale.setScalar(Math.max(0.01, intro * outro));

      // Check smack collision against all active free hand world positions
      let hit = false;
      if (Array.isArray(freeHandPositions) && freeHandPositions.length > 0) {
        token.mesh.getWorldPosition(this._tempPos);
        for (const handPos of freeHandPositions) {
          if (handPos.distanceTo(this._tempPos) <= HIT_RADIUS) {
            hit = true;
            break;
          }
        }
      }

      if (hit) {
        this._spawnHitBurst(token.mesh.position, token.def.color);
        collected.push({
          type: token.type,
          def: token.def,
          position: token.mesh.position.clone(),
        });
        this._disposeTokenMesh(token.mesh);
        this.group.remove(token.mesh);
        this.tokens.splice(i, 1);
      }
    }

    return collected;
  }
}
