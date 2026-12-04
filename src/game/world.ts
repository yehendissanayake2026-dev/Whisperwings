import * as THREE from 'three';
import { MaterialLibrary } from './materials';
import { WorldInteractable } from './types';

export interface CircleCollider {
  id: string;
  x: number;
  z: number;
  radius: number;
  active: boolean;
}

export interface BoxCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  active: boolean;
}

export interface DestructibleProp {
  id: string;
  kind: 'pot' | 'grass';
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  radius: number;
  destroyed: boolean;
  respawnTimer: number;
}

export interface PickupItem {
  id: string;
  kind: 'rupee_green' | 'rupee_blue' | 'rupee_gold' | 'heart' | 'heart_container' | 'shard';
  value: number;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  vy: number;
  vx: number;
  vz: number;
  age: number;
  collected: boolean;
}

export interface CrystalSwitch {
  id: string;
  group: THREE.Group;
  crystal: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  radius: number;
  activated: boolean;
  onHit: () => void;
}

export interface WorldSystem {
  group: THREE.Group;
  colliders: CircleCollider[];
  boxColliders: BoxCollider[];
  destructibles: DestructibleProp[];
  crystalSwitches: CrystalSwitch[];
  interactables: WorldInteractable[];
  pickups: PickupItem[];
  gateMesh: THREE.Group;
  gateCollider: BoxCollider;
  relicChestMesh: THREE.Group;
  shardBeacons: THREE.Mesh[];
  getGroundY: (x: number, z: number) => number;
  getRegionName: (x: number, z: number) => string;
  resolveMovement: (x: number, z: number, radius: number) => { x: number; z: number };
  spawnPickup: (
    kind: PickupItem['kind'],
    x: number,
    y: number,
    z: number,
    burst?: boolean
  ) => void;
  openSanctumGate: () => void;
  revealRelicChest: () => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function baseTerrainHeight(x: number, z: number): number {
  // River channel around z = -10
  const riverCenter = -10 + Math.sin(x * 0.08) * 2.2;
  const distRiver = Math.abs(z - riverCenter);
  let riverDip = 0;
  if (distRiver < 5.5) {
    const t = 1 - distRiver / 5.5;
    riverDip = -1.45 * (t * t * (3 - 2 * t));
  }

  // Rolling meadow hills outside central path
  const distOrigin = Math.hypot(x, z - 8);
  const gentle =
    Math.sin(x * 0.09) * Math.cos(z * 0.09) * 0.45 +
    Math.sin(x * 0.045 + 1.2) * 0.35;
  const flatCenter = THREE.MathUtils.smoothstep(distOrigin, 4, 16);

  // Northern Sanctum plateau rise
  let plateau = 0;
  if (z < -17) {
    plateau = THREE.MathUtils.smoothstep(-z, 17, 23) * 1.6;
  }

  // Outer perimeter mountain/cliff rise beyond radius 52
  const radial = Math.hypot(x, z);
  let rim = 0;
  if (radial > 52) {
    rim = Math.pow((radial - 52) * 0.22, 1.5);
  }

  return gentle * flatCenter + riverDip + plateau + rim;
}

export function createWorld(
  mats: MaterialLibrary,
  callbacks: {
    onCollectShard: (index: number) => void;
    onOpenChest: (reward: 'rupees' | 'heart_container' | 'key' | 'relic') => void;
    onReadTablet: (speaker: string, text: string) => void;
    onSwitchHit: () => void;
    onShowBanner: (text: string) => void;
  }
): WorldSystem {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  const colliders: CircleCollider[] = [];
  const boxColliders: BoxCollider[] = [];
  const destructibles: DestructibleProp[] = [];
  const crystalSwitches: CrystalSwitch[] = [];
  const interactables: WorldInteractable[] = [];
  const pickups: PickupItem[] = [];
  const shardBeacons: THREE.Mesh[] = [];

  // 1. Terrain mesh (220x220 so horizon never shows an edge)
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(240, 240, 128, 128));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const cGrass = new THREE.Color('#84b86a');
  const cLush = new THREE.Color('#69a255');
  const cSand = new THREE.Color('#c9be8a');
  const cStone = new THREE.Color('#8e938a');
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = baseTerrainHeight(x, z);
    posAttr.setY(i, y);

