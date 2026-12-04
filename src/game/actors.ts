import * as THREE from 'three';
import { MaterialLibrary } from './materials';
import { LoadedGltfCharacter } from './modelLoader';

export interface HeroRig {
  root: THREE.Group;
  proceduralBody: THREE.Group;
  customModelAnchor: THREE.Group;
  customCharacter: LoadedGltfCharacter | null;
  torso: THREE.Group;
  head: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  legR: THREE.Group;
  legL: THREE.Group;
  swordMesh: THREE.Group;
  shieldMesh: THREE.Group;
  swordTrail: THREE.Mesh;
  contactShadow: THREE.Mesh;
  setCustomModel: (loaded: LoadedGltfCharacter | null) => void;
  setFlash: (flash: boolean) => void;
  dispose: () => void;
}

export function createHeroRig(mats: MaterialLibrary): HeroRig {
  const root = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };

  // Ground contact shadow
  const shadowGeo = track(new THREE.PlaneGeometry(1.5, 1.5));
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.shadowBlob);
  contactShadow.position.y = 0.03;
  root.add(contactShadow);

  const proceduralBody = new THREE.Group();
  root.add(proceduralBody);

  const customModelAnchor = new THREE.Group();
  root.add(customModelAnchor);

  // Legs + Boots (bottom-center at y=0)
  const legGeo = track(new THREE.CylinderGeometry(0.11, 0.1, 0.45, 8));
  legGeo.translate(0, -0.22, 0);
  const bootGeo = track(new THREE.BoxGeometry(0.22, 0.2, 0.34));
  bootGeo.translate(0, -0.45, 0.05);

  const legL = new THREE.Group();
  legL.position.set(-0.18, 0.55, 0);
  const legLMesh = new THREE.Mesh(legGeo, mats.skin);
  const bootL = new THREE.Mesh(bootGeo, mats.leatherBrown);
  legLMesh.castShadow = true;
  bootL.castShadow = true;
  legL.add(legLMesh, bootL);

  const legR = new THREE.Group();
  legR.position.set(0.18, 0.55, 0);
  const legRMesh = new THREE.Mesh(legGeo, mats.skin);
  const bootR = new THREE.Mesh(bootGeo, mats.leatherBrown);
  legRMesh.castShadow = true;
  bootR.castShadow = true;
  legR.add(legRMesh, bootR);

  proceduralBody.add(legL, legR);

  // Torso + Tunic Skirt + Belt + Gold Buckle
  const torso = new THREE.Group();
  torso.position.set(0, 0.55, 0);
  const tunicUpper = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.3, 0.62, 10)), mats.tunicGreen);
  tunicUpper.position.y = 0.35;
  tunicUpper.castShadow = true;

  const tunicSkirt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.29, 0.4, 0.28, 10)), mats.tunicGreen);
  tunicSkirt.position.y = 0.05;
  tunicSkirt.castShadow = true;

  const belt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.305, 0.305, 0.1, 10)), mats.leatherBrown);
  belt.position.y = 0.18;

  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.12, 0.08)), mats.goldTrim);
  buckle.position.set(0, 0.18, 0.29);

  torso.add(tunicUpper, tunicSkirt, belt, buckle);
  proceduralBody.add(torso);

  // Head + Pointed Ears + Golden Hair + Adventurer Cap
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0);
  const headSphere = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 12, 10)), mats.skin);
  headSphere.position.y = 0.2;
  headSphere.castShadow = true;

  const earGeo = track(new THREE.ConeGeometry(0.06, 0.2, 5));
  const earL = new THREE.Mesh(earGeo, mats.skin);
  earL.position.set(-0.25, 0.2, 0);
  earL.rotation.z = Math.PI * 0.42;
  const earR = new THREE.Mesh(earGeo, mats.skin);
  earR.position.set(0.25, 0.2, 0);
  earR.rotation.z = -Math.PI * 0.42;

  const hairFront = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.12, 0.18)), mats.hairGold);
  hairFront.position.set(0, 0.34, 0.14);

  // Cap
  const capBase = new THREE.Mesh(track(new THREE.ConeGeometry(0.27, 0.56, 10)), mats.tunicGreen);
  capBase.position.set(0, 0.45, -0.1);
  capBase.rotation.x = -0.58;
  capBase.castShadow = true;

  head.add(headSphere, earL, earR, hairFront, capBase);
  torso.add(head);

  // Right Arm + Sunblade Sword
  const armR = new THREE.Group();
  armR.position.set(0.36, 0.58, 0);
  const sleeveR = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.08, 0.44, 8)), mats.tunicGreen);
  sleeveR.position.y = -0.2;
  sleeveR.castShadow = true;

  const swordMesh = new THREE.Group();
  swordMesh.position.set(0, -0.4, 0.12);
  swordMesh.rotation.x = Math.PI * 0.42;

  const hilt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.04, 0.24, 6)), mats.leatherBrown);
  const guard = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.06, 0.09)), mats.goldTrim);
  guard.position.y = 0.12;
  const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.95, 0.03)), mats.steelBlade);
  blade.position.y = 0.62;
  blade.castShadow = true;
  const tip = new THREE.Mesh(track(new THREE.ConeGeometry(0.064, 0.18, 4)), mats.steelBlade);
  tip.rotation.y = Math.PI / 4;
  tip.position.y = 1.18;

  swordMesh.add(hilt, guard, blade, tip);
  armR.add(sleeveR, swordMesh);
  torso.add(armR);

  // Left Arm + Crest Shield
  const armL = new THREE.Group();
  armL.position.set(-0.36, 0.58, 0);
  const sleeveL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.08, 0.44, 8)), mats.tunicGreen);
  sleeveL.position.y = -0.2;
  sleeveL.castShadow = true;

  const shieldMesh = new THREE.Group();
  shieldMesh.position.set(-0.08, -0.28, 0.12);
  shieldMesh.rotation.y = -Math.PI * 0.45;
  const shieldPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.68, 0.08)), mats.shieldBlue);
  shieldPlate.castShadow = true;
  const shieldBorder = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.72, 0.05)), mats.goldTrim);
  shieldBorder.position.z = -0.02;
  const shieldCrest = new THREE.Mesh(track(new THREE.OctahedronGeometry(0.12, 0)), mats.goldTrim);
  shieldCrest.position.z = 0.05;
  shieldCrest.scale.set(1, 1.3, 0.4);
  shieldMesh.add(shieldBorder, shieldPlate, shieldCrest);

  armL.add(sleeveL, shieldMesh);
  torso.add(armL);

  // Sword Swing Arc Trail (attached to root around waist height)
  const trailGeo = track(new THREE.RingGeometry(0.9, 1.95, 24, 1, -Math.PI * 0.55, Math.PI * 1.1));
  trailGeo.rotateX(-Math.PI / 2);
  const swordTrail = new THREE.Mesh(trailGeo, mats.swordTrail.clone());
  swordTrail.position.y = 0.95;
  swordTrail.visible = false;
  root.add(swordTrail);

  let customCharacter: LoadedGltfCharacter | null = null;
  const originalEmissives = new Map<THREE.MeshStandardMaterial, THREE.Color>();

  function setCustomModel(loaded: LoadedGltfCharacter | null): void {
    customModelAnchor.clear();
    customCharacter = loaded;
    if (loaded) {
      proceduralBody.visible = false;
      customModelAnchor.add(loaded.scene);
    } else {
      proceduralBody.visible = true;
    }
  }

  function setFlash(flash: boolean): void {
    const targetGroup = customCharacter ? customModelAnchor : proceduralBody;
    targetGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (!mat || !mat.emissive) return;
      if (!originalEmissives.has(mat)) {
        originalEmissives.set(mat, mat.emissive.clone());
      }
      if (flash) {
        mat.emissive.setHex(0xff3333);
        mat.emissiveIntensity = 0.85;
      } else {
        const orig = originalEmissives.get(mat);
        if (orig) mat.emissive.copy(orig);
        mat.emissiveIntensity = 0.4;
      }
    });
  }

  return {
    root,
    proceduralBody,
    customModelAnchor,
    get customCharacter() {
      return customCharacter;
    },
    torso,
    head,
    armR,
    armL,
    legR,
    legL,
    swordMesh,
    shieldMesh,
    swordTrail,
    contactShadow,
    setCustomModel,
    setFlash,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      (swordTrail.material as THREE.Material).dispose();
    },
  };
}

