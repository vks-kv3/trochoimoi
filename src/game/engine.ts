import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  applyTruckUpgradesAndSkin,
  buildBoulderInstanced,
  buildBuildingModel,
  buildClockTower,
  buildCocoaPickup,
  buildFrozenPond,
  buildGoldenDrift,
  buildLampPost,
  buildMountainRing,
  buildPineInstanced,
  buildSnowman,
  buildTruckModel,
  LampRig,
  SnowmanRig,
  TruckRig,
} from './models';
import { SoundEngine } from './sound';
import { createProceduralTextures, ProceduralTextures } from './textures';
import {
  baseSnowDepthAt,
  buildObstacles,
  BUILDINGS,
  createTownRoadTexture,
  GARAGE_BAY,
  generateBoulders,
  generateTrees,
  getRoadSpawnPoints,
  isOnRoad,
  LAMP_POSTS,
  RectObstacle,
  SNOW_GRID_RES,
  SNOWMEN,
  WORLD_HALF,
  WORLD_SIZE,
} from './townLayout';
import {
  FloatingPopup,
  GameMode,
  getShiftConfig,
  getSkinById,
  HudSnapshot,
  loadSave,
  MinimapEntity,
  SaveData,
  ShiftConfig,
  SKINS,
  UpgradeKey,
  UPGRADES,
  writeSave,
} from './types';

interface GoldenDriftItem {
  x: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface CocoaItem {
  x: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

interface IcePatchItem {
  x: number;
  z: number;
  radius: number;
  mesh: THREE.Mesh;
}

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
}

// Pre-allocated scratch math helpers (zero GC inside tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _lookCurrent = new THREE.Vector3();

export class SnowPlowEngine {
  private container: HTMLElement;
  private onHud: (snap: HudSnapshot) => void;
  private onPopup: (popup: FloatingPopup) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private roadTex: THREE.CanvasTexture;
  private sound: SoundEngine;

  // Dynamic snow blanket layer
  private snowAlphaCanvas: HTMLCanvasElement;
  private snowAlphaCtx: CanvasRenderingContext2D;
  private snowAlphaTex: THREE.CanvasTexture;
  private snowDirty = false;
  private snowUploadTimer = 0;
  private snowGrid = new Float32Array(SNOW_GRID_RES * SNOW_GRID_RES);
  private snowInitGrid = new Float32Array(SNOW_GRID_RES * SNOW_GRID_RES);
  private roadMask = new Uint8Array(SNOW_GRID_RES * SNOW_GRID_RES);
  private totalRoadSnow = 1;
  private remainingRoadSnow = 1;
  private snowMapVersion = 0;

  // World actors
  private truck: TruckRig;
  private obstacles: RectObstacle[];
  private lamps: LampRig[] = [];
  private snowmen: SnowmanRig[] = [];
  private chimneyPositions: THREE.Vector3[] = [];
  private garageRing: THREE.Mesh;
  private dynamicGroup = new THREE.Group();
  private goldenDrifts: GoldenDriftItem[] = [];
  private cocoaItems: CocoaItem[] = [];
  private icePatches: IcePatchItem[] = [];

  // Pooled dynamic particles (snow spray, sparkles, smoke, confetti)
  private readonly MAX_PARTICLES = 360;
  private particles: ParticleSlot[] = [];
  private pPositions: Float32Array;
  private pColors: Float32Array;
  private pGeo: THREE.BufferGeometry;
  private pCursor = 0;

  // Ambient falling snowflakes
  private readonly SNOWFLAKE_COUNT = 220;
  private flakePositions: Float32Array;
  private flakeSpeeds: Float32Array;
  private flakeGeo: THREE.BufferGeometry;

  // Game state & save
  private save: SaveData;
  private mode: GameMode = 'title';
  private shopReturnMode: GameMode = 'playing';
  private shiftCfg: ShiftConfig;
  private timeLeft = 120;
  private shiftCoins = 0;
  private score = 0;
  private bestComboRun = 1;
  private clearedPct = 0;
  private targetReached = false;
  private lastSummary: HudSnapshot['lastSummary'] = null;
  private hitstopTimer = 0;
  private shakeMag = 0;
  private elapsed = 0;
  private titleOrbitAngle = 0.72;
  private smokeTimer = 0;
  private exhaustTimer = 0;
  private hudEmitTimer = 0;
  private popupSeq = 1;

  // Truck physics state
  private tx = 0;
  private tz = 6.2;
  private heading = Math.PI * 0.5; // +X around the central plaza clockwise
  private vx = 0;
  private vz = 0;
  private wheelSpin = 0;
  private steerAngle = 0;
  private visualRoll = 0;
  private visualPitch = 0;
  private visualSquash = 0;
  private isDrifting = false;
  private driftDuration = 0;
  private boostCharge = 0;
  private boostTimer = 0;
  private hornCooldown = 0;
  private plowRateSmooth = 0;
  private driftSmooth = 0;

  // Combo state
  private comboCount = 0;
  private comboMult = 1;
  private comboBank = 0;
  private comboTimer = 0;
  private comboMaxTime = 2.6;
  private coinAccum = 0;

  // Input state (keyboard + touch)
  private held = new Set<string>();
  private touchControls = { throttle: 0, steer: 0, drift: false };

  // Loop & lifecycle
  private frameId = 0;
  private lastTime = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onHud: (snap: HudSnapshot) => void,
    onPopup: (popup: FloatingPopup) => void,
  ) {
    this.container = container;
    this.onHud = onHud;
    this.onPopup = onPopup;

    this.save = loadSave();
    this.shiftCfg = getShiftConfig(1);
    this.sound = new SoundEngine(this.save.muted);

    // 1. Software WebGL detection from GPU renderer string (never UA)
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer setup
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // 3. Scene, Atmosphere, Fog & RoomEnvironment
    this.scene = new THREE.Scene();
    const skyColor = 0xcce0f3;
    this.scene.background = new THREE.Color(skyColor);
    this.scene.fog = new THREE.FogExp2(skyColor, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Camera (isometric-feeling narrow FOV 3/4 diorama view)
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(32, aspect, 0.5, 220);
    this.camera.position.set(22, 26, 22);
    this.camera.lookAt(0, 1.2, 0);

    // 5. Balanced warm/cool outdoor studio rig
    const hemi = new THREE.HemisphereLight(0xaad2f6, 0x8ea0b5, 0.9);
    hemi.position.set(0, 50, 0);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff0d4, 2.1);
    sun.position.set(26, 36, 18);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -30;
    sun.shadow.camera.right = 30;
    sun.shadow.camera.top = 30;
    sun.shadow.camera.bottom = -30;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 96;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0xffd2a4, 0.55);
    rim.position.set(-24, 16, -22);
    this.scene.add(rim);

    // 6. Procedural Textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.roadTex = createTownRoadTexture(maxAniso);

