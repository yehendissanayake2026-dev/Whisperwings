import * as THREE from 'three';

export interface MaterialLibrary {
  terrain: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  water: THREE.MeshPhysicalMaterial;
  tunicGreen: THREE.MeshStandardMaterial;
  leatherBrown: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  hairGold: THREE.MeshStandardMaterial;
  steelBlade: THREE.MeshStandardMaterial;
  shieldBlue: THREE.MeshStandardMaterial;
  goldTrim: THREE.MeshStandardMaterial;
  goblinSkin: THREE.MeshStandardMaterial;
  sentinelStone: THREE.MeshStandardMaterial;
  crystalCyan: THREE.MeshPhysicalMaterial;
  crystalGold: THREE.MeshPhysicalMaterial;
  potClay: THREE.MeshStandardMaterial;
  grassBlade: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  heartRed: THREE.MeshStandardMaterial;
  rupeeGreen: THREE.MeshPhysicalMaterial;
  rupeeBlue: THREE.MeshPhysicalMaterial;
  rupeeGold: THREE.MeshPhysicalMaterial;
  swordTrail: THREE.MeshBasicMaterial;
  shadowBlob: THREE.MeshBasicMaterial;
  waterUniforms: { uTime: { value: number } };
  dispose: () => void;
}

function createMeadowTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4f8645';
  ctx.fillRect(0, 0, 512, 512);

  // Organic grass mottling
  for (let i = 0; i < 1800; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 512;
    const y = (Math.sin(i * 78.233) * 19341.123 % 1 + 1) % 1 * 512;
    const r = 4 + (i % 14);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(116, 169, 79, 0.24)' : i % 3 === 1 ? 'rgba(54, 102, 52, 0.24)' : 'rgba(143, 179, 92, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine blades
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 900; i++) {
    const x = ((i * 73) % 512);
    const y = ((i * 139) % 512);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(155, 198, 96, 0.28)' : 'rgba(42, 82, 42, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (i % 5) - 2, y - 7);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStoneTexture(maxAnisotropy: number, baseHex: string, lineHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle mineral speckles
  for (let i = 0; i < 1400; i++) {
    const x = ((i * 97) % 512);
    const y = ((i * 193) % 512);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Carved masonry courses
  ctx.strokeStyle = lineHex;
  ctx.lineWidth = 3;
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();

    const offset = (r % 2) * 64;
    for (let c = 0; c < 4; c++) {
      const x = (c * 128 + offset) % 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6f4729';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 80; i++) {
    const y = i * 3.2;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(42, 22, 10, 0.35)' : 'rgba(145, 96, 56, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(85, y + Math.sin(i) * 4, 170, y - Math.cos(i) * 4, 256, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 12, 8, 0.65)');
  grad.addColorStop(0.55, 'rgba(6, 12, 8, 0.28)');
  grad.addColorStop(1, 'rgba(6, 12, 8, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMaterialLibrary(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl: boolean
): MaterialLibrary {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const meadowTex = createMeadowTexture(maxAniso);
  const stoneTex = createStoneTexture(maxAniso, '#8d9288', 'rgba(45, 50, 44, 0.48)');
  const stoneDarkTex = createStoneTexture(maxAniso, '#4c534c', 'rgba(20, 24, 21, 0.55)');
  const woodTex = createWoodTexture(maxAniso);
  const shadowTex = createContactShadowTexture();
  textures.push(meadowTex, stoneTex, stoneDarkTex, woodTex, shadowTex);

  const track = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const waterUniforms = { uTime: { value: 0 } };

  const water = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#2d899d'),
      roughness: 0.14,
      metalness: 0.05,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.72 : 0.92,
      ior: 1.33,
      thickness: 1.4,
      attenuationColor: new THREE.Color('#195866'),
    })
  );

  water.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.vertexShader =
      `uniform float uTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float wave = sin(position.x * 0.9 + uTime * 2.1) * 0.055 + cos(position.y * 1.15 - uTime * 1.7) * 0.045;
        transformed.z += wave;
        `
      );
  };

  const lib: MaterialLibrary = {
    terrain: track(
      new THREE.MeshStandardMaterial({
        map: meadowTex,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.0,
      })
    ),
    stone: track(
      new THREE.MeshStandardMaterial({
        map: stoneTex,
        roughness: 0.86,
        metalness: 0.04,
      })
    ),
    stoneDark: track(
      new THREE.MeshStandardMaterial({
        map: stoneDarkTex,
        roughness: 0.82,
        metalness: 0.08,
      })
    ),
    wood: track(
      new THREE.MeshStandardMaterial({
        map: woodTex,
        roughness: 0.78,
        metalness: 0.02,
      })
    ),
    water,
    tunicGreen: track(
      new THREE.MeshStandardMaterial({
        color: '#2c7e47',
        roughness: 0.82,
        metalness: 0.02,
      })
    ),
    leatherBrown: track(
      new THREE.MeshStandardMaterial({
        color: '#5a3a22',
        roughness: 0.56,
        metalness: 0.08,
      })
    ),
    skin: track(
      new THREE.MeshStandardMaterial({
        color: '#efc6a0',
        roughness: 0.65,
        metalness: 0.0,
      })
    ),
    hairGold: track(
      new THREE.MeshStandardMaterial({
        color: '#e0b84c',
        roughness: 0.52,
        metalness: 0.12,
      })
    ),
    steelBlade: track(
      new THREE.MeshStandardMaterial({
        color: '#dde6ef',
        roughness: 0.18,
        metalness: 0.92,
      })
    ),
    shieldBlue: track(
      new THREE.MeshStandardMaterial({
        color: '#224c8c',
        roughness: 0.34,
        metalness: 0.52,
      })
    ),
    goldTrim: track(
      new THREE.MeshStandardMaterial({
        color: '#eab949',
        roughness: 0.22,
        metalness: 0.9,
      })
    ),
    goblinSkin: track(
      new THREE.MeshStandardMaterial({
        color: '#9f4434',
        roughness: 0.74,
        metalness: 0.04,
      })
    ),
    sentinelStone: track(
      new THREE.MeshStandardMaterial({
        color: '#58646a',
        roughness: 0.68,
        metalness: 0.24,
      })
    ),
    crystalCyan: track(
      new THREE.MeshPhysicalMaterial({
        color: '#4de4ff',
        emissive: '#1382a3',
        emissiveIntensity: 0.75,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1.0,
        transmission: isSoftwareGl ? 0 : 0.65,
        transparent: true,
        opacity: isSoftwareGl ? 0.84 : 0.96,
      })
    ),
    crystalGold: track(
      new THREE.MeshPhysicalMaterial({
        color: '#ffd966',
        emissive: '#b57b12',
        emissiveIntensity: 0.8,
        roughness: 0.14,
        metalness: 0.2,
        clearcoat: 1.0,
      })
    ),
    potClay: track(
      new THREE.MeshStandardMaterial({
        color: '#b46b42',
        roughness: 0.78,
        metalness: 0.02,
      })
    ),
    grassBlade: track(
      new THREE.MeshStandardMaterial({
        color: '#4f9c42',
        roughness: 0.85,
        metalness: 0.0,
        side: THREE.DoubleSide,
      })
    ),
    foliage: track(
      new THREE.MeshStandardMaterial({
        color: '#3b7d3b',
        roughness: 0.84,
        metalness: 0.0,
      })
    ),
    heartRed: track(
      new THREE.MeshStandardMaterial({
        color: '#e53945',
        emissive: '#6e1018',
        emissiveIntensity: 0.4,
        roughness: 0.24,
        metalness: 0.15,
      })
    ),
    rupeeGreen: track(
      new THREE.MeshPhysicalMaterial({
        color: '#2be06c',
        emissive: '#0c5e2b',
        emissiveIntensity: 0.45,
        roughness: 0.14,
        metalness: 0.15,
        clearcoat: 1.0,
      })
    ),
    rupeeBlue: track(
      new THREE.MeshPhysicalMaterial({
        color: '#35a7ff',
        emissive: '#124c8a',
        emissiveIntensity: 0.5,
        roughness: 0.14,
        metalness: 0.15,
        clearcoat: 1.0,
      })
    ),
    rupeeGold: track(
      new THREE.MeshPhysicalMaterial({
        color: '#ffd447',
        emissive: '#8f620c',
        emissiveIntensity: 0.55,
        roughness: 0.12,
        metalness: 0.25,
        clearcoat: 1.0,
      })
    ),
    swordTrail: track(
      new THREE.MeshBasicMaterial({
        color: '#c9f7ff',
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    shadowBlob: track(
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    ),
    waterUniforms,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };

  return lib;
}
