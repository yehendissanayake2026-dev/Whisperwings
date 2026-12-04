import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createEnemies, createHeroRig, EnemyActor, HeroRig } from './actors';
import { soundEngine } from './audio';
import { createMaterialLibrary, MaterialLibrary } from './materials';
import { loadCustomCharacterModel } from './modelLoader';
import { createParticlePool, ParticlePool } from './particles';
import { GamePhase, HudSnapshot } from './types';
import { createWorld, WorldSystem } from './world';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class ZeldaGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (hud: HudSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private mats: MaterialLibrary;
  private world!: WorldSystem;
  private heroRig!: HeroRig;
  private enemies: EnemyActor[] = [];
  private enemyGroup!: THREE.Group;
  private disposeEnemies: () => void = () => {};
  private particles!: ParticlePool;
  private lockReticle!: THREE.Mesh;

  private clock = new THREE.Clock();
  private frameId = 0;
  private destroyed = false;
  private elapsed = 0;

  // Game State
  private phase: GamePhase = 'title';
  private hp = 12; // 6 full hearts (2 per heart)
  private maxHp = 12;
  private stamina = 100;
  private maxStamina = 100;
  private rupees = 0;
  private shardsCollected = new Set<number>();
  private keys = 0;
  private gateOpen = false;
  private customHeroModelName: string | null = null;
  private customModelStatus: string | null = null;

  // Hero Kinematics & Combat
  private heroX = 0;
  private heroY = 0;
  private heroZ = 22;
  private heroRotY = Math.PI; // facing north (-Z)
  private heroVx = 0;
  private heroVz = 0;
  private invulnTimer = 0;
  private hurtFlashTimer = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;

  // Action State
  private actionState: 'free' | 'attack' | 'spin' | 'dodge' = 'free';
  private actionTimer = 0;
  private comboStep = 0;
  private comboWindow = 0;
  private attackHitIds = new Set<string>();
  private blocking = false;
  private blockStartTime = 0;
  private lockedEnemyId: string | null = null;
  private chargeTimer = 0;

  // Camera Orbit
  private camYaw = 0;
  private camPitch = 0.48;
  private camDist = 9.5;
  private isPointerDown = false;
  private pointerMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // HUD Transient UI
  private dialogueSpeaker: string | null = null;
  private dialogueText: string | null = null;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private hudSyncAccum = 0;

  // Input Maps
  private heldKeys = new Set<string>();
  private attackJustPressed = false;
  private spinJustPressed = false;
  private dodgeJustPressed = false;
  private interactJustPressed = false;
  private lockJustPressed = false;

  constructor(container: HTMLElement, onHudUpdate: (hud: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color('#b6decb');
    this.scene.background = skyColor;
    this.scene.fog = new THREE.FogExp2('#b6decb', 0.0105);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.2,
      260
    );

    // 3-Point Warm/Cool Outdoor Rig
    const hemi = new THREE.HemisphereLight(0xd9f4ff, 0x3b5836, 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xfff1d0, 1.9);
    this.sunLight.position.set(22, 34, 18);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x88d4ff, 0.48);
    rimLight.position.set(-24, 18, -28);
    this.scene.add(rimLight);

    this.mats = createMaterialLibrary(this.renderer, this.isSoftwareGl);
    this.particles = createParticlePool(240);
    this.scene.add(this.particles.mesh);

    // Lock-on Target Reticle
    const retGeo = new THREE.OctahedronGeometry(0.32, 0);
    const retMat = new THREE.MeshBasicMaterial({ color: 0xffe066, wireframe: true });
    this.lockReticle = new THREE.Mesh(retGeo, retMat);
    this.lockReticle.visible = false;
    this.scene.add(this.lockReticle);

    this.heroRig = createHeroRig(this.mats);
    this.scene.add(this.heroRig.root);

    this.buildWorldAndActors();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.emitHud();
    this.startLoop();
  }

  private buildWorldAndActors(): void {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    if (this.enemyGroup) {
      this.scene.remove(this.enemyGroup);
      this.disposeEnemies();
    }

    this.world = createWorld(this.mats, {
      onCollectShard: (idx) => {
        if (this.shardsCollected.has(idx)) return;
        this.shardsCollected.add(idx);
        soundEngine.playFanfare();
        this.particles.emitBurst(this.heroX, this.heroY + 1.5, this.heroZ, 26, 0xffd966, 7.2, 1.3);
        const count = this.shardsCollected.size;
        if (count >= 3) {
          this.gateOpen = true;
          this.world.openSanctumGate();
        } else {
          this.showBanner(`Sacred Sun-Shard Claimed (${count}/3)`);
        }
        this.emitHud();
      },
      onOpenChest: (reward) => {
        soundEngine.playFanfare();
        if (reward === 'heart_container') {
          this.maxHp += 2;
          this.hp = this.maxHp;
          this.showBanner('Found Heart Container — Max Health Increased!');
        } else if (reward === 'rupees') {
          this.showBanner('Opened Treasure Chest!');
        } else if (reward === 'relic') {
          this.phase = 'victory';
          this.heldKeys.clear();
          this.showBanner('Suncrest Relic Claimed!');
        }
        this.emitHud();
      },
      onReadTablet: (speaker, text) => {
        soundEngine.playCrystalSwitch();
        this.dialogueSpeaker = speaker;
        this.dialogueText = text;
        this.emitHud();
      },
      onSwitchHit: () => {
        soundEngine.playCrystalSwitch();
        this.showBanner('Ancient Crystal Activated!');
      },
      onShowBanner: (text) => {
        this.showBanner(text);
      },
    });
    this.scene.add(this.world.group);

    const enemyBundle = createEnemies(this.mats, this.world.getGroundY);
    this.enemies = enemyBundle.enemies;
    this.enemyGroup = enemyBundle.group;
    this.disposeEnemies = enemyBundle.dispose;
    this.scene.add(this.enemyGroup);

    this.heroX = 0;
    this.heroZ = 22;
    this.heroY = this.world.getGroundY(this.heroX, this.heroZ);
    this.heroRotY = Math.PI;
    this.heroVx = 0;
    this.heroVz = 0;
    this.heroRig.root.position.set(this.heroX, this.heroY, this.heroZ);
    this.heroRig.root.rotation.y = this.heroRotY;

    _camLookCurrent.set(this.heroX, this.heroY + 1.3, this.heroZ);
  }

  public startGame(): void {
    if (this.phase === 'victory' || this.phase === 'gameover') {
      this.restartGame();
      return;
    }
    this.phase = 'playing';
    this.dialogueSpeaker = null;
    this.dialogueText = null;
    soundEngine.playCrystalSwitch();
    this.showBanner('Seek the 3 Sacred Sun-Shards across Emerald Valley');
    this.emitHud();
  }

  public restartGame(): void {
    this.hp = 12;
    this.maxHp = 12;
    this.stamina = 100;
    this.rupees = 0;
    this.shardsCollected.clear();
    this.keys = 0;
    this.gateOpen = false;
    this.lockedEnemyId = null;
    this.actionState = 'free';
    this.invulnTimer = 0;
    this.hurtFlashTimer = 0;
    this.dialogueSpeaker = null;
    this.dialogueText = null;
    this.camYaw = 0;
    this.buildWorldAndActors();
    this.phase = 'playing';
    this.showBanner('A New Dawn Rises over Emerald Valley');
    this.emitHud();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.heldKeys.clear();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
    this.emitHud();
  }

  public dismissDialogue(): void {
    this.dialogueSpeaker = null;
    this.dialogueText = null;
    this.emitHud();
  }

  public toggleMute(): void {
    soundEngine.toggleMute();
    this.emitHud();
  }

  public async loadHeroGltf(source: string | File, label?: string): Promise<void> {
    this.customModelStatus = 'Loading 3D model...';
    this.emitHud();
    try {
      const loaded = await loadCustomCharacterModel(source, 1.85);
      this.heroRig.setCustomModel(loaded);
      this.customHeroModelName = label || (typeof source === 'string' ? source.split('/').pop() || 'Custom GLB' : source.name);
      this.customModelStatus = `Active (${loaded.clipNames.length} animations)`;
      soundEngine.playFanfare();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load model';
      this.customModelStatus = `Error: ${msg}`;
    }
    this.emitHud();
  }

  public resetHeroModel(): void {
    this.heroRig.setCustomModel(null);
    this.customHeroModelName = null;
    this.customModelStatus = 'Restored built-in Adventurer model';
    this.emitHud();
  }

  private showBanner(text: string): void {
    this.bannerText = text;
    this.bannerTimer = 3.6;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    // Allow typing in input fields when paused
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;

    const code = e.code;
    if (code === 'Escape') {
      if (this.dialogueText) {
        this.dismissDialogue();
      } else if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startGame();
      return;
    }

    if (this.phase !== 'playing') return;

    if (this.dialogueText && (code === 'KeyE' || code === 'KeyF' || code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.dismissDialogue();
      return;
    }

    if (!this.heldKeys.has(code)) {
      if (code === 'KeyJ') this.attackJustPressed = true;
      if (code === 'KeyK') this.spinJustPressed = true;
      if (code === 'Space') {
        e.preventDefault();
        this.dodgeJustPressed = true;
      }
      if (code === 'KeyE' || code === 'KeyF') this.interactJustPressed = true;
      if (code === 'Tab' || code === 'KeyC') {
        e.preventDefault();
        this.lockJustPressed = true;
      }
    }
    this.heldKeys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private onBlur = () => {
    this.heldKeys.clear();
    this.blocking = false;
    this.isPointerDown = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    if (e.button === 2) {
      this.blocking = true;
      this.blockStartTime = this.elapsed;
      return;
    }
    if (e.button === 0) {
      this.isPointerDown = true;
      this.pointerMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isPointerDown || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    if (Math.hypot(dx, dy) > 3) {
      this.pointerMoved = true;
    }
    this.camYaw -= dx * 0.0055;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.004, 0.22, 1.05);
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      this.blocking = false;
      return;
    }
    if (e.button === 0 && this.isPointerDown) {
      this.isPointerDown = false;
      if (!this.pointerMoved && this.phase === 'playing') {
        if (this.dialogueText) {
          this.dismissDialogue();
        } else {
          this.attackJustPressed = true;
        }
      }
    }
  };

  private onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.005, 5.5, 16);
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private unbindEvents(): void {
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.destroyed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      this.stepSimulation(dt);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    this.elapsed += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.emitHud();
      }
    }

    if (this.phase === 'title') {
      this.world.update(dt, this.elapsed);
      // Cinematic sweeping camera orbit across Emerald Valley
      const angle = this.elapsed * 0.14;
      const camX = Math.sin(angle) * 26;
      const camZ = Math.cos(angle) * 24 + 4;
      this.camera.position.set(camX, 11.5 + Math.sin(this.elapsed * 0.3) * 1.2, camZ);
      this.camera.lookAt(0, 2.2, -6);
      return;
    }

    if (this.phase !== 'playing') {
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.particles.update(dt * 0.3);
      return;
    }

    this.world.update(dt, this.elapsed);
    this.particles.update(dt);
    this.updateHero(dt);
    this.updateEnemies(dt);
    this.updateCamera(dt);

    // Move directional shadow frustum with Hero for crisp shadows across entire valley
    this.sunLight.position.set(this.heroX + 18, this.heroY + 32, this.heroZ + 16);
    this.sunLight.target.position.set(this.heroX, this.heroY, this.heroZ);
    this.sunLight.target.updateMatrixWorld();

    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.08) {
      this.hudSyncAccum = 0;
      this.emitHud();
    }
  }

  private updateHero(dt: number): void {
    // Camera Q/E yaw rotation
    if (this.heldKeys.has('KeyQ')) this.camYaw += 1.9 * dt;
    if (this.heldKeys.has('KeyE') && !this.getNearestInteractable()) {
      // Allow E to only interact when near something; otherwise free
    }

    // Shield block via ShiftLeft/ShiftRight
    const shiftHeld = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
    if (shiftHeld && !this.blocking) {
      this.blocking = true;
      this.blockStartTime = this.elapsed;
    } else if (!shiftHeld && !this.isPointerDown) {
      // keep right click state if active; handled in pointerUp
    }
    // Re-evaluate blocking cleanly from shift key if not using right click
    const isGuarding = this.blocking || shiftHeld;

    // Lock-on toggle
    if (this.lockJustPressed) {
      this.lockJustPressed = false;
      if (this.lockedEnemyId) {
        this.lockedEnemyId = null;
      } else {
        let best: EnemyActor | null = null;
        let bestD = 18;
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const d = Math.hypot(e.x - this.heroX, e.z - this.heroZ);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        this.lockedEnemyId = best ? best.id : null;
      }
    }

    // Validate locked enemy still alive & in range
    let lockedEnemy: EnemyActor | null = null;
    if (this.lockedEnemyId) {
      lockedEnemy = this.enemies.find((e) => e.id === this.lockedEnemyId && e.state !== 'dead') || null;
      if (!lockedEnemy || Math.hypot(lockedEnemy.x - this.heroX, lockedEnemy.z - this.heroZ) > 22) {
        this.lockedEnemyId = null;
        lockedEnemy = null;
      }
    }

    if (lockedEnemy) {
      this.lockReticle.visible = true;
      const hOffset = lockedEnemy.kind === 'boss' ? 4.8 : 2.1;
      this.lockReticle.position.set(lockedEnemy.x, lockedEnemy.y + hOffset, lockedEnemy.z);
      this.lockReticle.rotation.y = this.elapsed * 3.5;
    } else {
      this.lockReticle.visible = false;
    }

    // Interact check
    if (this.interactJustPressed) {
      this.interactJustPressed = false;
      const target = this.getNearestInteractable();
      if (target) {
        target.onInteract();
      }
    }

    // Timers
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.hurtFlashTimer > 0) {
      this.hurtFlashTimer -= dt;
      this.heroRig.setFlash(this.hurtFlashTimer > 0);
    }
    if (this.comboWindow > 0) this.comboWindow -= dt;

    // Hold J for spin attack charge
    if (this.heldKeys.has('KeyJ') && this.actionState === 'free') {
      this.chargeTimer += dt;
      if (this.chargeTimer >= 0.42 && this.stamina >= 28) {
        this.spinJustPressed = true;
        this.chargeTimer = 0;
      }
    } else {
      this.chargeTimer = 0;
    }

    // Stamina regen
    if (this.actionState === 'free') {
      this.stamina = Math.min(this.maxStamina, this.stamina + 26 * dt);
    }

    // Movement Input (WASD + Arrows)
    let moveX = 0;
    let moveZ = 0;
    if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) moveZ -= 1;
    if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown')) moveZ += 1;
    if (this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft')) moveX -= 1;
    if (this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight')) moveX += 1;

    const inputLen = Math.hypot(moveX, moveZ);
    let worldDirX = 0;
    let worldDirZ = 0;
    if (inputLen > 0 && !this.dialogueText) {
      moveX /= inputLen;
      moveZ /= inputLen;
      const cos = Math.cos(this.camYaw);
      const sin = Math.sin(this.camYaw);
      worldDirX = moveX * cos + moveZ * sin;
      worldDirZ = -moveX * sin + moveZ * cos;
    }

    // Edge-triggered Actions
    if (this.dodgeJustPressed && this.actionState === 'free' && this.stamina >= 22 && !this.dialogueText) {
      this.dodgeJustPressed = false;
      this.stamina -= 22;
      this.actionState = 'dodge';
      this.actionTimer = 0.34;
      this.invulnTimer = Math.max(this.invulnTimer, 0.28);
      const dirX = inputLen > 0 ? worldDirX : Math.sin(this.heroRotY);
      const dirZ = inputLen > 0 ? worldDirZ : Math.cos(this.heroRotY);
      this.heroVx = dirX * 14.5;
      this.heroVz = dirZ * 14.5;
      if (inputLen > 0) this.heroRotY = Math.atan2(dirX, dirZ);
      soundEngine.playDodge();
      this.particles.emitBurst(this.heroX, this.heroY + 0.2, this.heroZ, 8, 0xd8d3b8, 3.2, 0.8);
    } else {
      this.dodgeJustPressed = false;
    }

    if (this.spinJustPressed && this.actionState === 'free' && this.stamina >= 28 && !this.dialogueText) {
      this.spinJustPressed = false;
      this.stamina -= 28;
      this.actionState = 'spin';
      this.actionTimer = 0.42;
      this.attackHitIds.clear();
      soundEngine.playSpinAttack();
    } else {
      this.spinJustPressed = false;
    }

    if (this.attackJustPressed && this.actionState === 'free' && !this.dialogueText) {
      this.attackJustPressed = false;
      this.actionState = 'attack';
      this.actionTimer = 0.24;
      this.comboStep = this.comboWindow > 0 ? (this.comboStep + 1) % 3 : 0;
      this.comboWindow = 0.55;
      this.attackHitIds.clear();
      if (lockedEnemy) {
        this.heroRotY = Math.atan2(lockedEnemy.x - this.heroX, lockedEnemy.z - this.heroZ);
      } else if (inputLen > 0) {
        this.heroRotY = Math.atan2(worldDirX, worldDirZ);
      }
      // Slight forward lunge
      this.heroVx = Math.sin(this.heroRotY) * 5.2;
      this.heroVz = Math.cos(this.heroRotY) * 5.2;
      soundEngine.playSwordSwing(this.comboStep);
      this.heroRig.customCharacter?.actions.attack?.reset().play();
    } else {
      this.attackJustPressed = false;
    }

    // Update Hero Velocity & Position
    if (this.actionState === 'free') {
      const speed = isGuarding ? 4.4 : 7.8;
      const targetVx = worldDirX * speed;
      const targetVz = worldDirZ * speed;
      this.heroVx = THREE.MathUtils.damp(this.heroVx, targetVx, 14, dt);
      this.heroVz = THREE.MathUtils.damp(this.heroVz, targetVz, 14, dt);

      if (lockedEnemy) {
        const targetRot = Math.atan2(lockedEnemy.x - this.heroX, lockedEnemy.z - this.heroZ);
        this.heroRotY = lerpAngle(this.heroRotY, targetRot, 14 * dt);
      } else if (inputLen > 0) {
        const targetRot = Math.atan2(worldDirX, worldDirZ);
        this.heroRotY = lerpAngle(this.heroRotY, targetRot, 14 * dt);
      }
    } else {
      this.actionTimer -= dt;
      if (this.actionState === 'attack' || this.actionState === 'spin') {
        this.heroVx *= Math.pow(0.03, dt);
        this.heroVz *= Math.pow(0.03, dt);
        this.performSwordHitChecks(this.actionState === 'spin');
      } else if (this.actionState === 'dodge') {
        this.heroVx *= Math.pow(0.18, dt);
        this.heroVz *= Math.pow(0.18, dt);
      }
      if (this.actionTimer <= 0) {
        this.actionState = 'free';
      }
    }

    const nextPos = this.world.resolveMovement(
      this.heroX + this.heroVx * dt,
      this.heroZ + this.heroVz * dt,
      0.52
    );
    this.heroX = nextPos.x;
    this.heroZ = nextPos.z;
    this.heroY = this.world.getGroundY(this.heroX, this.heroZ);

    // Pickup collection
    for (const pk of this.world.pickups) {
      if (pk.collected || pk.age < 0.15) continue;
      const d = Math.hypot(pk.x - this.heroX, pk.z - this.heroZ);
      if (d < 1.35) {
        pk.collected = true;
        if (pk.kind.startsWith('rupee')) {
          this.rupees += pk.value;
          soundEngine.playRupee();
        } else if (pk.kind === 'heart') {
          this.hp = Math.min(this.maxHp, this.hp + pk.value);
          soundEngine.playHeart();
        } else if (pk.kind === 'heart_container') {
          this.maxHp += pk.value;
          this.hp = this.maxHp;
          soundEngine.playFanfare();
        }
        this.emitHud();
      }
    }

    // Animate Hero Rig
    this.heroRig.root.position.set(this.heroX, this.heroY, this.heroZ);
    this.heroRig.root.rotation.y = this.heroRotY;

    const moveSpeed = Math.hypot(this.heroVx, this.heroVz);
    if (this.heroRig.customCharacter?.mixer) {
      this.heroRig.customCharacter.mixer.update(dt);
      const { idle, run } = this.heroRig.customCharacter.actions;
      if (idle && run) {
        const running = moveSpeed > 0.8;
        run.enabled = true;
        idle.enabled = true;
        run.setEffectiveWeight(running ? 1 : 0);
        idle.setEffectiveWeight(running ? 0 : 1);
        if (running && !run.isRunning()) run.play();
      }
    }

    // Procedural Rig Kinematics
    const trailMat = this.heroRig.swordTrail.material as THREE.MeshBasicMaterial;
    if (this.actionState === 'dodge') {
      const t = 1 - this.actionTimer / 0.34;
      this.heroRig.torso.rotation.x = t * Math.PI * 2;
      this.heroRig.swordTrail.visible = false;
    } else if (this.actionState === 'spin') {
      const t = 1 - this.actionTimer / 0.42;
      this.heroRig.torso.rotation.set(0.25, t * Math.PI * 2, 0);
      this.heroRig.armR.rotation.set(-1.3, 0, -1.4);
      this.heroRig.swordTrail.visible = true;
      this.heroRig.swordTrail.rotation.y = t * Math.PI * 2;
      trailMat.opacity = 0.65 * (1 - t);
    } else if (this.actionState === 'attack') {
      const t = 1 - this.actionTimer / 0.24;
      this.heroRig.torso.rotation.set(0.18, (this.comboStep % 2 === 0 ? 1 : -1) * (t - 0.5) * 1.1, 0);
      const swing = this.comboStep === 1 ? THREE.MathUtils.lerp(-1.4, 1.4, t) : THREE.MathUtils.lerp(1.4, -1.4, t);
      this.heroRig.armR.rotation.set(-1.35, swing, 0.2);
      this.heroRig.swordTrail.visible = true;
      this.heroRig.swordTrail.rotation.y = swing * 0.45;
      trailMat.opacity = 0.72 * Math.sin(t * Math.PI);
    } else {
      this.heroRig.torso.rotation.set(moveSpeed > 1 ? 0.12 : 0, 0, 0);
      this.heroRig.swordTrail.visible = false;
      const stride = moveSpeed > 0.5 ? Math.sin(this.elapsed * 12) * 0.65 : 0;
      this.heroRig.legL.rotation.x = stride;
      this.heroRig.legR.rotation.x = -stride;
      this.heroRig.armR.rotation.set(
        isGuarding ? -0.35 : -stride * 0.45,
        0,
        0.15
      );
      this.heroRig.armL.rotation.set(
        isGuarding ? -1.15 : stride * 0.45,
        isGuarding ? 0.65 : 0,
        isGuarding ? -0.3 : -0.15
      );
    }
  }

  private performSwordHitChecks(isSpin: boolean): void {
    const reach = isSpin ? 3.15 : 2.65;
    const fx = Math.sin(this.heroRotY);
    const fz = Math.cos(this.heroRotY);

    // 1. Destructibles (pots & grass)
    for (const d of this.world.destructibles) {
      if (d.destroyed) continue;
      const dx = d.x - this.heroX;
      const dz = d.z - this.heroZ;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + d.radius) continue;
      if (!isSpin && dist > 0.1) {
        const dot = (dx * fx + dz * fz) / dist;
        if (dot < 0.05) continue;
      }
      d.destroyed = true;
      d.mesh.visible = false;
      d.respawnTimer = 24;
      if (d.kind === 'pot') {
        soundEngine.playPotBreak();
        this.particles.emitBurst(d.x, d.y + 0.4, d.z, 12, 0xb46b42, 4.8, 1.0);
        const r = Math.random();
        if (r < 0.35) this.world.spawnPickup('heart', d.x, d.y + 0.5, d.z, true);
        else if (r < 0.85) this.world.spawnPickup(Math.random() < 0.25 ? 'rupee_blue' : 'rupee_green', d.x, d.y + 0.5, d.z, true);
      } else {
        soundEngine.playGrassCut();
        this.particles.emitBurst(d.x, d.y + 0.35, d.z, 8, 0x55a846, 3.8, 0.8);
        if (Math.random() < 0.28) {
          this.world.spawnPickup(Math.random() < 0.35 ? 'heart' : 'rupee_green', d.x, d.y + 0.4, d.z, true);
        }
      }
    }

    // 2. Crystal Switches
    for (const sw of this.world.crystalSwitches) {
      if (sw.activated) continue;
      const dist = Math.hypot(sw.x - this.heroX, sw.z - this.heroZ);
      if (dist <= reach + sw.radius) {
        sw.onHit();
        this.particles.emitBurst(sw.x, sw.y + 1.1, sw.z, 16, 0xffe066, 5.5, 1.0);
      }
    }

    // 3. Enemies
    const dmg = isSpin ? 2 : this.comboStep === 2 ? 2 : 1;
    for (const e of this.enemies) {
      if (e.state === 'dead' || this.attackHitIds.has(e.id)) continue;
      const dx = e.x - this.heroX;
      const dz = e.z - this.heroZ;
      const dist = Math.hypot(dx, dz);
      if (dist > reach + e.radius) continue;
      if (!isSpin && dist > 0.1) {
        const dot = (dx * fx + dz * fz) / dist;
        if (dot < -0.1) continue;
      }

      this.attackHitIds.add(e.id);

      // Shielded Sentinel frontal block check (spin or stunned bypasses shield!)
      if (e.hasShieldFront && !isSpin && e.state !== 'stunned') {
        const enemyFx = Math.sin(e.rotY);
        const enemyFz = Math.cos(e.rotY);
        const toHeroDot = ((-dx * enemyFx) + (-dz * enemyFz)) / Math.max(dist, 0.01);
        if (toHeroDot > 0.45) {
          soundEngine.playShieldBlock(false);
          this.particles.emitBurst(e.x, e.y + 1.1, e.z, 10, 0x99e9ff, 4.5, 0.8);
          e.vx = (dx / Math.max(dist, 0.1)) * 3.5;
          e.vz = (dz / Math.max(dist, 0.1)) * 3.5;
          continue;
        }
      }

      // Apply Damage!
      e.hp -= dmg;
      e.hitFlashTimer = 0.14;
      this.hitstopTimer = isSpin || this.comboStep === 2 ? 0.055 : 0.035;
      this.shakeIntensity = isSpin ? 0.28 : 0.16;
      soundEngine.playEnemyHit(isSpin || dmg > 1);
      this.particles.emitBurst(e.x, e.y + 1.1, e.z, 14, 0xffd269, 6.0, 1.0);

      if (e.kind !== 'boss') {
        const kb = isSpin ? 11 : 7.5;
        e.vx = (dx / Math.max(dist, 0.1)) * kb;
        e.vz = (dz / Math.max(dist, 0.1)) * kb;
      }

      if (e.hp <= 0) {
        e.state = 'dead';
        e.telegraphRing.visible = false;
        if (e.shockwaveMesh) e.shockwaveMesh.visible = false;
        e.group.visible = false;
        this.particles.emitBurst(e.x, e.y + 1.2, e.z, 28, e.kind === 'boss' ? 0xffc845 : 0xff7b54, 7.5, 1.3);
        if (this.lockedEnemyId === e.id) this.lockedEnemyId = null;

        if (e.kind === 'boss') {
          this.world.revealRelicChest();
          soundEngine.playFanfare();
        } else {
          this.world.spawnPickup(e.kind === 'sentinel' ? 'rupee_gold' : 'rupee_blue', e.x, e.y + 0.8, e.z, true);
          if (Math.random() < 0.6) this.world.spawnPickup('heart', e.x + 0.4, e.y + 0.8, e.z, true);
        }
        this.emitHud();
      }
    }
  }

  private updateEnemies(dt: number): void {
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer -= dt;
        if (e.hitFlashTimer > 0) {
          e.flashMaterial.emissive.setHex(0xffffff);
          e.flashMaterial.emissiveIntensity = 0.8;
        } else {
          e.flashMaterial.emissive.setHex(0x000000);
          e.flashMaterial.emissiveIntensity = 0;
        }
      }

      const dx = this.heroX - e.x;
      const dz = this.heroZ - e.z;
      const dist = Math.hypot(dx, dz);
      const aggroRange = e.kind === 'boss' ? 18 : 12.5;
      const attackRange = e.kind === 'boss' ? 3.8 : e.kind === 'sentinel' ? 2.4 : 2.0;

      // Boss Shockwave expansion
      if (e.shockwaveActive && e.shockwaveMesh) {
        e.shockwaveRadius += dt * 11.5;
        const scale = e.shockwaveRadius;
        e.shockwaveMesh.scale.setScalar(scale);
        const ringDist = Math.hypot(this.heroX - e.x, this.heroZ - e.z);
        if (!e.shockwaveHitPlayer && Math.abs(ringDist - e.shockwaveRadius) < 1.15) {
          e.shockwaveHitPlayer = true;
          this.damagePlayer(2, e.x, e.z, false);
        }
        if (e.shockwaveRadius > 13) {
          e.shockwaveActive = false;
          e.shockwaveMesh.visible = false;
        }
      }

      // State Machine
      if (e.state === 'stunned') {
        e.stateTimer -= dt;
        e.bodyGroup.rotation.z = Math.sin(this.elapsed * 22) * 0.14;
        if (e.stateTimer <= 0) {
          e.bodyGroup.rotation.z = 0;
          e.state = 'chase';
        }
      } else if (e.state === 'idle') {
        e.armR.rotation.x = Math.sin(this.elapsed * 2) * 0.08;
        if (dist < aggroRange && (e.kind !== 'boss' || this.heroZ < -24.5)) {
          e.state = 'chase';
        }
      } else if (e.state === 'chase') {
        if (dist > aggroRange * 1.45 && e.kind !== 'boss') {
          e.state = 'idle';
        } else {
          e.rotY = lerpAngle(e.rotY, Math.atan2(dx, dz), 7 * dt);
          const spd = e.kind === 'boss' ? 3.2 : e.kind === 'sentinel' ? 3.1 : 4.2;
          if (dist > attackRange * 0.88) {
            e.vx = THREE.MathUtils.damp(e.vx, (dx / Math.max(dist, 0.1)) * spd, 8, dt);
            e.vz = THREE.MathUtils.damp(e.vz, (dz / Math.max(dist, 0.1)) * spd, 8, dt);
          } else {
            e.state = 'windup';
            e.stateTimer = e.kind === 'boss' ? 0.95 : e.kind === 'sentinel' ? 0.65 : 0.5;
            e.attackPattern = e.kind === 'boss' && Math.random() < 0.55 ? 'slam' : 'cleave';
            e.telegraphRing.visible = true;
          }
        }
      } else if (e.state === 'windup') {
        e.vx *= Math.pow(0.05, dt);
        e.vz *= Math.pow(0.05, dt);
        e.rotY = lerpAngle(e.rotY, Math.atan2(dx, dz), 5 * dt);
        e.stateTimer -= dt;
        // Raise arm(s) as clear windup telegraph
        e.armR.rotation.x = -2.2;
        if (e.kind === 'boss' && e.attackPattern === 'slam') {
          e.armL.rotation.x = -2.2;
        }
        if (e.stateTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.25;
          e.telegraphRing.visible = false;
          if (e.kind === 'boss' && e.attackPattern === 'slam') {
            soundEngine.playBossSlam();
            this.shakeIntensity = 0.42;
            e.shockwaveActive = true;
            e.shockwaveHitPlayer = false;
            e.shockwaveRadius = 1.2;
            if (e.shockwaveMesh) {
              e.shockwaveMesh.visible = true;
              e.shockwaveMesh.scale.setScalar(1.2);
            }
            this.particles.emitBurst(e.x, e.y + 0.5, e.z, 22, 0xffb347, 7.5, 1.3);
          } else {
            // Melee hit check
            e.armR.rotation.x = 0.85;
            if (dist <= attackRange + 0.65) {
              const parried = this.damagePlayer(e.kind === 'goblin' ? 1 : 2, e.x, e.z, true);
              if (parried) {
                e.state = 'stunned';
                e.stateTimer = 1.4;
              }
            }
          }
        }
      } else if (e.state === 'attack') {
        e.stateTimer -= dt;
        e.armR.rotation.x = THREE.MathUtils.lerp(e.armR.rotation.x, 0.9, 14 * dt);
        if (e.kind === 'boss') e.armL.rotation.x = THREE.MathUtils.lerp(e.armL.rotation.x, 0.9, 14 * dt);
        if (e.stateTimer <= 0) {
          e.state = 'recover';
          e.stateTimer = e.kind === 'boss' ? 1.1 : 0.65;
        }
      } else if (e.state === 'recover') {
        e.armR.rotation.x = THREE.MathUtils.lerp(e.armR.rotation.x, 0, 8 * dt);
        e.armL.rotation.x = THREE.MathUtils.lerp(e.armL.rotation.x, 0, 8 * dt);
        e.stateTimer -= dt;
        if (e.stateTimer <= 0) {
          e.state = 'chase';
        }
      }

      // Apply knockback decay & resolve world collisions
      e.vx *= Math.pow(0.15, dt);
      e.vz *= Math.pow(0.15, dt);
      const next = this.world.resolveMovement(e.x + e.vx * dt, e.z + e.vz * dt, e.radius);
      e.x = next.x;
      e.z = next.z;
      e.y = this.world.getGroundY(e.x, e.z);
      e.group.position.set(e.x, e.y, e.z);
      e.group.rotation.y = e.rotY;

      if (e.coreMesh) {
        e.coreMesh.rotation.y = this.elapsed * 2.5;
      }
    }
  }

  private damagePlayer(amount: number, srcX: number, srcZ: number, blockable: boolean): boolean {
    if (this.invulnTimer > 0 || this.phase !== 'playing') return false;

    const dx = srcX - this.heroX;
    const dz = srcZ - this.heroZ;
    const dist = Math.max(Math.hypot(dx, dz), 0.01);
    const fx = Math.sin(this.heroRotY);
    const fz = Math.cos(this.heroRotY);
    const facingDot = (dx * fx + dz * fz) / dist;

    const shiftHeld = this.heldKeys.has('ShiftLeft') || this.heldKeys.has('ShiftRight');
    if (blockable && (this.blocking || shiftHeld) && facingDot > 0.25) {
      const isParry = this.elapsed - this.blockStartTime < 0.28;
      soundEngine.playShieldBlock(isParry);
      this.particles.emitBurst(
        this.heroX + fx * 0.6,
        this.heroY + 1.1,
        this.heroZ + fz * 0.6,
        14,
        isParry ? 0xffe066 : 0x74d8ff,
        5.5,
        0.9
      );
      this.heroVx = -(dx / dist) * 5;
      this.heroVz = -(dz / dist) * 5;
      return isParry;
    }

    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.85;
    this.hurtFlashTimer = 0.22;
    this.shakeIntensity = 0.34;
    this.heroVx = -(dx / dist) * 9.5;
    this.heroVz = -(dz / dist) * 9.5;
    soundEngine.playPlayerHurt();
    this.particles.emitBurst(this.heroX, this.heroY + 1.0, this.heroZ, 12, 0xff4949, 5.2, 0.9);

    if (this.hp <= 0) {
      this.phase = 'gameover';
      this.heldKeys.clear();
    }
    this.emitHud();
    return false;
  }

  private updateCamera(dt: number): void {
    const locked = this.lockedEnemyId
      ? this.enemies.find((e) => e.id === this.lockedEnemyId && e.state !== 'dead')
      : null;

    if (locked) {
      const targetYaw = Math.atan2(this.heroX - locked.x, this.heroZ - locked.z);
      this.camYaw = lerpAngle(this.camYaw, targetYaw, 6 * dt);
    }

    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist + 1.6;
    const desiredX = this.heroX + Math.sin(this.camYaw) * horiz;
    const desiredZ = this.heroZ + Math.cos(this.camYaw) * horiz;
    const minGround = this.world.getGroundY(desiredX, desiredZ) + 1.4;
    const desiredY = Math.max(this.heroY + vert, minGround);

    _camTargetPos.set(desiredX, desiredY, desiredZ);
    this.camera.position.lerp(_camTargetPos, 1 - Math.exp(-9 * dt));

    if (this.shakeIntensity > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.02, dt);
    }

    if (locked) {
      _camTargetLook.set(
        THREE.MathUtils.lerp(this.heroX, locked.x, 0.35),
        THREE.MathUtils.lerp(this.heroY + 1.35, locked.y + 1.5, 0.35),
        THREE.MathUtils.lerp(this.heroZ, locked.z, 0.35)
      );
    } else {
      _camTargetLook.set(this.heroX, this.heroY + 1.45, this.heroZ);
    }
    _camLookCurrent.lerp(_camTargetLook, 1 - Math.exp(-11 * dt));
    this.camera.lookAt(_camLookCurrent);
  }

  private getNearestInteractable() {
    let best = null;
    let bestD = Infinity;
    for (const item of this.world.interactables) {
      if (item.activated) continue;
      const d = Math.hypot(item.x - this.heroX, item.z - this.heroZ);
      if (d <= item.radius && d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  private emitHud(): void {
    const nearest = this.phase === 'playing' ? this.getNearestInteractable() : null;
    const locked = this.lockedEnemyId
      ? this.enemies.find((e) => e.id === this.lockedEnemyId && e.state !== 'dead')
      : null;
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.state !== 'dead');
    const inBossFight = Boolean(boss && this.gateOpen && this.heroZ < -22);

    this.onHudUpdate({
      phase: this.phase,
      hp: this.hp,
      maxHp: this.maxHp,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      rupees: this.rupees,
      shards: this.shardsCollected.size,
      totalShards: 3,
      keys: this.keys,
      gateOpen: this.gateOpen,
      lockedTargetName: locked ? locked.name : null,
      interactPrompt: nearest ? nearest.label : null,
      dialogueSpeaker: this.dialogueSpeaker,
      dialogueText: this.dialogueText,
      bannerText: this.bannerText,
      bossName: inBossFight && boss ? boss.name : null,
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: boss ? boss.maxHp : 18,
      regionName: this.world.getRegionName(this.heroX, this.heroZ),
      customHeroModelName: this.customHeroModelName,
      customModelStatus: this.customModelStatus,
      muted: soundEngine.isMuted(),
    });
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.world.dispose();
    this.heroRig.dispose();
    this.disposeEnemies();
    this.particles.dispose();
    this.mats.dispose();
    this.lockReticle.geometry.dispose();
    (this.lockReticle.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}