    const radial = Math.hypot(x, z);
    if (y < -0.25) {
      cTmp.copy(cSand);
    } else if (radial > 51 || (z < -20 && Math.abs(x) < 18)) {
      cTmp.copy(cStone);
    } else {
      const blend = (Math.sin(x * 0.14) * Math.cos(z * 0.14) + 1) * 0.5;
      cTmp.copy(cGrass).lerp(cLush, blend);
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMesh = new THREE.Mesh(terrainGeo, mats.terrain);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 2. River Water Ribbon
  const waterGeo = trackGeo(new THREE.PlaneGeometry(140, 14, 64, 12));
  const waterMesh = new THREE.Mesh(waterGeo, mats.water);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.set(0, -0.35, -10);
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // 3. Arched Stone Bridge across the river at x=0, z=-10
  const bridgeGroup = new THREE.Group();
  const bridgeDeckGeo = trackGeo(new THREE.BoxGeometry(6.4, 0.5, 13.5));
  const bridgeDeck = new THREE.Mesh(bridgeDeckGeo, mats.stone);
  bridgeDeck.position.set(0, 0.25, -10);
  bridgeDeck.castShadow = true;
  bridgeDeck.receiveShadow = true;
  bridgeGroup.add(bridgeDeck);

  // Bridge parapets & pillars (4 pillars + 2 low side rails)
  const parapetGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.85, 13.5));
  for (const sx of [-3.0, 3.0]) {
    const rail = new THREE.Mesh(parapetGeo, mats.stoneDark);
    rail.position.set(sx, 0.82, -10);
    rail.castShadow = true;
    rail.receiveShadow = true;
    bridgeGroup.add(rail);
  }
  boxColliders.push(
    { id: 'bridge_rail_l', minX: -3.45, maxX: -2.65, minZ: -16.7, maxZ: -3.3, active: true },
    { id: 'bridge_rail_r', minX: 2.65, maxX: 3.45, minZ: -16.7, maxZ: -3.3, active: true }
  );

  // Bridge arch supports
  const archPostGeo = trackGeo(new THREE.BoxGeometry(1.1, 2.2, 1.1));
  for (const sx of [-3.0, 3.0]) {
    for (const sz of [-16.2, -10, -3.8]) {
      const post = new THREE.Mesh(archPostGeo, mats.stone);
      post.position.set(sx, 0.5, sz);
      post.castShadow = true;
      bridgeGroup.add(post);
    }
  }
  group.add(bridgeGroup);

  // Shallow stepping stones at x = 19, z = -10 for alternate crossing
  const stepGeo = trackGeo(new THREE.CylinderGeometry(1.15, 1.35, 0.65, 8));
  for (let i = 0; i < 4; i++) {
    const sz = -14 + i * 2.7;
    const sx = 19 + (i % 2 === 0 ? -0.6 : 0.6);
    const step = new THREE.Mesh(stepGeo, mats.stone);
    step.position.set(sx, -0.35, sz);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // 4. Suncrest Sanctum Courtyard & Boss Arena (z = -20 to -48)
  const sanctumFloorGeo = trackGeo(new THREE.BoxGeometry(34, 0.6, 28));
  const sanctumFloor = new THREE.Mesh(sanctumFloorGeo, mats.stone);
  sanctumFloor.position.set(0, 1.35, -35);
  sanctumFloor.receiveShadow = true;
  group.add(sanctumFloor);

  // Wide entry stair apron (z = -17 to -21)
  for (let s = 0; s < 4; s++) {
    const step = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(8.5, 0.42, 1.15)),
      mats.stone
    );
    step.position.set(0, 0.25 + s * 0.36, -17.5 - s * 1.05);
    step.receiveShadow = true;
    step.castShadow = true;
    group.add(step);
  }

  // Sanctum perimeter walls (leaving gate opening at x = -3.4..3.4, z = -23.5)
  const makeWall = (id: string, x: number, y: number, z: number, w: number, h: number, d: number) => {
    const wall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mats.stoneDark);
    wall.position.set(x, y, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);
    boxColliders.push({
      id,
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      active: true,
    });
  };
  // Front wall left/right of gate
  makeWall('sanctum_front_l', -10.2, 3.6, -23.5, 13.6, 4.2, 1.6);
  makeWall('sanctum_front_r', 10.2, 3.6, -23.5, 13.6, 4.2, 1.6);
  // Side & back walls
  makeWall('sanctum_wall_l', -17.0, 3.6, -36.5, 1.6, 4.2, 26);
  makeWall('sanctum_wall_r', 17.0, 3.6, -36.5, 1.6, 4.2, 26);
  makeWall('sanctum_wall_back', 0, 3.6, -49.2, 35.6, 4.5, 1.6);

  // Sanctum Gate Arch + Sliding Doors
  const archBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.8, 1.3, 2.0)), mats.stone);
  archBeam.position.set(0, 5.8, -23.5);
  archBeam.castShadow = true;
  group.add(archBeam);

  const gateMesh = new THREE.Group();
  gateMesh.position.set(0, 1.65, -23.5);
  const doorGeo = trackGeo(new THREE.BoxGeometry(3.35, 3.9, 0.7));
  const doorL = new THREE.Mesh(doorGeo, mats.stoneDark);
  doorL.position.set(-1.7, 1.95, 0);
  doorL.castShadow = true;
  const doorR = new THREE.Mesh(doorGeo, mats.stoneDark);
  doorR.position.set(1.7, 1.95, 0);
  doorR.castShadow = true;
  const sealOrb = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.65, 0)), mats.crystalGold);
  sealOrb.position.set(0, 2.3, 0.45);
  gateMesh.add(doorL, doorR, sealOrb);
  group.add(gateMesh);

  const gateCollider: BoxCollider = {
    id: 'sanctum_gate_door',
    minX: -3.5,
    maxX: 3.5,
    minZ: -24.4,
    maxZ: -22.6,
    active: true,
  };
  boxColliders.push(gateCollider);

  let gateOpen = false;
  let gateAnim = 0;

  // Sanctum decorative pillars inside arena
  const pillarBaseGeo = trackGeo(new THREE.BoxGeometry(1.7, 0.5, 1.7));
  const pillarShaftGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.7, 4.5, 8));
  const arenaPillars = [
    [-11, -30],
    [11, -30],
    [-11, -43],
    [11, -43],
  ];
  arenaPillars.forEach(([px, pz], idx) => {
    const pGroup = new THREE.Group();
    const base = new THREE.Mesh(pillarBaseGeo, mats.stoneDark);
    base.position.y = 0.25;
    const shaft = new THREE.Mesh(pillarShaftGeo, mats.stone);
    shaft.position.y = 2.6;
    shaft.castShadow = true;
    const cap = new THREE.Mesh(pillarBaseGeo, mats.stoneDark);
    cap.position.y = 4.9;
    pGroup.add(base, shaft, cap);
    pGroup.position.set(px, 1.65, pz);
    group.add(pGroup);
    colliders.push({ id: `arena_pillar_${idx}`, x: px, z: pz, radius: 1.05, active: true });
  });

  // 5. Composite 3+ Part Pine/Oak Trees via InstancedMesh (Perimeter + Grove)
  const treePositions: Array<{ x: number; z: number; s: number }> = [];
  // Dense perimeter ring outside playable field
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2;
    const r = 49 + (i % 4) * 4.5;
    const tx = Math.cos(ang) * r;
    const tz = Math.sin(ang) * r;
    if (Math.abs(tx) < 18 && tz < -22) continue; // behind sanctum keep clear
    treePositions.push({ x: tx, z: tz, s: 0.9 + (i % 5) * 0.14 });
  }
  // Interior grove & scenic trees (with colliders)
  const interiorTrees = [
    [-15, 22, 1.05],
    [-29, 21, 1.15],
    [-31, 7, 1.0],
    [-19, 4, 0.95],
    [16, 23, 1.1],
    [32, 19, 1.2],
    [33, 2, 1.0],
    [14, -1, 0.9],
    [-14, -2, 0.95],
    [-34, -12, 1.15],
    [34, -15, 1.1],
    [0, 34, 1.25],
    [-20, 33, 1.1],
    [21, 31, 1.15],
  ];
  interiorTrees.forEach(([x, z, s], idx) => {
    treePositions.push({ x, z, s });
    colliders.push({ id: `tree_${idx}`, x, z, radius: 0.95 * s, active: true });
  });

  const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.52, 3.2, 7));
  trunkGeo.translate(0, 1.6, 0);
  const foliageLowGeo = trackGeo(new THREE.ConeGeometry(2.1, 3.2, 7));
  foliageLowGeo.translate(0, 3.8, 0);
  const foliageHighGeo = trackGeo(new THREE.ConeGeometry(1.5, 2.7, 7));
  foliageHighGeo.translate(0, 5.5, 0);

  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.wood, treePositions.length);
  const crownLowInst = new THREE.InstancedMesh(foliageLowGeo, mats.foliage, treePositions.length);
  const crownHighInst = new THREE.InstancedMesh(foliageHighGeo, mats.foliage, treePositions.length);
  trunkInst.castShadow = true;
  crownLowInst.castShadow = true;
  crownLowInst.receiveShadow = true;
  crownHighInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treePositions.forEach((t, i) => {
    const gy = baseTerrainHeight(t.x, t.z);
    dummy.position.set(t.x, gy - 0.15, t.z);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.scale.setScalar(t.s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    crownLowInst.setMatrixAt(i, dummy.matrix);
    crownHighInst.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.3 + ((i % 7) - 3) * 0.012, 0.44, 0.34 + (i % 4) * 0.03);
    crownLowInst.setColorAt(i, tint);
    tint.offsetHSL(0, 0.03, 0.05);
    crownHighInst.setColorAt(i, tint);
  });
  trunkInst.computeBoundingSphere();
  crownLowInst.computeBoundingSphere();
  crownHighInst.computeBoundingSphere();
  group.add(trunkInst, crownLowInst, crownHighInst);

  // 6. Perimeter Boulders / Cliffs (InstancedMesh)
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(2.4, 1));
  const rockCount = 44;
  const rockInst = new THREE.InstancedMesh(rockGeo, mats.stoneDark, rockCount);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  for (let i = 0; i < rockCount; i++) {
    const ang = (i / rockCount) * Math.PI * 2;
    const rad = 52 + (i % 3) * 2.2;
    const rx = Math.cos(ang) * rad;
    const rz = Math.sin(ang) * rad;
    const gy = baseTerrainHeight(rx, rz);
    dummy.position.set(rx, gy + 0.6, rz);
    dummy.rotation.set(i * 0.5, i * 0.9, i * 0.3);
    dummy.scale.set(1.2 + (i % 3) * 0.35, 0.9 + (i % 4) * 0.3, 1.1 + (i % 2) * 0.3);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // 7. Landmark Shrines & Sacred Shard Pedestals (3 Shards across the valley)
  const shardPedestalSpecs = [
    { id: 'shard_grove', name: 'Grove Sun-Shard', x: -24, z: 14 },
    { id: 'shard_outpost', name: 'Outpost Sun-Shard', x: 25, z: 12 },
    { id: 'shard_altar', name: 'Cliff Sun-Shard', x: -25, z: -20 },
  ];

  shardPedestalSpecs.forEach((spec, idx) => {
    const py = baseTerrainHeight(spec.x, spec.z);
    const shrine = new THREE.Group();
    shrine.position.set(spec.x, py, spec.z);

    // Stepped stone dais (3-part composite)
    const dais = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 3.6, 0.45, 8)), mats.stone);
    dais.position.y = 0.22;
    dais.receiveShadow = true;
    const ped = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.72, 1.1, 6)), mats.stoneDark);
    ped.position.y = 0.95;
    ped.castShadow = true;

    // Floating Sacred Shard crystal
    const shard = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.45, 0)), mats.crystalGold);
    shard.position.y = 2.05;
    shard.castShadow = true;
    shardBeacons.push(shard);

    // Corner ruin posts
    const postGeo = trackGeo(new THREE.BoxGeometry(0.55, 2.4, 0.55));
    for (let c = 0; c < 4; c++) {
      const ca = (c / 4) * Math.PI * 2 + Math.PI / 4;
      const post = new THREE.Mesh(postGeo, mats.stone);
      post.position.set(Math.cos(ca) * 2.5, 1.4, Math.sin(ca) * 2.5);
      post.castShadow = true;
      shrine.add(post);
    }

    shrine.add(dais, ped, shard);
    group.add(shrine);

    colliders.push({ id: `ped_${spec.id}`, x: spec.x, z: spec.z, radius: 0.75, active: true });

    const interactable: WorldInteractable = {
      id: spec.id,
      kind: 'shard_pedestal',
      label: `Claim ${spec.name}`,
      x: spec.x,
      y: py + 1.0,
      z: spec.z,
      radius: 2.6,
      activated: false,
      onInteract: () => {
        if (interactable.activated) return;
        interactable.activated = true;
        shard.visible = false;
        callbacks.onCollectShard(idx);
      },
    };
    interactables.push(interactable);
  });

  // 8. Treasure Chests (3 Overworld Chests + 1 Boss Relic Chest)
  function createChestMesh(isGold: boolean): { root: THREE.Group; lid: THREE.Group } {
    const root = new THREE.Group();
    const body = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.3, 0.7, 0.9)),
      isGold ? mats.goldTrim : mats.wood
    );
    body.position.y = 0.35;
    body.castShadow = true;
    body.receiveShadow = true;

    const band = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(1.34, 0.14, 0.94)),
      isGold ? mats.steelBlade : mats.goldTrim
    );
    band.position.y = 0.62;

    const lid = new THREE.Group();
    lid.position.set(0, 0.7, -0.45);
    const lidMesh = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.45, 0.45, 1.3, 8, 1, false, 0, Math.PI)),
      isGold ? mats.goldTrim : mats.wood
    );
    lidMesh.rotation.z = Math.PI / 2;
    lidMesh.position.set(0, 0, 0.45);
    lidMesh.castShadow = true;
    lid.add(lidMesh);

    root.add(body, band, lid);
    return { root, lid };
  }

  const chestSpecs: Array<{
    id: string;
    x: number;
    z: number;
    gold: boolean;
    reward: 'rupees' | 'heart_container';
    label: string;
  }> = [
    { id: 'chest_meadow', x: 10, z: 22, gold: false, reward: 'rupees', label: 'Open Wooden Chest' },
    { id: 'chest_outpost', x: 29, z: 16, gold: true, reward: 'heart_container', label: 'Open Treasure Chest' },
    { id: 'chest_cliff', x: -29, z: -23, gold: false, reward: 'rupees', label: 'Open Ruin Chest' },
  ];

  chestSpecs.forEach((cs) => {
    const cy = baseTerrainHeight(cs.x, cs.z);
    const { root, lid } = createChestMesh(cs.gold);
    root.position.set(cs.x, cy, cs.z);
    group.add(root);
    colliders.push({ id: `col_${cs.id}`, x: cs.x, z: cs.z, radius: 0.85, active: true });

    const item: WorldInteractable = {
      id: cs.id,
      kind: 'chest',
      label: cs.label,
      x: cs.x,
      y: cy,
      z: cs.z,
      radius: 2.3,
      activated: false,
      onInteract: () => {
        if (item.activated) return;
        item.activated = true;
        lid.rotation.x = -Math.PI * 0.55;
        callbacks.onOpenChest(cs.reward);
        if (cs.reward === 'rupees') {
          spawnPickup('rupee_blue', cs.x - 0.4, cy + 1.0, cs.z + 0.8, true);
          spawnPickup('rupee_gold', cs.x + 0.4, cy + 1.0, cs.z + 0.8, true);
        } else {
          spawnPickup('heart_container', cs.x, cy + 1.1, cs.z + 0.9, true);
        }
      },
    };
    interactables.push(item);
  });

  // Master Relic Chest (appears in Sanctum center after Boss is defeated)
  const relic = createChestMesh(true);
  relic.root.position.set(0, 1.65, -36);
  relic.root.scale.setScalar(1.35);
  relic.root.visible = false;
  group.add(relic.root);

  const relicInteractable: WorldInteractable = {
    id: 'relic_chest',
    kind: 'relic_chest',
    label: 'Claim the Suncrest Relic',
    x: 0,
    y: 1.65,
    z: -36,
    radius: 3.0,
    activated: true, // enabled when boss falls
    onInteract: () => {
      if (relicInteractable.activated) return;
      relicInteractable.activated = true;
      relic.lid.rotation.x = -Math.PI * 0.55;
      callbacks.onOpenChest('relic');
    },
  };
  interactables.push(relicInteractable);

  // 9. Ancient Lore Tablets & Crystal Switch
  const tablets = [
    {
      id: 'tablet_spawn',
      x: -4.2,
      z: 19,
      speaker: 'Ancient Suncrest Stone',
      text: 'Three Sacred Sun-Shards seal the northern Sanctum Gate. Claim them from the Whispering Grove, East Outpost, and Cliff Altar to face the Guardian.',
    },
    {
      id: 'tablet_bridge',
      x: 4.5,
      z: -1.5,
      speaker: 'Bridge Waystone',
      text: 'Raise your shield with Shift or Right-Click to deflect enemy strikes. Hold J or press K for a Spin Slash through thick grass and foes!',
    },
  ];

  tablets.forEach((tb) => {
    const ty = baseTerrainHeight(tb.x, tb.z);
    const slab = new THREE.Group();
    slab.position.set(tb.x, ty, tb.z);
    const base = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 0.35, 0.9)), mats.stoneDark);
    base.position.y = 0.17;
    const stele = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.05, 1.65, 0.36)), mats.stone);
    stele.position.y = 1.05;
    stele.castShadow = true;
    const rune = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.5, 0.5, 0.42)), mats.crystalCyan);
    rune.position.y = 1.3;
    slab.add(base, stele, rune);
    group.add(slab);
    colliders.push({ id: `col_${tb.id}`, x: tb.x, z: tb.z, radius: 0.85, active: true });

    interactables.push({
      id: tb.id,
      kind: 'tablet',
      label: 'Read Ancient Stone',
      x: tb.x,
      y: ty,
      z: tb.z,
      radius: 2.5,
      activated: false,
      dialogueSpeaker: tb.speaker,
      dialogueText: tb.text,
      onInteract: () => {
        callbacks.onReadTablet(tb.speaker, tb.text);
      },
    });
  });

  // Crystal Switch at East Outpost (opens shortcut / drops bonus rupees)
  const swX = 21;
  const swZ = 16;
  const swY = baseTerrainHeight(swX, swZ);
  const swGroup = new THREE.Group();
  swGroup.position.set(swX, swY, swZ);
  const swBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.55, 0.7, 0.6, 6)), mats.stoneDark);
  swBase.position.y = 0.3;
  const swCrystal = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.45, 0)), mats.crystalCyan.clone());
  swCrystal.position.y = 1.15;
  swCrystal.castShadow = true;
  swGroup.add(swBase, swCrystal);
  group.add(swGroup);
  colliders.push({ id: 'col_crystal_sw', x: swX, z: swZ, radius: 0.7, active: true });

  const cSwitch: CrystalSwitch = {
    id: 'crystal_outpost',
    group: swGroup,
    crystal: swCrystal,
    x: swX,
    y: swY,
    z: swZ,
    radius: 1.35,
    activated: false,
    onHit: () => {
      if (cSwitch.activated) return;
      cSwitch.activated = true;
      (swCrystal.material as THREE.MeshPhysicalMaterial).color.set('#ffd966');
      (swCrystal.material as THREE.MeshPhysicalMaterial).emissive.set('#c47d0e');
      callbacks.onSwitchHit();
      spawnPickup('rupee_gold', swX - 1.2, swY + 1.0, swZ + 1.2, true);
      spawnPickup('heart', swX + 1.2, swY + 1.0, swZ + 1.2, true);
    },
  };
  crystalSwitches.push(cSwitch);

  // Also Sanctum Gate interactable hint
  const gateInteractable: WorldInteractable = {
    id: 'sanctum_gate_hint',
    kind: 'sanctum_gate',
    label: 'Inspect Sanctum Gate',
    x: 0,
    y: 1.65,
    z: -22.2,
    radius: 2.8,
    activated: false,
    onInteract: () => {
      if (!gateOpen) {
        callbacks.onReadTablet(
          'Sanctum Seal',
          'The Suncrest Seal holds fast. Collect all 3 Sacred Sun-Shards scattered across the valley to unseal the Sanctum.'
        );
      }
    },
  };
  interactables.push(gateInteractable);

  // 10. Destructible Clay Pots & Cuttable Grass Clusters
  const potGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.24, 0.65, 10));
  const potRimGeo = trackGeo(new THREE.TorusGeometry(0.28, 0.05, 6, 12));
  const potLocations = [
    [-7, 17], [-6.1, 17.4], [7.5, 16], [8.3, 15.6],
    [-21, 12], [-22, 11.2], [23, 10], [24, 9.5],
    [-22, -16], [5, -18], [-5, -18], [-12, -26], [12, -26],
  ];
  potLocations.forEach(([px, pz], idx) => {
    const py = getGroundY(px, pz);
    const pot = new THREE.Group();
    const body = new THREE.Mesh(potGeo, mats.potClay);
    body.position.y = 0.32;
    body.castShadow = true;
    const rim = new THREE.Mesh(potRimGeo, mats.potClay);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.64;
    pot.add(body, rim);
    pot.position.set(px, py, pz);
    group.add(pot);
    destructibles.push({
      id: `pot_${idx}`,
      kind: 'pot',
      mesh: pot,
      x: px,
      y: py,
      z: pz,
      radius: 0.72,
      destroyed: false,
      respawnTimer: 0,
    });
  });

  // Cuttable Tall Grass tufts
  const bladeGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.75, 4));
  bladeGeo.translate(0, 0.37, 0);
  const grassSpots = [
    [-3, 11], [-2, 12], [-4, 10], [4, 11], [5, 12], [6, 10],
    [-11, 6], [-12, 7], [-10, 8], [11, 5], [12, 6], [13, 7],
    [-18, 16], [-19, 17], [18, 14], [19, 15], [0, 3], [1.5, 3.8],
    [-16, -4], [-17, -3], [14, 2], [15, 3], [-8, 25], [8, 25],
  ];
  grassSpots.forEach(([gx, gz], idx) => {
    const gy = baseTerrainHeight(gx, gz);
    const clump = new THREE.Group();
    for (let b = 0; b < 5; b++) {
      const blade = new THREE.Mesh(bladeGeo, mats.grassBlade);
      const ang = (b / 5) * Math.PI * 2;
      blade.position.set(Math.cos(ang) * 0.18, 0, Math.sin(ang) * 0.18);
      blade.rotation.set(0.22 * Math.sin(ang), ang, 0.22 * Math.cos(ang));
      clump.add(blade);
    }
    clump.position.set(gx, gy, gz);
    group.add(clump);
    destructibles.push({
      id: `grass_${idx}`,
      kind: 'grass',
      mesh: clump,
      x: gx,
      y: gy,
      z: gz,
      radius: 0.78,
      destroyed: false,
      respawnTimer: 0,
    });
  });

  // Shared pickup geometry
  const rupeeGeo = trackGeo(new THREE.OctahedronGeometry(0.28, 0));
  rupeeGeo.scale(0.7, 1.35, 0.45);
  const heartGeo = trackGeo(new THREE.DodecahedronGeometry(0.26, 0));

  function spawnPickup(
    kind: PickupItem['kind'],
    x: number,
    y: number,
    z: number,
    burst = false
  ): void {
    const pGroup = new THREE.Group();
    let mat: THREE.Material = mats.rupeeGreen;
    let value = 1;
    if (kind === 'rupee_blue') {
      mat = mats.rupeeBlue;
      value = 5;
    } else if (kind === 'rupee_gold') {
      mat = mats.rupeeGold;
      value = 20;
    } else if (kind === 'heart') {
      mat = mats.heartRed;
      value = 2; // 1 full heart = 2 half-hearts
    } else if (kind === 'heart_container') {
      mat = mats.heartRed;
      value = 2;
    }

    const gem = new THREE.Mesh(kind.includes('heart') ? heartGeo : rupeeGeo, mat);
    gem.castShadow = true;
    if (kind === 'heart_container') {
      gem.scale.setScalar(1.65);
    }
    pGroup.add(gem);
    pGroup.position.set(x, y, z);
    group.add(pGroup);

    const ang = Math.random() * Math.PI * 2;
    pickups.push({
      id: `pk_${Date.now()}_${Math.random()}`,
      kind,
      value,
      mesh: pGroup,
      x,
      y,
      z,
      vy: burst ? 5.4 : 3.2,
      vx: burst ? Math.cos(ang) * 2.5 : 0,
      vz: burst ? Math.sin(ang) * 2.5 : 0,
      age: 0,
      collected: false,
    });
  }

  function getGroundY(x: number, z: number): number {
    // Stone Bridge deck
    if (Math.abs(x) <= 3.1 && z >= -16.8 && z <= -3.2) {
      return 0.5;
    }
    // Sanctum stairs
    if (Math.abs(x) <= 4.3 && z >= -21.5 && z < -16.8) {
      const t = THREE.MathUtils.clamp((-16.8 - z) / 4.7, 0, 1);
      return THREE.MathUtils.lerp(0.45, 1.65, t);
    }
    // Sanctum floor
    if (Math.abs(x) <= 17 && z >= -49 && z < -21.5) {
      return 1.65;
    }
    return baseTerrainHeight(x, z);
  }

  function getRegionName(x: number, z: number): string {
    if (z < -23.5 && Math.abs(x) < 17) return 'Suncrest Sanctum';
    if (Math.hypot(x - -24, z - 14) < 10) return 'Whispering Grove';
    if (Math.hypot(x - 25, z - 12) < 10) return 'East Watchtower';
    if (Math.hypot(x - -25, z - -20) < 10) return 'Western Cliff Altar';
    if (Math.abs(z + 10) < 4.5 && Math.abs(x) < 5) return 'Suncrest Bridge';
    return 'Emerald Valley';
  }

  function resolveMovement(x: number, z: number, radius: number): { x: number; z: number } {
    let nx = x;
    let nz = z;

    // World playable boundary
    const maxR = 48.5;
    const dist = Math.hypot(nx, nz);
    if (dist > maxR) {
      nx = (nx / dist) * maxR;
      nz = (nz / dist) * maxR;
    }

    // Circle colliders
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (!c.active) continue;
      const dx = nx - c.x;
      const dz = nz - c.z;
      const minD = radius + c.radius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 1e-6) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        nx += (dx / d) * push;
        nz += (dz / d) * push;
      }
    }

    // Box colliders
    for (let i = 0; i < boxColliders.length; i++) {
      const b = boxColliders[i];
      if (!b.active) continue;
      const closestX = THREE.MathUtils.clamp(nx, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(nz, b.minZ, b.maxZ);
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < radius * radius) {
        const d = Math.sqrt(dSq);
        if (d > 1e-5) {
          const push = radius - d;
          nx += (dx / d) * push;
          nz += (dz / d) * push;
        } else {
          // Inside AABB fallback: push out nearest edge
          const left = Math.abs(nx - b.minX);
          const right = Math.abs(b.maxX - nx);
          const top = Math.abs(nz - b.minZ);
          const bot = Math.abs(b.maxZ - nz);
          const m = Math.min(left, right, top, bot);
          if (m === left) nx = b.minX - radius;
          else if (m === right) nx = b.maxX + radius;
          else if (m === top) nz = b.minZ - radius;
          else nz = b.maxZ + radius;
        }
      }
    }

    return { x: nx, z: nz };
  }

  function openSanctumGate(): void {
    if (gateOpen) return;
    gateOpen = true;
    gateCollider.active = false;
    gateInteractable.activated = true;
    sealOrb.visible = false;
    callbacks.onShowBanner('The Suncrest Sanctum Gate Has Unsealed!');
  }

  function revealRelicChest(): void {
    relic.root.visible = true;
    relicInteractable.activated = false;
    callbacks.onShowBanner('The Ancient Guardian Falls — Claim the Suncrest Relic!');
  }

  function update(dt: number, elapsed: number): void {
    mats.waterUniforms.uTime.value = elapsed;

    // Gate slide animation
    if (gateOpen && gateAnim < 1) {
      gateAnim = Math.min(1, gateAnim + dt * 0.85);
      const offset = gateAnim * 3.1;
      doorL.position.x = -1.7 - offset;
      doorR.position.x = 1.7 + offset;
    }

    // Floating sacred shards & crystal switch
    shardBeacons.forEach((s, i) => {
      if (!s.visible) return;
      s.rotation.y = elapsed * 1.4 + i;
      s.position.y = 2.05 + Math.sin(elapsed * 2.4 + i) * 0.16;
    });
    swCrystal.rotation.y = elapsed * 1.8;

    // Pickups physics + hover spin
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (p.collected) {
        group.remove(p.mesh);
        pickups.splice(i, 1);
        continue;
      }
      p.age += dt;
      const gy = getGroundY(p.x, p.z) + 0.45;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vz *= Math.pow(0.08, dt);
      p.vy -= 14 * dt;
      p.y += p.vy * dt;
      if (p.y < gy) {
        p.y = gy;
        p.vy = Math.abs(p.vy) > 1.8 ? -p.vy * 0.35 : 0;
      }
      p.mesh.position.set(p.x, p.y + Math.sin(elapsed * 4 + i) * 0.08, p.z);
      p.mesh.rotation.y = elapsed * 2.6;
    }

    // Respawn destructibles after 25s
    for (let i = 0; i < destructibles.length; i++) {
      const d = destructibles[i];
      if (d.destroyed) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) {
          d.destroyed = false;
          d.mesh.visible = true;
        }
      }
    }
  }

  return {
    group,
    colliders,
    boxColliders,
    destructibles,
    crystalSwitches,
    interactables,
    pickups,
    gateMesh,
    gateCollider,
    relicChestMesh: relic.root,
    shardBeacons,
    getGroundY,
    getRegionName,
    resolveMovement,
    spawnPickup,
    openSanctumGate,
    revealRelicChest,
    update,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