export type EnemyKind = 'goblin' | 'sentinel' | 'boss';

export interface EnemyActor {
  id: string;
  name: string;
  kind: EnemyKind;
  group: THREE.Group;
  bodyGroup: THREE.Group;
  armR: THREE.Group;
  armL: THREE.Group;
  telegraphRing: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  rotY: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  state: 'idle' | 'chase' | 'windup' | 'attack' | 'recover' | 'stunned' | 'dead';
  stateTimer: number;
  hitFlashTimer: number;
  attackPattern: 'slam' | 'cleave';
  hasShieldFront: boolean;
  flashMaterial: THREE.MeshStandardMaterial;
  coreMesh?: THREE.Mesh;
  shockwaveMesh?: THREE.Mesh;
  shockwaveRadius: number;
  shockwaveActive: boolean;
  shockwaveHitPlayer: boolean;
}

export function createEnemies(mats: MaterialLibrary, getGroundY: (x: number, z: number) => number): {
  enemies: EnemyActor[];
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const localMaterials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    localMaterials.push(m);
    return m;
  };

  const enemies: EnemyActor[] = [];

  function makeGoblin(id: string, x: number, z: number): EnemyActor {
    const root = new THREE.Group();
    const y = getGroundY(x, z);
    root.position.set(x, y, z);

    const shadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.4, 1.4)).rotateX(-Math.PI / 2), mats.shadowBlob);
    shadow.position.y = 0.03;
    root.add(shadow);

    const bodyGroup = new THREE.Group();
    const skinMat = trackMat(mats.goblinSkin.clone());
    const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.65, 8)), skinMat);
    torso.position.y = 0.65;
    torso.castShadow = true;

    const loin = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.38, 0.24, 8)), mats.leatherBrown);
    loin.position.y = 0.38;

    const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.27, 10, 8)), skinMat);
    head.position.set(0, 1.12, 0.06);
    head.castShadow = true;

    const earGeo = trackGeo(new THREE.ConeGeometry(0.08, 0.32, 5));
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.position.set(-0.3, 1.15, 0);
    earL.rotation.z = 1.2;
    const earR = new THREE.Mesh(earGeo, skinMat);
    earR.position.set(0.3, 1.15, 0);
    earR.rotation.z = -1.2;

    const eyeMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe45e }));
    const eyeGeo = trackGeo(new THREE.SphereGeometry(0.05, 6, 6));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.1, 1.15, 0.24);
    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(0.1, 1.15, 0.24);

    const armR = new THREE.Group();
    armR.position.set(0.38, 0.85, 0);
    const club = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.05, 0.85, 7)), mats.wood);
    club.position.set(0, -0.25, 0.28);
    club.rotation.x = Math.PI * 0.4;
    club.castShadow = true;
    armR.add(club);

    const armL = new THREE.Group();
    armL.position.set(-0.36, 0.85, 0);

    bodyGroup.add(torso, loin, head, earL, earR, eyeL, eyeR, armR, armL);
    root.add(bodyGroup);

    const ringGeo = trackGeo(new THREE.RingGeometry(0.75, 0.95, 24)).rotateX(-Math.PI / 2);
    const ringMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff5252, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = 0.05;
    telegraphRing.visible = false;
    root.add(telegraphRing);

    group.add(root);

    return {
      id,
      name: 'Grove Bokoblin',
      kind: 'goblin',
      group: root,
      bodyGroup,
      armR,
      armL,
      telegraphRing,
      x,
      y,
      z,
      homeX: x,
      homeZ: z,
      rotY: 0,
      vx: 0,
      vz: 0,
      radius: 0.65,
      hp: 3,
      maxHp: 3,
      state: 'idle',
      stateTimer: 0,
      hitFlashTimer: 0,
      attackPattern: 'cleave',
      hasShieldFront: false,
      flashMaterial: skinMat,
      shockwaveRadius: 0,
      shockwaveActive: false,
      shockwaveHitPlayer: false,
    };
  }

  function makeSentinel(id: string, x: number, z: number): EnemyActor {
    const root = new THREE.Group();
    const y = getGroundY(x, z);
    root.position.set(x, y, z);

    const shadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.9, 1.9)).rotateX(-Math.PI / 2), mats.shadowBlob);
    shadow.position.y = 0.03;
    root.add(shadow);

    const bodyGroup = new THREE.Group();
    const armorMat = trackMat(mats.sentinelStone.clone());
    const chest = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.85, 0.95, 0.56)), armorMat);
    chest.position.y = 0.95;
    chest.castShadow = true;

    const legs = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.34, 0.42, 0.55, 8)), mats.stoneDark);
    legs.position.y = 0.28;

    const helm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 0.46, 8)), armorMat);
    helm.position.y = 1.66;
    helm.castShadow = true;

    const visor = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.38, 0.09, 0.1)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0x3ef0ff }))
    );
    visor.position.set(0, 1.66, 0.3);

    const armR = new THREE.Group();
    armR.position.set(0.56, 1.15, 0);
    const broadsword = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.13, 1.15, 0.05)), mats.steelBlade);
    broadsword.position.set(0, 0.1, 0.42);
    broadsword.rotation.x = Math.PI * 0.38;
    broadsword.castShadow = true;
    armR.add(broadsword);

    const armL = new THREE.Group();
    armL.position.set(-0.56, 1.1, 0.22);
    const shield = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62, 0.86, 0.1)), mats.stoneDark);
    shield.position.set(0.15, -0.1, 0.28);
    shield.castShadow = true;
    armL.add(shield);

    bodyGroup.add(chest, legs, helm, visor, armR, armL);
    root.add(bodyGroup);

    const ringGeo = trackGeo(new THREE.RingGeometry(1.1, 1.35, 24)).rotateX(-Math.PI / 2);
    const ringMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.78, side: THREE.DoubleSide }));
    const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = 0.05;
    telegraphRing.visible = false;
    root.add(telegraphRing);

    group.add(root);

    return {
      id,
      name: 'Stone Sentinel',
      kind: 'sentinel',
      group: root,
      bodyGroup,
      armR,
      armL,
      telegraphRing,
      x,
      y,
      z,
      homeX: x,
      homeZ: z,
      rotY: 0,
      vx: 0,
      vz: 0,
      radius: 0.85,
      hp: 6,
      maxHp: 6,
      state: 'idle',
      stateTimer: 0,
      hitFlashTimer: 0,
      attackPattern: 'cleave',
      hasShieldFront: true,
      flashMaterial: armorMat,
      shockwaveRadius: 0,
      shockwaveActive: false,
      shockwaveHitPlayer: false,
    };
  }

  function makeBoss(id: string, x: number, z: number): EnemyActor {
    const root = new THREE.Group();
    const y = getGroundY(x, z);
    root.position.set(x, y, z);

    const shadow = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.2, 4.2)).rotateX(-Math.PI / 2), mats.shadowBlob);
    shadow.position.y = 0.04;
    root.add(shadow);

    const bodyGroup = new THREE.Group();
    const stoneMat = trackMat(mats.sentinelStone.clone());

    const lowerCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.95, 1.35, 1.3, 10)), mats.stoneDark);
    lowerCol.position.y = 0.65;
    lowerCol.castShadow = true;

    const torso = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(1.45, 0)), stoneMat);
    torso.position.y = 2.25;
    torso.castShadow = true;

    const coreMesh = new THREE.Mesh(
      trackGeo(new THREE.OctahedronGeometry(0.55, 0)),
      trackMat(mats.crystalGold.clone())
    );
    coreMesh.position.set(0, 2.25, 1.25);

    const crown = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.7, 0.95, 0.85, 6)), mats.goldTrim);
    crown.position.y = 3.85;
    crown.castShadow = true;

    const eye = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.75, 0.2, 0.2)),
      trackMat(new THREE.MeshBasicMaterial({ color: 0xff4949 }))
    );
    eye.position.set(0, 3.75, 0.82);

    const armR = new THREE.Group();
    armR.position.set(1.85, 2.6, 0);
    const fistR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 1.45, 0.95)), stoneMat);
    fistR.position.y = -0.75;
    fistR.castShadow = true;
    const bladeR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 1.9, 0.7)), mats.goldTrim);
    bladeR.position.set(0, -1.6, 0.4);
    armR.add(fistR, bladeR);

    const armL = new THREE.Group();
    armL.position.set(-1.85, 2.6, 0);
    const fistL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 1.45, 0.95)), stoneMat);
    fistL.position.y = -0.75;
    fistL.castShadow = true;
    armL.add(fistL);

    bodyGroup.add(lowerCol, torso, coreMesh, crown, eye, armR, armL);
    root.add(bodyGroup);

    const ringGeo = trackGeo(new THREE.RingGeometry(2.6, 3.2, 32)).rotateX(-Math.PI / 2);
    const ringMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    const telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = 0.06;
    telegraphRing.visible = false;
    root.add(telegraphRing);

    const shockGeo = trackGeo(new THREE.RingGeometry(0.8, 1.35, 36)).rotateX(-Math.PI / 2);
    const shockMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    const shockwaveMesh = new THREE.Mesh(shockGeo, shockMat);
    shockwaveMesh.position.y = 0.12;
    shockwaveMesh.visible = false;
    root.add(shockwaveMesh);

    group.add(root);

    return {
      id,
      name: 'Ancient Suncrest Guardian',
      kind: 'boss',
      group: root,
      bodyGroup,
      armR,
      armL,
      telegraphRing,
      x,
      y,
      z,
      homeX: x,
      homeZ: z,
      rotY: 0,
      vx: 0,
      vz: 0,
      radius: 1.75,
      hp: 18,
      maxHp: 18,
      state: 'idle',
      stateTimer: 0,
      hitFlashTimer: 0,
      attackPattern: 'slam',
      hasShieldFront: false,
      flashMaterial: stoneMat,
      coreMesh,
      shockwaveMesh,
      shockwaveRadius: 0,
      shockwaveActive: false,
      shockwaveHitPlayer: false,
    };
  }

  // Spawn enemies guarding shrines and trails
  enemies.push(
    makeGoblin('gob_meadow_1', -11, 10),
    makeGoblin('gob_grove_1', -21, 15),
    makeGoblin('gob_grove_2', -25, 11),
    makeGoblin('gob_outpost_1', 22, 11),
    makeSentinel('sent_outpost', 26, 14),
    makeSentinel('sent_cliff', -23, -17),
    makeGoblin('gob_bridge', 7, -4),
    makeBoss('boss_guardian', 0, -37)
  );

  return {
    enemies,
    group,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      localMaterials.forEach((m) => m.dispose());
    },
  };
}