    // 7. Ground & Extended Alpine Valley Skirt (no floating box void!)
    const skirtGeo = new THREE.PlaneGeometry(200, 200);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowAlbedo,
      color: 0xe6eff8,
      roughness: 0.92,
      metalness: 0.0,
    });
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.y = -0.03;
    skirt.receiveShadow = true;
    this.scene.add(skirt);

    // Playable town ground with cobblestone roads
    const townGroundGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE);
    townGroundGeo.rotateX(-Math.PI / 2);
    const townGroundMat = new THREE.MeshStandardMaterial({
      map: this.roadTex,
      roughness: 0.86,
      metalness: 0.04,
    });
    const townGround = new THREE.Mesh(townGroundGeo, townGroundMat);
    townGround.position.y = 0;
    townGround.receiveShadow = true;
    this.scene.add(townGround);

    // 8. Dynamic Snow Blanket Canvas (smooth curving plow tracks!)
    this.snowAlphaCanvas = document.createElement('canvas');
    this.snowAlphaCanvas.width = 256;
    this.snowAlphaCanvas.height = 256;
    this.snowAlphaCtx = this.snowAlphaCanvas.getContext('2d')!;
    this.snowAlphaTex = new THREE.CanvasTexture(this.snowAlphaCanvas);
    this.snowAlphaTex.wrapS = THREE.ClampToEdgeWrapping;
    this.snowAlphaTex.wrapT = THREE.ClampToEdgeWrapping;
    this.snowAlphaTex.needsUpdate = true;

    const snowBlanketGeo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 1, 1);
    snowBlanketGeo.rotateX(-Math.PI / 2);
    const snowBlanketMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowAlbedo,
      bumpMap: this.textures.snowBump,
      bumpScale: 0.06,
      alphaMap: this.snowAlphaTex,
      color: 0xf7fbff,
      roughness: 0.84,
      metalness: 0.0,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const snowBlanket = new THREE.Mesh(snowBlanketGeo, snowBlanketMat);
    snowBlanket.position.y = 0.055;
    snowBlanket.receiveShadow = true;
    this.scene.add(snowBlanket);

    // 9. Build town structures, clocktower, lamps, snowmen, pond, pines, boulders & mountains
    this.obstacles = buildObstacles();
    this.scene.add(buildClockTower(this.textures));
    this.scene.add(buildFrozenPond(this.textures));
    this.scene.add(buildMountainRing());
    this.scene.add(buildPineInstanced(generateTrees()));
    this.scene.add(buildBoulderInstanced(generateBoulders()));

    for (const b of BUILDINGS) {
      const rig = buildBuildingModel(b, this.textures);
      this.scene.add(rig.group);
      if (rig.chimneyWorldPos) this.chimneyPositions.push(rig.chimneyWorldPos);
    }

    for (const lp of LAMP_POSTS) {
      const rig = buildLampPost(lp);
      this.lamps.push(rig);
      this.scene.add(rig.group);
    }

    for (const sm of SNOWMEN) {
      const rig = buildSnowman(sm, this.textures);
      this.snowmen.push(rig);
      this.scene.add(rig.group);
    }

    // Glowing golden workshop garage bay ring
    const ringGeo = new THREE.RingGeometry(2.15, 2.5, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.garageRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf5b83a, transparent: true, opacity: 0.72, depthWrite: false }),
    );
    this.garageRing.position.set(GARAGE_BAY.x, 0.08, GARAGE_BAY.z);
    this.scene.add(this.garageRing);

    this.scene.add(this.dynamicGroup);

    // 10. Hero Snow Plow Truck
    this.truck = buildTruckModel(this.textures, getSkinById(this.save.selectedSkin));
    applyTruckUpgradesAndSkin(this.truck, this.save.upgrades.blade, getSkinById(this.save.selectedSkin));
    this.scene.add(this.truck.root);

    // 11. Pooled Particle System
    this.pPositions = new Float32Array(this.MAX_PARTICLES * 3);
    this.pColors = new Float32Array(this.MAX_PARTICLES * 3);
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particles.push({
        active: false, life: 0, maxLife: 1, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, gravity: 9,
      });
      this.pPositions[i * 3 + 1] = -50;
    }
    this.pGeo = new THREE.BufferGeometry();
    this.pGeo.setAttribute('position', new THREE.BufferAttribute(this.pPositions, 3));
    this.pGeo.setAttribute('color', new THREE.BufferAttribute(this.pColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.62,
      map: this.textures.particleSoft,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const pPoints = new THREE.Points(this.pGeo, pMat);
    pPoints.frustumCulled = false;
    this.scene.add(pPoints);

    // 12. Ambient falling snowflakes
    this.flakePositions = new Float32Array(this.SNOWFLAKE_COUNT * 3);
    this.flakeSpeeds = new Float32Array(this.SNOWFLAKE_COUNT);
    for (let i = 0; i < this.SNOWFLAKE_COUNT; i++) {
      this.flakePositions[i * 3] = (Math.random() - 0.5) * 62;
      this.flakePositions[i * 3 + 1] = Math.random() * 24;
      this.flakePositions[i * 3 + 2] = (Math.random() - 0.5) * 62;
      this.flakeSpeeds[i] = 1.6 + Math.random() * 1.8;
    }
    this.flakeGeo = new THREE.BufferGeometry();
    this.flakeGeo.setAttribute('position', new THREE.BufferAttribute(this.flakePositions, 3));
    const flakeMat = new THREE.PointsMaterial({
      size: 0.34,
      map: this.textures.particleSoft,
      color: 0xffffff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const flakes = new THREE.Points(this.flakeGeo, flakeMat);
    flakes.frustumCulled = false;
    this.scene.add(flakes);

    // Build road mask & initial snowy village for title screen
    this.buildRoadMask();
    this.setupShift(1, false);
    this.syncTruckTransform();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);

    this.lastTime = performance.now();
    this.emitHud(true);
    this.scheduleNextFrame();
  }

  private buildRoadMask(): void {
    this.roadMask.fill(0);
    for (let gz = 0; gz < SNOW_GRID_RES; gz++) {
      const wz = -WORLD_HALF + ((gz + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
      for (let gx = 0; gx < SNOW_GRID_RES; gx++) {
        const wx = -WORLD_HALF + ((gx + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
        if (isOnRoad(wx, wz)) {
          this.roadMask[gz * SNOW_GRID_RES + gx] = 1;
        }
      }
    }
  }

  private clearDynamicItems(): void {
    while (this.dynamicGroup.children.length > 0) {
      const c = this.dynamicGroup.children[0];
      this.dynamicGroup.remove(c);
    }
    this.goldenDrifts = [];
    this.cocoaItems = [];
    this.icePatches = [];
  }

  private setupShift(shiftNum: number, enterPlaying: boolean): void {
    this.shiftCfg = getShiftConfig(shiftNum);
    this.timeLeft = this.shiftCfg.durationSec;
    this.shiftCoins = 0;
    this.bestComboRun = 1;
    this.clearedPct = 0;
    this.targetReached = false;
    this.lastSummary = null;
    this.comboCount = 0;
    this.comboMult = 1;
    this.comboBank = 0;
    this.comboTimer = 0;
    this.coinAccum = 0;
    this.boostCharge = 0;
    this.boostTimer = 0;
    this.driftDuration = 0;
    this.isDrifting = false;

    // Reset truck nicely at south plaza curve looking east
    this.tx = 0;
    this.tz = 6.2;
    this.heading = Math.PI * 0.5;
    this.vx = 0;
    this.vz = 0;
    this.visualRoll = 0;
    this.visualPitch = 0;
    this.visualSquash = 0;
    this.syncTruckTransform();

    // Refill snow grid & smooth canvas alpha mask
    this.totalRoadSnow = 0;
    const ctx = this.snowAlphaCtx;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);

    for (let gz = 0; gz < SNOW_GRID_RES; gz++) {
      const wz = -WORLD_HALF + ((gz + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
      for (let gx = 0; gx < SNOW_GRID_RES; gx++) {
        const idx = gz * SNOW_GRID_RES + gx;
        if (this.roadMask[idx] === 1) {
          const wx = -WORLD_HALF + ((gx + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
          const depth = baseSnowDepthAt(wx, wz) * this.shiftCfg.snowDepthMult;
          this.snowGrid[idx] = depth;
          this.snowInitGrid[idx] = depth;
          this.totalRoadSnow += depth;

          // Paint snow onto alpha canvas
          const px = ((gx + 0.5) / SNOW_GRID_RES) * 256;
          const py = ((gz + 0.5) / SNOW_GRID_RES) * 256;
          const shade = Math.min(255, Math.round(212 + Math.min(1, depth) * 43));
          ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
          ctx.beginPath();
          ctx.arc(px, py, 3.05, 0, Math.PI * 2);
          ctx.fill();
        } else {
          this.snowGrid[idx] = 0;
          this.snowInitGrid[idx] = 0;
        }
      }
    }
    this.remainingRoadSnow = this.totalRoadSnow;
    this.snowAlphaTex.needsUpdate = true;
    this.snowDirty = false;
    this.snowMapVersion++;

    // Reset lamp boosts
    for (const lamp of this.lamps) {
      lamp.litBoost = 0;
      lamp.bulbMat.emissiveIntensity = 1.4;
      (lamp.glowDisc.material as THREE.MeshBasicMaterial).opacity = 0.14;
    }

    // Spawn golden drifts, cocoa thermoses & icy road patches
    this.clearDynamicItems();
    const seedBase = shiftNum * 7919 + 131;
    const goldPts = getRoadSpawnPoints(this.shiftCfg.goldenDrifts, seedBase, 6.2);
    for (const pt of goldPts) {
      const mesh = buildGoldenDrift();
      mesh.position.set(pt.x, 0, pt.z);
      this.dynamicGroup.add(mesh);
      this.goldenDrifts.push({ x: pt.x, z: pt.z, mesh, collected: false });
    }

    const cocoaPts = getRoadSpawnPoints(this.shiftCfg.cocoaCount, seedBase + 557, 9.5);
    for (const pt of cocoaPts) {
      const mesh = buildCocoaPickup();
      mesh.position.set(pt.x, 0, pt.z);
      this.dynamicGroup.add(mesh);
      this.cocoaItems.push({ x: pt.x, z: pt.z, mesh, collected: false });
    }

    const icePts = getRoadSpawnPoints(this.shiftCfg.icePatches, seedBase + 1901, 8.8);
    const iceMat = new THREE.MeshStandardMaterial({
      map: this.textures.iceSurface,
      color: 0x9ed9f0,
      roughness: 0.1,
      metalness: 0.15,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (const pt of icePts) {
      const radius = 2.6 + ((Math.abs(Math.sin(pt.x + pt.z)) * 1.1));
      const geo = new THREE.CircleGeometry(radius, 20);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, iceMat);
      mesh.position.set(pt.x, 0.07, pt.z);
      this.dynamicGroup.add(mesh);
      this.icePatches.push({ x: pt.x, z: pt.z, radius, mesh });
    }

    if (enterPlaying) {
      this.mode = 'playing';
      this.sound.unlock();
      // Gentle welcome sweep right under starting parked truck
      this.clearSnowAt(this.tx, this.tz, 1.35, 0, false);
    }
    this.emitHud(true);
  }

  // ---- Public API called by React shell ----
  public startGame(): void {
    this.sound.unlock();
    this.score = 0;
    this.setupShift(1, true);
  }

  public startNextShift(): void {
    this.sound.unlock();
    this.setupShift(this.shiftCfg.shift + 1, true);
  }

  public retryShift(): void {
    this.sound.unlock();
    this.setupShift(this.shiftCfg.shift, true);
  }

  public finishShiftEarly(): void {
    if (!this.targetReached || this.mode !== 'playing') return;
    this.completeShift(true);
  }

  public setMode(newMode: GameMode): void {
    if (newMode === 'shop' && this.mode !== 'shop') {
      this.shopReturnMode = this.mode;
    }
    if (newMode === 'playing') this.sound.unlock();
    this.mode = newMode;
    this.held.clear();
    if (newMode !== 'playing') {
      this.sound.updateLoops(false, 0, 0, 0, false);
    }
    this.emitHud(true);
  }

  public closeShop(): void {
    const dest = this.shopReturnMode === 'shop' ? 'playing' : this.shopReturnMode;
    this.setMode(dest);
  }

  public toggleShop(): void {
    this.sound.unlock();
    if (this.mode === 'shop') {
      this.closeShop();
    } else {
      if (this.mode === 'playing') {
        this.cashOutCombo(false);
      }
      this.shopReturnMode = this.mode;
      this.mode = 'shop';
      this.held.clear();
      this.sound.updateLoops(false, 0, 0, 0, false);
      this.emitHud(true);
    }
  }

  public toggleMute(): void {
    this.sound.unlock();
    const next = !this.sound.isMuted();
    this.sound.setMuted(next);
    this.save.muted = next;
    writeSave(this.save);
    this.emitHud(true);
  }

  public honk(): void {
    this.sound.unlock();
    if (this.hornCooldown > 0) return;
    this.hornCooldown = 0.55;
    this.sound.playHorn();
    this.visualSquash = 0.12;

    // Make nearby snowmen do a joyful hop!
    for (const sm of this.snowmen) {
      if (Math.hypot(sm.x - this.tx, sm.z - this.tz) < 15) {
        sm.jumpVel = 5.4;
        sm.squash = 0.25;
      }
    }
    this.spawnBurst(this.tx, 2.4, this.tz, 6, 1.0, 0.92, 0.72, 3.2, 4.0);
  }

  public resetTruckPosition(): void {
    this.tx = 0;
    this.tz = 6.2;
    this.heading = Math.PI * 0.5;
    this.vx = 0;
    this.vz = 0;
    this.spawnPopupAtWorld(this.tx, 2.4, this.tz, 'Reset!', '#ffffff');
  }

  public buyUpgrade(key: UpgradeKey): boolean {
    this.sound.unlock();
    const def = UPGRADES.find((u) => u.key === key);
    if (!def) return false;
    const lv = this.save.upgrades[key];
    if (lv >= def.maxLevel) return false;
    const cost = def.costs[lv];
    if (this.save.coins < cost) return false;

    this.save.coins -= cost;
    this.save.upgrades[key] = lv + 1;
    writeSave(this.save);
    applyTruckUpgradesAndSkin(this.truck, this.save.upgrades.blade, getSkinById(this.save.selectedSkin));
    this.sound.playShopBuy();
    this.spawnBurst(this.tx, 1.2, this.tz, 14, 1.0, 0.84, 0.35, 4.5, 5.5);
    this.emitHud(true);
    return true;
  }

  public selectOrBuySkin(skinId: string): boolean {
    this.sound.unlock();
    const skin = SKINS.find((s) => s.id === skinId);
    if (!skin) return false;
    if (!this.save.unlockedSkins.includes(skinId)) {
      if (this.save.coins < skin.cost) return false;
      this.save.coins -= skin.cost;
      this.save.unlockedSkins.push(skinId);
      this.sound.playShopBuy();
    } else {
      this.sound.playLanternDing();
    }
    this.save.selectedSkin = skinId;
    writeSave(this.save);
    applyTruckUpgradesAndSkin(this.truck, this.save.upgrades.blade, skin);
    this.emitHud(true);
    return true;
  }

  public setTouchControl(partial: Partial<{ throttle: number; steer: number; drift: boolean }>): void {
    this.sound.unlock();
    this.touchControls = { ...this.touchControls, ...partial };
  }

  public drawSnowMap(ctx: CanvasRenderingContext2D, size: number): void {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#1d2b3c';
    ctx.fillRect(0, 0, size, size);

    const cell = size / SNOW_GRID_RES;
    for (let gz = 0; gz < SNOW_GRID_RES; gz += 2) {
      for (let gx = 0; gx < SNOW_GRID_RES; gx += 2) {
        const idx = gz * SNOW_GRID_RES + gx;
        if (this.roadMask[idx] === 0) continue;
        const snow = this.snowGrid[idx];
        ctx.fillStyle = snow > 0.1 ? '#dcebfa' : '#4a5a6e';
        ctx.fillRect(gx * cell, gz * cell, cell * 2.1, cell * 2.1);
      }
    }
  }

  // ---- Input Handlers ----
  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    this.sound.unlock();

    if (this.mode === 'title' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.mode === 'shiftComplete' && code === 'Enter') {
      this.startNextShift();
      return;
    }

    if (this.mode === 'timeUp' && code === 'Enter') {
      this.retryShift();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.mode === 'playing') this.setMode('paused');
      else if (this.mode === 'paused') this.setMode('playing');
      else if (this.mode === 'shop') this.closeShop();
      return;
    }

    if (code === 'KeyB' || code === 'Tab') {
      if (this.mode === 'playing' || this.mode === 'paused' || this.mode === 'shop' || this.mode === 'shiftComplete' || this.mode === 'timeUp') {
        this.toggleShop();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.mode === 'playing') {
      if (code === 'KeyH' || code === 'KeyF') this.honk();
      if (code === 'KeyR') this.resetTruckPosition();
      if (code === 'Enter' && this.targetReached) this.finishShiftEarly();
    }

    this.held.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private handleBlur = (): void => {
    this.held.clear();
    this.touchControls = { throttle: 0, steer: 0, drift: false };
    this.sound.updateLoops(false, 0, 0, 0, false);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  // ---- Main Simulation Loop ----
  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    // Hitstop micro-freeze on juicy big impacts
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
    } else {
      this.updateAmbientWorld(dt);
      if (this.mode === 'playing') {
        this.updatePlaying(dt);
      }
      this.updateParticles(dt);
    }

    this.updateCamera(dt);

    // Flush dirty snow texture smoothly
    this.snowUploadTimer -= dt;
    if (this.snowDirty && this.snowUploadTimer <= 0) {
      this.snowAlphaTex.needsUpdate = true;
      this.snowDirty = false;
      this.snowUploadTimer = this.isSoftwareGl ? 0.09 : 0.025;
      this.snowMapVersion++;
    }

    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer -= dt;
    if (this.hudEmitTimer <= 0) {
      this.emitHud(false);
      this.hudEmitTimer = 0.075;
    }

    this.scheduleNextFrame();
  }

  private updateAmbientWorld(dt: number): void {
    // Rotate truck rooftop amber beacons gently
    this.truck.beaconGroup.rotation.y += dt * (this.mode === 'playing' ? 7.5 : 3.2);

    // Gentle garage ring pulse via scale (no CSS pulse dots!)
    const ringS = 1.0 + Math.sin(this.elapsed * 2.8) * 0.06;
    this.garageRing.scale.setScalar(ringS);

    // Spin & bob pickups
    for (const g of this.goldenDrifts) {
      if (g.collected) continue;
      const star = g.mesh.getObjectByName('crystal');
      if (star) {
        star.rotation.y += dt * 2.2;
        star.position.y = 1.25 + Math.sin(this.elapsed * 3.0 + g.x) * 0.16;
      }
    }
    for (const c of this.cocoaItems) {
      if (c.collected) continue;
      const bob = c.mesh.getObjectByName('bob');
      if (bob) {
        bob.rotation.y += dt * 1.9;
        bob.position.y = Math.sin(this.elapsed * 3.4 + c.z) * 0.16;
      }
    }

    // Snowmen joyful hops when honked near
    for (const sm of this.snowmen) {
      if (sm.jumpY > 0 || sm.jumpVel !== 0) {
        sm.jumpY += sm.jumpVel * dt;
        sm.jumpVel -= 18 * dt;
        if (sm.jumpY <= 0) {
          sm.jumpY = 0;
          sm.jumpVel = 0;
          sm.squash = 0.24;
        }
        sm.group.position.y = sm.jumpY;
      }
      if (sm.squash > 0.005) {
        sm.squash *= Math.exp(-10 * dt);
        const sy = 1 - sm.squash;
        const sxz = 1 + sm.squash * 0.55;
        sm.group.scale.set(sxz, sy, sxz);
      } else {
        sm.group.scale.set(1, 1, 1);
      }
    }

    // Cozy rising chimney wood-smoke puffs
    this.smokeTimer -= dt;
    if (this.smokeTimer <= 0 && this.chimneyPositions.length > 0) {
      this.smokeTimer = 0.26;
      const p = this.chimneyPositions[Math.floor(Math.random() * this.chimneyPositions.length)];
      this.spawnParticle(p.x, p.y, p.z, (Math.random() - 0.5) * 0.4 + 0.35, 1.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.3, 0.92, 0.94, 0.98, 2.8, -0.35);
    }

    // Gentle ambient falling snowflakes
    const pos = this.flakePositions;
    for (let i = 0; i < this.SNOWFLAKE_COUNT; i++) {
      const i3 = i * 3;
      pos[i3] += Math.sin(this.elapsed * 0.6 + i) * 0.5 * dt;
      pos[i3 + 1] -= this.flakeSpeeds[i] * dt;
      pos[i3 + 2] += Math.cos(this.elapsed * 0.5 + i * 0.7) * 0.35 * dt;
      if (pos[i3 + 1] < 0) {
        pos[i3 + 1] = 22 + Math.random() * 4;
        pos[i3] = (Math.random() - 0.5) * 62;
        pos[i3 + 2] = (Math.random() - 0.5) * 62;
      }
    }
    this.flakeGeo.attributes.position.needsUpdate = true;

    // Decaying camera shake
    this.shakeMag *= Math.exp(-12 * dt);
  }

  private updatePlaying(dt: number): void {
    // Timer countdown
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (this.timeLeft <= 0) {
      this.cashOutCombo(false);
      this.completeShift(this.targetReached);
      return;
    }

    // Upgrade stats
    const engineLv = this.save.upgrades.engine;
    const driftLv = this.save.upgrades.drift;
    const bladeLv = this.save.upgrades.blade;
    const saltLv = this.save.upgrades.salt;
    const heatedLv = this.save.upgrades.heated;

    const maxSpeedBase = 14 + (engineLv - 1) * 2.5;
    const accelBase = 24 + (engineLv - 1) * 4.2;
    const turnRate = 2.75 + (driftLv - 1) * 0.16;
    const bladeHalfWidth = (2.8 + (bladeLv - 1) * 0.62) * 0.5;
    const meltPower = 0.35 + (heatedLv - 1) * 0.16;
    this.comboMaxTime = 2.6 + (saltLv - 1) * 0.35;

    // Read continuous inputs
    let throttle = this.touchControls.throttle;
    if (this.held.has('KeyW') || this.held.has('ArrowUp')) throttle += 1;
    if (this.held.has('KeyS') || this.held.has('ArrowDown')) throttle -= 1;
    throttle = Math.max(-1, Math.min(1, throttle));

    let steerIn = this.touchControls.steer;
    if (this.held.has('KeyA') || this.held.has('ArrowLeft')) steerIn += 1;
    if (this.held.has('KeyD') || this.held.has('ArrowRight')) steerIn -= 1;
    steerIn = Math.max(-1, Math.min(1, steerIn));

    const handbrake = this.held.has('Space') || this.held.has('ShiftLeft') || this.held.has('ShiftRight') || this.touchControls.drift;

    // Check if driving on icy patch (super fun drift physics!)
    let onIce = false;
    for (const patch of this.icePatches) {
      if (Math.hypot(this.tx - patch.x, this.tz - patch.z) < patch.radius) {
        onIce = true;
        break;
      }
    }

    // Forward & Right vectors (+Z local forward rotated by heading Y)
    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    let vForward = this.vx * fx + this.vz * fz;
    let vLateral = this.vx * rx + this.vz * rz;

    // Trigger post-drift boost pop when releasing handbrake after a solid drift!
    if (this.isDrifting && !handbrake && this.driftDuration > 0.35 && Math.abs(vForward) > 5.5) {
      this.boostTimer = Math.max(this.boostTimer, 0.45 + Math.min(0.65, this.driftDuration * 0.42) + (driftLv - 1) * 0.1);
      this.boostCharge = 0;
      this.sound.playBoostPop();
      this.visualSquash = -0.09;
      this.spawnBurst(this.tx - fx * 1.9, 0.55, this.tz - fz * 1.9, 10, 1.0, 0.72, 0.25, 4.5, 4.0);
    }

    // Boost active speed multiplier
    const boostMult = this.boostTimer > 0 ? 1.38 : 1.0;
    if (this.boostTimer > 0) this.boostTimer = Math.max(0, this.boostTimer - dt);

    // Snow resistance under the truck (reduced heavily by Heated Edge upgrade!)
    const localSnow = this.sampleSnowAt(this.tx + fx * 1.9, this.tz + fz * 1.9);
    const snowDrag = Math.max(0, localSnow * (0.28 * (1 - Math.min(0.85, meltPower))));
    const topSpeed = maxSpeedBase * boostMult * (1 - snowDrag * 0.45);

    // Acceleration
    if (throttle > 0) {
      vForward += throttle * accelBase * boostMult * dt;
    } else if (throttle < 0) {
      if (vForward > 1.5) vForward += throttle * accelBase * 1.45 * dt;
      else vForward += throttle * accelBase * 0.65 * dt;
    } else {
      // Gentle rolling drag
      vForward *= Math.exp(-2.8 * dt);
    }
    vForward = Math.max(-topSpeed * 0.48, Math.min(topSpeed, vForward));

    // Steering responds smoothly to forward/reverse direction
    const speedAbs = Math.abs(vForward);
    const dirSign = vForward >= -0.4 ? 1 : -1;
    const speedTurnScale = Math.min(1, speedAbs / 3.2);
    const driftTurnBoost = handbrake ? 1.42 : 1.0;
    this.heading += steerIn * turnRate * speedTurnScale * driftTurnBoost * dirSign * dt;

    // Recompute forward/right after yaw change so lateral velocity bleeds cleanly into a drift!
    const nfx = Math.sin(this.heading);
    const nfz = Math.cos(this.heading);
    const nrx = Math.cos(this.heading);
    const nrz = -Math.sin(this.heading);

    // Lateral grip (low while drifting or on ice!)
    const grip = handbrake
      ? (onIce ? 0.9 : 1.95 + (driftLv - 1) * 0.14)
      : (onIce ? 1.65 : 7.8 + (driftLv - 1) * 0.35);
    vLateral *= Math.exp(-grip * dt);

    // Recombine velocity
    this.vx = nfx * vForward + nrx * vLateral;
    this.vz = nfz * vForward + nrz * vLateral;

    // Detect active drift state
    const slipAngle = speedAbs > 4.2 ? Math.abs(Math.atan2(vLateral, Math.max(0.5, speedAbs))) : 0;
    this.isDrifting = (handbrake && speedAbs > 4.2 && Math.abs(vLateral) > 1.5) || (slipAngle > 0.32 && speedAbs > 5.0);

    if (this.isDrifting) {
      this.driftDuration += dt;
      this.boostCharge = Math.min(1, this.boostCharge + dt * 0.72);
      // Big juicy snow rooster-tail off rear tires!
      if (Math.random() < 0.85) {
        for (const side of [-0.95, 0.95]) {
          this.spawnParticle(
            this.tx - nfx * 1.1 + nrx * side,
            0.25,
            this.tz - nfz * 1.1 + nrz * side,
            -nrx * Math.sign(vLateral || 1) * (2.5 + Math.random() * 2.5) - nfx * 1.5,
            2.1 + Math.random() * 2.1,
            -nrz * Math.sign(vLateral || 1) * (2.5 + Math.random() * 2.5) - nfz * 1.5,
            0.94,
            0.97,
            1.0,
            0.55 + Math.random() * 0.25,
            8.5,
          );
        }
      }
    } else if (!handbrake) {
      this.driftDuration = Math.max(0, this.driftDuration - dt * 2.5);
    }

    // Move truck & resolve collisions
    this.tx += this.vx * dt;
    this.tz += this.vz * dt;
    this.resolveCollisions();

    // Clear snow right in front of the plow blade!
    const bladeX = this.tx + nfx * 2.35;
    const bladeZ = this.tz + nfz * 2.35;
    const clearedAmt = this.clearSnowAt(bladeX, bladeZ, bladeHalfWidth, this.heading, true);

    if (clearedAmt > 0.02) {
      const valueMult = 1 + (saltLv - 1) * 0.28;
      const driftBonus = this.isDrifting ? 1.55 : 1.0;
      this.comboCount += clearedAmt * (this.isDrifting ? 1.8 : 0.85);
      this.comboMult = Math.min(8, 1 + Math.floor(this.comboCount / 6) + (this.isDrifting ? 1 : 0));
      this.bestComboRun = Math.max(this.bestComboRun, this.comboMult);
      this.comboTimer = this.comboMaxTime;

      const earnRaw = clearedAmt * 2.4 * valueMult * driftBonus;
      this.coinAccum += earnRaw;
      if (this.coinAccum >= 1) {
        const whole = Math.floor(this.coinAccum);
        this.coinAccum -= whole;
        this.comboBank += whole;
        this.sound.playCoinPlink(this.comboMult - 1);
      }

      // Throw curling snow spray laterally off both sides of the plow blade!
      const sprayDir = Math.abs(vLateral) > 1.2 ? -Math.sign(vLateral) : (Math.random() > 0.5 ? 1 : -1);
      const count = Math.min(5, Math.ceil(clearedAmt * 2.2));
      for (let i = 0; i < count; i++) {
        const sideOffset = (Math.random() - 0.5) * bladeHalfWidth * 1.9;
        this.spawnParticle(
          bladeX + nrx * sideOffset,
          0.35,
          bladeZ + nrz * sideOffset,
          nrx * sprayDir * (3.0 + Math.random() * 2.6) + nfx * 1.6,
          2.2 + Math.random() * 2.4,
          nrz * sprayDir * (3.0 + Math.random() * 2.6) + nfz * 1.6,
          0.96,
          0.98,
          1.0,
          0.48 + Math.random() * 0.28,
          10.5,
        );
      }
    }

    // Combo decay & cash-out
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.cashOutCombo(true);
      }
    }

    // Collect Golden Drifts!
    for (const g of this.goldenDrifts) {
      if (g.collected) continue;
      if (Math.hypot(bladeX - g.x, bladeZ - g.z) < bladeHalfWidth + 1.05) {
        g.collected = true;
        g.mesh.visible = false;
        const reward = Math.round((45 + this.shiftCfg.shift * 15) * (1 + (saltLv - 1) * 0.25) * Math.max(1, this.comboMult * 0.5));
        this.addCoins(reward, reward * 4);
        this.comboTimer = this.comboMaxTime;
        this.comboCount += 7;
        this.hitstopTimer = 0.036;
        this.shakeMag = 0.34;
        this.visualSquash = 0.14;
        this.sound.playGoldenDriftBurst();
        this.spawnBurst(g.x, 0.7, g.z, 24, 1.0, 0.85, 0.28, 6.2, 8.5);
        this.spawnPopupAtWorld(g.x, 2.2, g.z, `+$${reward}`, '#ffd452', 'Golden Drift');
      }
    }

    // Collect Hot Cocoa Thermoses (+12s time + warm speed boost!)
    for (const c of this.cocoaItems) {
      if (c.collected) continue;
      if (Math.hypot(this.tx - c.x, this.tz - c.z) < 2.25) {
        c.collected = true;
        c.mesh.visible = false;
        this.timeLeft += 12;
        this.boostTimer = Math.max(this.boostTimer, 2.2);
        this.score += 120;
        this.shakeMag = 0.18;
        this.sound.playCocoaPickup();
        this.spawnBurst(c.x, 1.0, c.z, 18, 1.0, 0.65, 0.35, 4.8, 5.2);
        this.spawnPopupAtWorld(c.x, 2.4, c.z, '+12s', '#ffad66', 'Hot Cocoa Boost');
      }
    }

    // Cozy roadside lantern lighting + Neighbor Tip when you clear past one!
    for (const lamp of this.lamps) {
      if (lamp.litBoost > 0) continue;
      if (Math.hypot(this.tx - lamp.x, this.tz - lamp.z) < 4.4 && clearedAmt > 0.05) {
        lamp.litBoost = 1;
        lamp.bulbMat.emissiveIntensity = 3.1;
        (lamp.glowDisc.material as THREE.MeshBasicMaterial).opacity = 0.38;
        const tip = 20 + this.shiftCfg.shift * 5;
        this.addCoins(tip, tip * 2);
        this.sound.playLanternDing();
        this.spawnBurst(lamp.x, 3.6, lamp.z, 8, 1.0, 0.85, 0.45, 2.6, 2.8);
        this.spawnPopupAtWorld(lamp.x, 4.2, lamp.z, `+$${tip}`, '#ffe394', 'Neighbor Tip');
      }
    }

    // Update target & 100% spotless completion checks
    this.clearedPct = Math.min(100, (1 - this.remainingRoadSnow / Math.max(1, this.totalRoadSnow)) * 100);
    if (!this.targetReached && this.clearedPct >= this.shiftCfg.targetPct) {
      this.targetReached = true;
      this.sound.playShiftFanfare();
      this.spawnPopupAtWorld(this.tx, 3.1, this.tz, 'Target Cleared!', '#7bf1a8', 'Keep plowing or press Enter');
    }
    if (this.clearedPct >= 97.5) {
      this.completeShift(true);
      return;
    }

    // Truck visual animation (steering wheels, spin, lean, pitch, exhaust smoke)
    this.wheelSpin += vForward * dt * 2.1;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerIn * 0.48, 12, dt);
    this.visualRoll = THREE.MathUtils.damp(this.visualRoll, THREE.MathUtils.clamp(-vLateral * 0.025, -0.18, 0.18), 10, dt);
    this.visualPitch = THREE.MathUtils.damp(this.visualPitch, THREE.MathUtils.clamp(-throttle * 0.045, -0.06, 0.06), 9, dt);
    this.visualSquash *= Math.exp(-9 * dt);
    this.syncTruckTransform();

    // Exhaust puffs
    this.exhaustTimer -= dt;
    if (this.exhaustTimer <= 0) {
      this.exhaustTimer = this.boostTimer > 0 ? 0.04 : (throttle > 0 ? 0.1 : 0.24);
      this.truck.exhaustTip.getWorldPosition(_v1);
      this.spawnParticle(
        _v1.x, _v1.y, _v1.z,
        (Math.random() - 0.5) * 0.5, 1.3 + Math.random() * 0.5, (Math.random() - 0.5) * 0.5,
        this.boostTimer > 0 ? 1.0 : 0.88,
        this.boostTimer > 0 ? 0.78 : 0.9,
        this.boostTimer > 0 ? 0.42 : 0.94,
        0.55,
        -0.5,
      );
    }

    // Update sound loops smoothly
    this.plowRateSmooth = THREE.MathUtils.damp(this.plowRateSmooth, Math.min(1, clearedAmt * 2.6), 12, dt);
    this.driftSmooth = THREE.MathUtils.damp(this.driftSmooth, this.isDrifting ? Math.min(1, Math.abs(vLateral) / 6.5) : 0, 10, dt);
    this.sound.updateLoops(true, speedAbs / maxSpeedBase, this.plowRateSmooth, this.driftSmooth, throttle > 0);
  }

  private resolveCollisions(): void {
    const truckR = 1.38;
    // Soft outer world boundary (cozy mountain snowbanks)
    const maxBound = 24.5;
    if (Math.abs(this.tx) > maxBound) {
      this.tx = Math.sign(this.tx) * maxBound;
      this.vx *= -0.35;
      this.shakeMag = Math.max(this.shakeMag, 0.14);
    }
    if (Math.abs(this.tz) > maxBound) {
      this.tz = Math.sign(this.tz) * maxBound;
      this.vz *= -0.35;
      this.shakeMag = Math.max(this.shakeMag, 0.14);
    }

    // Buildings & central clocktower
    for (const o of this.obstacles) {
      const dx = this.tx - o.x;
      const dz = this.tz - o.z;
      const clampX = Math.max(-o.hx, Math.min(o.hx, dx));
      const clampZ = Math.max(-o.hz, Math.min(o.hz, dz));
      const distX = dx - clampX;
      const distZ = dz - clampZ;
      const distSq = distX * distX + distZ * distZ;
      if (distSq < truckR * truckR) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = distSq > 0.0001 ? distX / dist : (Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) : 0);
        const nz = distSq > 0.0001 ? distZ / dist : (Math.abs(dx) > Math.abs(dz) ? 0 : Math.sign(dz));
        const push = truckR - dist + 0.02;
        this.tx += nx * push;
        this.tz += nz * push;

        const vn = this.vx * nx + this.vz * nz;
        if (vn < -1.5) {
          this.vx -= 1.38 * vn * nx;
          this.vz -= 1.38 * vn * nz;
          this.vx *= 0.72;
          this.vz *= 0.72;
          const strength = Math.min(1, Math.abs(vn) / 10);
          this.shakeMag = Math.max(this.shakeMag, 0.22 * strength);
          this.visualSquash = 0.12 * strength;
          this.sound.playBump(strength);
          this.spawnBurst(this.tx - nx * 1.1, 0.9, this.tz - nz * 1.1, 6, 0.95, 0.97, 1.0, 2.8, 7.5);
        }
      }
    }
  }

  private sampleSnowAt(wx: number, wz: number): number {
    const gx = Math.floor(((wx + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
    const gz = Math.floor(((wz + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
    if (gx < 0 || gz < 0 || gx >= SNOW_GRID_RES || gz >= SNOW_GRID_RES) return 0;
    return this.snowGrid[gz * SNOW_GRID_RES + gx];
  }

  private clearSnowAt(wx: number, wz: number, halfWidth: number, angle: number, paintVisual: boolean): number {
    const rx = Math.cos(angle);
    const rz = -Math.sin(angle);
    const radius = 0.95;
    let clearedTotal = 0;

    // Sample 5 points across the angled plow blade width so sweeping leaves zero gaps
    const steps = 5;
    const ctx = this.snowAlphaCtx;
    if (paintVisual) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
    }

    for (let s = 0; s < steps; s++) {
      const t = (s / (steps - 1) - 0.5) * 2; // -1..1
      const px = wx + rx * t * (halfWidth - 0.18);
      const pz = wz + rz * t * (halfWidth - 0.18);

      const cx = Math.floor(((px + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
      const cz = Math.floor(((pz + WORLD_HALF) / WORLD_SIZE) * SNOW_GRID_RES);
      const cellR = 2;

      for (let dz = -cellR; dz <= cellR; dz++) {
        const gz = cz + dz;
        if (gz < 0 || gz >= SNOW_GRID_RES) continue;
        for (let dx = -cellR; dx <= cellR; dx++) {
          const gx = cx + dx;
          if (gx < 0 || gx >= SNOW_GRID_RES) continue;
          const idx = gz * SNOW_GRID_RES + gx;
          if (this.roadMask[idx] === 0) continue;
          const cellWx = -WORLD_HALF + ((gx + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
          const cellWz = -WORLD_HALF + ((gz + 0.5) / SNOW_GRID_RES) * WORLD_SIZE;
          const d = Math.hypot(cellWx - px, cellWz - pz);
          if (d <= radius) {
            const val = this.snowGrid[idx];
            if (val > 0.001) {
              clearedTotal += val;
              this.remainingRoadSnow = Math.max(0, this.remainingRoadSnow - val);
              this.snowGrid[idx] = 0;
            }
          }
        }
      }

      if (paintVisual) {
        const u = ((px + WORLD_HALF) / WORLD_SIZE) * 256;
        const v = ((pz + WORLD_HALF) / WORLD_SIZE) * 256;
        const pr = (radius / WORLD_SIZE) * 256 * 1.18;
        const grad = ctx.createRadialGradient(u, v, pr * 0.45, u, v, pr);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(u, v, pr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (paintVisual) {
      ctx.restore();
      if (clearedTotal > 0.001) this.snowDirty = true;
    }
    return clearedTotal;
  }

  private cashOutCombo(withFx: boolean): void {
    if (this.comboBank <= 0) {
      this.comboCount = 0;
      this.comboMult = 1;
      this.comboTimer = 0;
      return;
    }
    const mult = this.comboMult;
    const bonus = Math.round(this.comboBank * mult);
    this.addCoins(bonus, bonus * 2);
    if (withFx && mult >= 2) {
      this.sound.playComboCashout(mult);
      this.spawnPopupAtWorld(this.tx, 2.7, this.tz, `+$${bonus}`, mult >= 4 ? '#ffd452' : '#9be8ff', `×${mult} Combo`);
    }
    this.comboBank = 0;
    this.comboCount = 0;
    this.comboMult = 1;
    this.comboTimer = 0;
  }

  private addCoins(amount: number, scoreAdd: number): void {
    this.shiftCoins += amount;
    this.save.coins += amount;
    this.save.totalEarned += amount;
    this.score += scoreAdd;
    if (this.score > this.save.bestScore) this.save.bestScore = this.score;
    writeSave(this.save);
  }

  private completeShift(passed: boolean): void {
    this.cashOutCombo(false);
    this.sound.updateLoops(false, 0, 0, 0, false);

    const pct = Math.min(100, Math.round((1 - this.remainingRoadSnow / Math.max(1, this.totalRoadSnow)) * 100));
    const targetBonus = passed ? this.shiftCfg.rewardBonus : 0;
    const spotlessBonus = pct >= 97 ? 240 + this.shiftCfg.shift * 40 : 0;
    const timeBonus = passed ? Math.round(this.timeLeft * 3) : 0;
    const totalBonus = targetBonus + spotlessBonus + timeBonus;
    if (totalBonus > 0) this.addCoins(totalBonus, totalBonus * 3);

    if (passed && this.shiftCfg.shift >= this.save.bestShift) {
      this.save.bestShift = this.shiftCfg.shift + 1;
      writeSave(this.save);
    }

    this.lastSummary = {
      clearedPct: pct,
      shiftCoins: this.shiftCoins,
      targetBonus,
      spotlessBonus,
      timeBonus,
      bestCombo: this.bestComboRun,
      scoreGained: this.score,
      passed,
    };

    this.mode = passed ? 'shiftComplete' : 'timeUp';
    if (passed) {
      this.sound.playShiftFanfare();
      this.spawnBurst(this.tx, 2.2, this.tz, 36, 1.0, 0.85, 0.3, 7.5, 6.0);
    }
    this.emitHud(true);
  }

  private syncTruckTransform(): void {
    this.truck.root.position.set(this.tx, 0, this.tz);
    this.truck.root.rotation.y = this.heading;
    this.truck.bodyGroup.rotation.z = this.visualRoll;
    this.truck.bodyGroup.rotation.x = this.visualPitch;

    const sy = 1 - this.visualSquash;
    const sxz = 1 + this.visualSquash * 0.4;
    this.truck.bodyGroup.scale.set(sxz, sy, sxz);

    for (const p of this.truck.frontWheelPivots) p.rotation.y = this.steerAngle;
    for (const w of this.truck.wheelMeshes) w.rotation.x = this.wheelSpin;

    const flamesOn = this.boostTimer > 0;
    for (const f of this.truck.boostFlames) {
      f.visible = flamesOn;
      if (flamesOn) f.scale.y = 0.8 + Math.random() * 0.55;
    }
  }

  private updateCamera(dt: number): void {
    if (this.mode === 'title') {
      this.titleOrbitAngle += dt * 0.14;
      const dist = 34;
      this.camera.position.set(
        Math.cos(this.titleOrbitAngle) * dist,
        24,
        Math.sin(this.titleOrbitAngle) * dist,
      );
      this.camera.lookAt(0, 1.4, 0);
      return;
    }

    // Damped 3/4 isometric follow camera with gentle velocity look-ahead
    const lookAheadX = THREE.MathUtils.clamp(this.vx * 0.32, -4.5, 4.5);
    const lookAheadZ = THREE.MathUtils.clamp(this.vz * 0.32, -4.5, 4.5);

    _lookGoal.set(this.tx + lookAheadX, 1.1, this.tz + lookAheadZ);
    _camGoal.set(_lookGoal.x + 21, 25.5, _lookGoal.z + 21);

    const k = 1 - Math.exp(-5.6 * dt);
    this.camera.position.lerp(_camGoal, k);
    _lookCurrent.lerp(_lookGoal, k);

    const sx = (Math.random() - 0.5) * this.shakeMag;
    const sy = (Math.random() - 0.5) * this.shakeMag * 0.7;
    this.camera.position.x += sx;
    this.camera.position.y += sy;
    this.camera.lookAt(_lookCurrent);
  }

  // ---- Particles & Floating Popups ----
  private spawnParticle(
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    r: number, g: number, b: number,
    maxLife: number, gravity: number,
  ): void {
    const slot = this.particles[this.pCursor];
    this.pCursor = (this.pCursor + 1) % this.MAX_PARTICLES;
    slot.active = true;
    slot.life = maxLife;
    slot.maxLife = maxLife;
    slot.x = x; slot.y = y; slot.z = z;
    slot.vx = vx; slot.vy = vy; slot.vz = vz;
    slot.r = r; slot.g = g; slot.b = b;
    slot.gravity = gravity;
  }

  private spawnBurst(x: number, y: number, z: number, count: number, r: number, g: number, b: number, speed: number, gravity: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed * (0.45 + Math.random() * 0.65);
      this.spawnParticle(x, y, z, Math.cos(a) * sp, 2.2 + Math.random() * 3.8, Math.sin(a) * sp, r, g, b, 0.55 + Math.random() * 0.45, gravity);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      const p = this.particles[i];
      const i3 = i * 3;
      if (!p.active) {
        this.pPositions[i3 + 1] = -60;
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.pPositions[i3 + 1] = -60;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08 && p.gravity > 0) {
        p.y = 0.08;
        p.vy *= -0.2;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      this.pPositions[i3] = p.x;
      this.pPositions[i3 + 1] = p.y;
      this.pPositions[i3 + 2] = p.z;
      const fade = Math.min(1, p.life / (p.maxLife * 0.45));
      this.pColors[i3] = p.r * fade;
      this.pColors[i3 + 1] = p.g * fade;
      this.pColors[i3 + 2] = p.b * fade;
    }
    this.pGeo.attributes.position.needsUpdate = true;
    this.pGeo.attributes.color.needsUpdate = true;
  }

  private spawnPopupAtWorld(wx: number, wy: number, wz: number, text: string, color: string, subText?: string): void {
    _v2.set(wx, wy, wz);
    _v2.project(this.camera);
    const sx = (_v2.x * 0.5 + 0.5) * 100;
    const sy = (-_v2.y * 0.5 + 0.5) * 100;
    if (sx < 5 || sx > 95 || sy < 5 || sy > 95) return;
    this.onPopup({
      id: this.popupSeq++,
      text,
      subText,
      x: sx,
      y: sy,
      color,
    });
  }

  private emitHud(_force: boolean): void {
    const entities: MinimapEntity[] = [
      {
        x: (GARAGE_BAY.x + WORLD_HALF) / WORLD_SIZE,
        z: (GARAGE_BAY.z + WORLD_HALF) / WORLD_SIZE,
        kind: 'garage',
      },
    ];
    for (const g of this.goldenDrifts) {
      if (!g.collected) {
        entities.push({ x: (g.x + WORLD_HALF) / WORLD_SIZE, z: (g.z + WORLD_HALF) / WORLD_SIZE, kind: 'golden' });
      }
    }
    for (const c of this.cocoaItems) {
      if (!c.collected) {
        entities.push({ x: (c.x + WORLD_HALF) / WORLD_SIZE, z: (c.z + WORLD_HALF) / WORLD_SIZE, kind: 'cocoa' });
      }
    }

    const nearGarage = Math.hypot(this.tx - GARAGE_BAY.x, this.tz - GARAGE_BAY.z) < GARAGE_BAY.radius + 0.6;
    const speedKmh = Math.round(Math.hypot(this.vx, this.vz) * 3.1);

    this.onHud({
      mode: this.mode,
      shift: this.shiftCfg.shift,
      shiftName: this.shiftCfg.name,
      targetPct: this.shiftCfg.targetPct,
      clearedPct: this.clearedPct,
      timeLeft: this.timeLeft,
      coins: this.save.coins,
      shiftCoins: this.shiftCoins,
      score: this.score,
      bestScore: this.save.bestScore,
      speedKmh,
      comboCount: Math.floor(this.comboCount),
      comboMult: this.comboMult,
      comboBank: this.comboBank,
      comboTimer: Math.max(0, Math.min(1, this.comboTimer / this.comboMaxTime)),
      isDrifting: this.isDrifting,
      boostCharge: this.boostCharge,
      boostActive: this.boostTimer > 0,
      nearGarage,
      targetReached: this.targetReached,
      muted: this.save.muted,
      hornCooldown: this.hornCooldown,
      truckX: (this.tx + WORLD_HALF) / WORLD_SIZE,
      truckZ: (this.tz + WORLD_HALF) / WORLD_SIZE,
      truckHeading: this.heading,
      upgrades: { ...this.save.upgrades },
      unlockedSkins: [...this.save.unlockedSkins],
      selectedSkin: this.save.selectedSkin,
      lastSummary: this.lastSummary,
      entities,
      snowMapVersion: this.snowMapVersion,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    this.sound.dispose();
    this.textures.dispose();
    this.roadTex.dispose();
    this.snowAlphaTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
