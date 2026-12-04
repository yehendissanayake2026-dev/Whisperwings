import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

export interface ParticlePool {
  mesh: THREE.InstancedMesh;
  emitBurst: (
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed?: number,
    scale?: number
  ) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

export function createParticlePool(maxCount = 220): ParticlePool {
  const geo = new THREE.DodecahedronGeometry(0.14, 0);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geo, mat, maxCount);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;

  const pool: Particle[] = [];
  const dummy = new THREE.Object3D();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  for (let i = 0; i < maxCount; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1,
      scale: 1,
      color: new THREE.Color(0xffffff),
    });
    mesh.setMatrixAt(i, zeroMat);
    mesh.setColorAt(i, pool[i].color);
  }
  mesh.instanceMatrix.needsUpdate = true;

  let cursor = 0;

  function emitBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 5.5,
    scale = 1.0
  ): void {
    for (let i = 0; i < count; i++) {
      const p = pool[cursor];
      cursor = (cursor + 1) % maxCount;
      const theta = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 0.9;
      const spd = speed * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(theta) * spd;
      p.vy = up * spd;
      p.vz = Math.sin(theta) * spd;
      p.life = 0;
      p.maxLife = 0.35 + Math.random() * 0.35;
      p.scale = scale * (0.7 + Math.random() * 0.6);
      p.color.setHex(colorHex);
      mesh.setColorAt(cursor === 0 ? maxCount - 1 : cursor - 1, p.color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function update(dt: number): void {
    let anyChange = false;
    for (let i = 0; i < maxCount; i++) {
      const p = pool[i];
      if (!p.active) continue;
      anyChange = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        mesh.setMatrixAt(i, zeroMat);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (1 - p.life / p.maxLife);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.life * 6, p.life * 4, 0);
      dummy.scale.setScalar(Math.max(0.001, s));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    if (anyChange) {
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    mesh,
    emitBurst,
    update,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
