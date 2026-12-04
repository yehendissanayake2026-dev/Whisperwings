import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export interface LoadedGltfCharacter {
  scene: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  actions: {
    idle?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
    attack?: THREE.AnimationAction;
  };
  clipNames: string[];
}

let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (sharedLoader) return sharedLoader;
  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.6/');
  loader.setDRACOLoader(draco);
  sharedLoader = loader;
  return loader;
}

export function normalizeGithubRawUrl(input: string): string {
  const trimmed = input.trim();
  // Convert https://github.com/user/repo/blob/branch/path.glb -> raw.githubusercontent.com
  const match = trimmed.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+)$/i);
  if (match) {
    const [, user, repo, branch, filePath] = match;
    return `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${filePath}`;
  }
  return trimmed;
}

export async function loadCustomCharacterModel(
  source: string | File,
  targetHeight = 1.85
): Promise<LoadedGltfCharacter> {
  const loader = getLoader();
  let url = '';
  let revokeAfter = false;

  if (typeof source === 'string') {
    url = normalizeGithubRawUrl(source);
  } else {
    url = URL.createObjectURL(source);
    revokeAfter = true;
  }

  try {
    const gltf = await new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
      (resolve, reject) => {
        loader.load(url, resolve, undefined, reject);
      }
    );

    const model = gltf.scene;
    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    // Normalize scale & anchor bottom-center at (0, 0, 0)
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const height = Math.max(size.y, 0.01);
    const scale = targetHeight / height;
    model.scale.multiplyScalar(scale);

    model.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(model);

    let mixer: THREE.AnimationMixer | null = null;
    const actions: LoadedGltfCharacter['actions'] = {};
    const clipNames = gltf.animations.map((c) => c.name);

    if (gltf.animations.length > 0) {
      mixer = new THREE.AnimationMixer(model);
      const findClip = (keywords: string[]) =>
        gltf.animations.find((c) =>
          keywords.some((kw) => c.name.toLowerCase().includes(kw))
        );

      const idleClip = findClip(['idle', 'stand', 'breath']) ?? gltf.animations[0];
      const runClip = findClip(['run', 'walk', 'move', 'jog']);
      const attackClip = findClip(['attack', 'slash', 'swing', 'hit']);

      if (idleClip) {
        actions.idle = mixer.clipAction(idleClip);
        actions.idle.play();
      }
      if (runClip) {
        actions.run = mixer.clipAction(runClip);
      }
      if (attackClip) {
        actions.attack = mixer.clipAction(attackClip);
        actions.attack.loop = THREE.LoopOnce;
        actions.attack.clampWhenFinished = false;
      }
    }

    return { scene: wrapper, mixer, actions, clipNames };
  } finally {
    if (revokeAfter && url) {
      URL.revokeObjectURL(url);
    }
  }
}
