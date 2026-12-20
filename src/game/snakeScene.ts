import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SereneTableEnvironment, TABLE_TOP_Y } from './environment';
import { SnakeEngine } from './engine';
import { createFruitModelLibrary, FruitModelLibrary, getFruitGroup } from './fruits';
import {
  createGrassBoardTextures,
  createRealisticSnakeTextures,
  createWoodBoardTextures,
  createWoodBorderTexture,
  MaterialTextureSet,
} from './textures';
import { BoardTheme, CameraPreset, Cell, DIR_VECTORS, FruitType } from './types';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 80;
const CELL_SIZE = 1.0;

const MAX_RING_COUNT = 220;
const RADIAL_SEGMENTS = 18;

// Pre-allocated math helpers for zero GC inside animation loop
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _pt = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _dorsalTint = new THREE.Color('#ffffff');
const _crashTint = new THREE.Color('#2b7830');
const _worldUp = new THREE.Vector3(0, 1, 0);

const FRUIT_COLORS: Record<FruitType, THREE.Color> = {
  banana: new THREE.Color('#eab308'),
  orange: new THREE.Color('#f97316'),
  apple: new THREE.Color('#dc2626'),
  pineapple: new THREE.Color('#d97706'),
  watermelon: new THREE.Color('#e11d48'),
};

interface Ripple {
  active: boolean;
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  const s = new THREE.Shape();
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

function createRoundedRectHolePath(w: number, h: number, r: number): THREE.Path {
  const hw = w / 2;
  const hh = h / 2;
  const cr = Math.min(r, hw, hh);
  const p = new THREE.Path();
  p.moveTo(-hw + cr, -hh);
  p.lineTo(hw - cr, -hh);
  p.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  p.lineTo(hw, hh - cr);
  p.quadraticCurveTo(hw, hh, hw - cr, hh);
  p.lineTo(-hw + cr, hh);
  p.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  p.lineTo(-hw, -hh + cr);
  p.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return p;
}

function createDynamicTubeBuffers(
  maxRings: number,
  radialSegs: number,
): {
  geo: THREE.BufferGeometry;
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  col: Float32Array;
} {
  const vertsPerRing = radialSegs + 1;
  const vertCount = maxRings * vertsPerRing;
  const pos = new Float32Array(vertCount * 3);
  const norm = new Float32Array(vertCount * 3);
  const uv = new Float32Array(vertCount * 2);
  const col = new Float32Array(vertCount * 3);

  const triCount = (maxRings - 1) * radialSegs * 2;
  const indices = new Uint32Array(triCount * 3);
  let k = 0;
  for (let i = 0; i < maxRings - 1; i++) {
    const rowA = i * vertsPerRing;
    const rowB = (i + 1) * vertsPerRing;
    for (let j = 0; j < radialSegs; j++) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;
      // Outward-facing winding matching analytical normals
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = d;
    }
  }

  for (let i = 0; i < maxRings; i++) {
    const v = i / (maxRings - 1);
    for (let j = 0; j <= radialSegs; j++) {
      const idx = (i * vertsPerRing + j) * 2;
      uv[idx] = j / radialSegs;
      uv[idx + 1] = v;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(norm, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.setDrawRange(0, 0);

  return { geo, pos, norm, uv, col };
}

export interface SnakeSceneCallbacks {
  onFrameUpdate: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export class SnakeScene3D {
  private container: HTMLElement;
  private engine: SnakeEngine;
  private callbacks: SnakeSceneCallbacks;
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private reducedMotion: boolean;

  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bokehPass: BokehPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremEnv: THREE.WebGLRenderTarget | null = null;

  private arenaGroup = new THREE.Group();
  private environment: SereneTableEnvironment | null = null;
  private grassTextureCache = new Map<string, MaterialTextureSet>();
  private woodTextureCache = new Map<string, MaterialTextureSet>();
  private deckMat: THREE.MeshStandardMaterial | null = null;
  private stoneBorderGroup: THREE.Group | null = null;
  private carpenterBorderGroup: THREE.Group | null = null;
  private snakeTextures: MaterialTextureSet;
  private snakeSharedMat: THREE.MeshPhysicalMaterial;
  private woodTex: THREE.CanvasTexture;
  private boardTheme: BoardTheme = 'grass';
  private builtTheme: BoardTheme = 'grass';
  private landingFraming = true;

  // Realistic green snake head + hinged jaw + continuous spline body
  private snakeHeadGroup = new THREE.Group();
  private upperJawPivot = new THREE.Group();
  private lowerJawPivot = new THREE.Group();
  private tongueGroup = new THREE.Group();
  private headYaw = 0;
  private mouthOpen = 0;
  private lastEatPulse = 0;
  private strikeGlow = 0;
  private strikeTargetKind: 'none' | 'food' | 'bonus' = 'none';
  private strikeAmount = 0;
  private bodyTubeData: ReturnType<typeof createDynamicTubeBuffers>;
  private bodyTubeMesh: THREE.Mesh;
  private splinePoints: THREE.Vector3[] = [];
  private curvePoints: THREE.Vector3[] = [];
  private sunLight: THREE.DirectionalLight | null = null;
  private bodyCurve = new THREE.CatmullRomCurve3(
    [new THREE.Vector3(), new THREE.Vector3(1, 0, 0)],
    false,
    'centripetal',
    0.45,
  );
  private cosLUT = new Float32Array(RADIAL_SEGMENTS + 1);
  private sinLUT = new Float32Array(RADIAL_SEGMENTS + 1);

  // Realistic 3D Fruit Library (Apple, Orange, Banana, Pineapple)
  private foodHolder = new THREE.Group();
  private fruits: FruitModelLibrary;
  private bonusHolder = new THREE.Group();
  private bonusFruits: FruitModelLibrary;

  // Subtle natural organic crumb particle pool + smooth ripple rings
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private ripples: Ripple[] = [];
  private rippleGroup = new THREE.Group();

  // Optional 3D path overlay lines (crisp, non-glowing)
  private bfsLine: THREE.Line;
  private tailLine: THREE.Line;
  private show3dPath = false;

  // Camera state
  private cameraPreset: CameraPreset = 'broadcast';
  private userOrbiting = false;
  private camPosTarget = new THREE.Vector3(0, 16, 16);
  private camLookTarget = new THREE.Vector3(0, 0, 0);
  private currentLook = new THREE.Vector3(0, 0, 0);
  private shakeIntensity = 0;

  // Loop state
  private frameId = 0;
  private lastTime = performance.now();
  private elapsed = 0;
  private destroyed = false;
  private builtCols = 0;
  private builtRows = 0;
  private resizeObserver: ResizeObserver;
  private lastTelemetryPush = 0;
  private isHidden = false;
  private onContextLostHandler: (e: Event) => void;
  private onContextRestoredHandler: () => void;
  private onVisibilityChangeHandler: () => void;

  private disposables: Array<{ dispose: () => void }> = [];

  constructor(
    container: HTMLElement,
    engine: SnakeEngine,
    callbacks: SnakeSceneCallbacks,
  ) {
    this.container = container;
    this.engine = engine;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.isMobileDevice =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches === true;
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
      const a = (j / RADIAL_SEGMENTS) * Math.PI * 2;
      this.cosLUT[j] = Math.cos(a);
      this.sinLUT[j] = Math.sin(a);
    }

    // Crisp direct WebGLRenderer with native MSAA antialiasing (no neon bloom!)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !this.isMobileDevice,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, this.isMobileDevice ? 1.5 : 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    this.onContextLostHandler = (e: Event) => {
      e.preventDefault();
      this.callbacks.onContextLost?.();
    };
    this.onContextRestoredHandler = () => {
      this.callbacks.onContextRestored?.();
    };
    this.onVisibilityChangeHandler = () => {
      const hidden = document.hidden;
      if (hidden === this.isHidden) return;
      this.isHidden = hidden;
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      if (!hidden && !this.destroyed) {
        this.lastTime = performance.now();
        this.frameId = requestAnimationFrame(this.tick);
      }
    };
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostHandler);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredHandler);
    document.addEventListener('visibilitychange', this.onVisibilityChangeHandler);

    // Mediterranean golden-hour sky atmosphere with soft warm exponential distance haze
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#e9d2b0');
    this.scene.fog = new THREE.FogExp2('#e9d2b0', 0.0125);

    // Studio environment reflections for natural waxy fruit, glazed ceramic & satin reptile scales
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.pmremEnv.texture;
    pmrem.dispose();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 280);
    this.camera.position.set(0, 15, 19);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 52;
    this.controls.enabled = false;
    this.controls.addEventListener('start', () => {
      if (this.cameraPreset === 'orbit') this.userOrbiting = true;
    });
    this.controls.addEventListener('end', () => {
      this.userOrbiting = false;
    });

    // Natural procedural textures
    const maxAniso = Math.min(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isMobileDevice ? 4 : Number.POSITIVE_INFINITY,
    );
    this.snakeTextures = createRealisticSnakeTextures(maxAniso);
    this.woodTex = createWoodBorderTexture(maxAniso);

    // Low-angle golden-hour afternoon sunlight coming from back-right
    const sunDir = new THREE.Vector3(24, 15, -18).normalize();
    this.setupLighting(sunDir);

    // Serene outdoor terrace table overlooking rolling hills, pond, trees & golden sky
    this.environment = new SereneTableEnvironment(maxAniso, !this.isSoftwareGl, sunDir);
    this.scene.add(this.environment.root);

    this.scene.add(this.arenaGroup);

    // Single shared emerald green reptile material tuned for crisp pop off warm matte teak
    this.snakeSharedMat = new THREE.MeshPhysicalMaterial({
      map: this.snakeTextures.albedo,
      color: '#ecfff0',
      bumpMap: this.snakeTextures.bump,
      bumpScale: 0.017,
      roughnessMap: this.snakeTextures.roughness,
      roughness: 0.4,
      metalness: 0.03,
      clearcoat: 0.34,
      clearcoatRoughness: 0.24,
    });
    this.disposables.push(this.snakeSharedMat);

    // Realistic sculpted green snake head
    this.buildRealisticSnakeHead();
    this.scene.add(this.snakeHeadGroup);

    // Continuous smooth spline-skinned green snake body
    this.bodyTubeData = createDynamicTubeBuffers(MAX_RING_COUNT, RADIAL_SEGMENTS);
    this.bodyTubeMesh = new THREE.Mesh(this.bodyTubeData.geo, this.snakeSharedMat);
    this.bodyTubeMesh.castShadow = !this.isSoftwareGl;
    this.bodyTubeMesh.receiveShadow = true;
    this.bodyTubeMesh.frustumCulled = false;
    this.scene.add(this.bodyTubeMesh);
    this.disposables.push(this.bodyTubeData.geo);

    // Realistic 3D fruit models (banana, orange, apple, pineapple, rare watermelon)
    this.fruits = createFruitModelLibrary(!this.isSoftwareGl);
    this.foodHolder.add(
      this.fruits.banana,
      this.fruits.orange,
      this.fruits.apple,
      this.fruits.pineapple,
      this.fruits.watermelon,
    );
    this.scene.add(this.foodHolder);

    this.bonusFruits = createFruitModelLibrary(!this.isSoftwareGl);
    this.bonusHolder.add(this.bonusFruits.watermelon);
    this.bonusHolder.scale.set(1.12, 1.12, 1.12);
    this.bonusHolder.visible = false;
    this.scene.add(this.bonusHolder);

    // Smooth expanding surface ripple rings when eating fruit
    const rippleGeo = new THREE.RingGeometry(0.24, 0.33, 36);
    rippleGeo.rotateX(-Math.PI / 2);
    this.disposables.push(rippleGeo);
    for (let i = 0; i < 6; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const rMesh = new THREE.Mesh(rippleGeo, rMat);
      rMesh.position.y = 0.024;
      rMesh.visible = false;
      this.rippleGroup.add(rMesh);
      this.ripples.push({ active: false, mesh: rMesh, life: 0, maxLife: 0.6, maxScale: 2.2 });
      this.disposables.push(rMat);
    }
    this.scene.add(this.rippleGroup);

    // Soft smooth fruit droplet particle pool
    const partGeo = new THREE.SphereGeometry(0.056, 12, 10);
    const partMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.55,
      metalness: 0.0,
    });
    this.particleMesh = new THREE.InstancedMesh(partGeo, partMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = MAX_PARTICLES;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.5,
        scale: 0,
        color: new THREE.Color('#dc2626'),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, FRUIT_COLORS.apple);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);
    this.disposables.push(partGeo, partMat);

    // Optional clean path lines (matte, subtle, no glow)
    const bfsLineGeo = new THREE.BufferGeometry();
    bfsLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(512 * 3), 3));
    const bfsLineMat = new THREE.LineBasicMaterial({
      color: '#1d4ed8',
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.bfsLine = new THREE.Line(bfsLineGeo, bfsLineMat);
    this.bfsLine.frustumCulled = false;
    this.bfsLine.visible = false;
    this.scene.add(this.bfsLine);
    this.disposables.push(bfsLineGeo, bfsLineMat);

    const tailLineGeo = new THREE.BufferGeometry();
    tailLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(512 * 3), 3));
    const tailLineMat = new THREE.LineBasicMaterial({
      color: '#15803d',
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.tailLine = new THREE.Line(tailLineGeo, tailLineMat);
    this.tailLine.frustumCulled = false;
    this.tailLine.visible = false;
    this.scene.add(this.tailLine);
    this.disposables.push(tailLineGeo, tailLineMat);

    this.rebuildArena(engine.cols, engine.rows);
    this.headYaw = Math.atan2(DIR_VECTORS[engine.heading].x, DIR_VECTORS[engine.heading].z);
    this.snapCameraToPreset();

    if (!this.isSoftwareGl && !this.isMobileDevice) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bokehPass = new BokehPass(this.scene, this.camera, {
        focus: this.camera.position.distanceTo(this.currentLook),
        aperture: 0.00014,
        maxblur: 0.0038,
      });
      this.composer.addPass(this.bokehPass);
      this.composer.addPass(new OutputPass());
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResize();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.lastTime = performance.now();
    this.tick();
  }

  private setupLighting(sunDir: THREE.Vector3): void {
    // Soft sky-blue above, warm terracotta earth bounce below so shadows stay warm and legible
    const hemi = new THREE.HemisphereLight('#b2d7f8', '#a86d46', 1.12);
    this.scene.add(hemi);

    // Low-angle warm afternoon key light from back-right casting elongated shadows toward front-left
    const sun = new THREE.DirectionalLight('#ffdfb0', 2.45);
    sun.position.copy(sunDir).multiplyScalar(36);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.width = this.isMobileDevice ? 1024 : 2048;
    sun.shadow.mapSize.height = this.isMobileDevice ? 1024 : 2048;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 96;
    const d = 18;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3.5;
    this.sunLight = sun;
    this.scene.add(sun);

    // Cool subtle front-left fill for crisp contrast on snake scales and fruit against warm teak
    const fill = new THREE.DirectionalLight('#cbe5ff', 0.78);
    fill.position.set(-18, 16, 18);
    this.scene.add(fill);
  }

  private buildRealisticSnakeHead(): void {
    // Hinge anchor located at the rear corners of the jaw so upper & lower jaws pivot smoothly
    const hingeY = 0.24;
    const hingeZ = -0.22;
    this.upperJawPivot.position.set(0, hingeY, hingeZ);
    this.lowerJawPivot.position.set(0, hingeY, hingeZ);
    this.snakeHeadGroup.add(this.upperJawPivot, this.lowerJawPivot);

    // 1. Sculpted organic tapered emerald green upper cranium (pivots upward when mouth opens)
    const craniumGeo = new THREE.SphereGeometry(0.42, 36, 26);
    craniumGeo.scale(0.9, 0.64, 1.34);
    const cranium = new THREE.Mesh(craniumGeo, this.snakeSharedMat);
    cranium.position.set(0, 0.31 - hingeY, 0.08 - hingeZ);
    cranium.castShadow = !this.isSoftwareGl;
    cranium.receiveShadow = true;
    this.upperJawPivot.add(cranium);

    // Upper mouth palate liner (warm dark crimson tucked under snout, revealed when jaw opens)
    const palateGeo = new THREE.SphereGeometry(0.32, 20, 14);
    palateGeo.scale(0.84, 0.22, 1.18);
    const palateMat = new THREE.MeshStandardMaterial({
      color: '#6e2228',
      roughness: 0.62,
      metalness: 0.0,
    });
    const palate = new THREE.Mesh(palateGeo, palateMat);
    palate.position.set(0, 0.22 - hingeY, 0.14 - hingeZ);
    this.upperJawPivot.add(palate);

    // Subtle gleaming small ivory fangs tucked beneath upper lip (visible only when mouth opens)
    const fangGeo = new THREE.ConeGeometry(0.028, 0.11, 10);
    fangGeo.rotateX(Math.PI);
    const fangMat = new THREE.MeshPhysicalMaterial({
      color: '#f8f4e8',
      roughness: 0.25,
      metalness: 0.0,
      clearcoat: 0.6,
    });
    const fangL = new THREE.Mesh(fangGeo, fangMat);
    fangL.position.set(-0.14, 0.19 - hingeY, 0.44 - hingeZ);
    fangL.rotation.x = 0.12;
    const fangR = new THREE.Mesh(fangGeo, fangMat);
    fangR.position.set(0.14, 0.19 - hingeY, 0.44 - hingeZ);
    fangR.rotation.x = 0.12;
    this.upperJawPivot.add(fangL, fangR);

    // 2. Harmonized darker green lower jaw (hinged downward when mouth opens)
    const jawGeo = new THREE.SphereGeometry(0.35, 28, 18);
    jawGeo.scale(0.88, 0.36, 1.24);
    const jawMat = new THREE.MeshStandardMaterial({
      color: '#256c2a',
      roughness: 0.54,
      metalness: 0.0,
    });
    const jaw = new THREE.Mesh(jawGeo, jawMat);
    jaw.position.set(0, 0.18 - hingeY, 0.07 - hingeZ);
    jaw.castShadow = !this.isSoftwareGl;
    jaw.receiveShadow = true;
    this.lowerJawPivot.add(jaw);

    // Soft rosy inner mouth floor resting on top of lower jaw
    const innerFloorGeo = new THREE.SphereGeometry(0.28, 20, 14);
    innerFloorGeo.scale(0.82, 0.18, 1.15);
    const innerFloorMat = new THREE.MeshStandardMaterial({
      color: '#a83c48',
      roughness: 0.56,
      metalness: 0.0,
    });
    const innerFloor = new THREE.Mesh(innerFloorGeo, innerFloorMat);
    innerFloor.position.set(0, 0.23 - hingeY, 0.13 - hingeZ);
    this.lowerJawPivot.add(innerFloor);

    // Dark throat recess seated cleanly at the hinge so opening wide shows natural depth
    const throatGeo = new THREE.SphereGeometry(0.22, 16, 12);
    throatGeo.scale(0.92, 0.85, 0.65);
    const throatMat = new THREE.MeshStandardMaterial({
      color: '#340d12',
      roughness: 0.9,
      metalness: 0.0,
    });
    const throat = new THREE.Mesh(throatGeo, throatMat);
    throat.position.set(0, hingeY + 0.01, hingeZ + 0.14);
    this.snakeHeadGroup.add(throat);

    // 3 & 4. Glossy amber-gold reptile eyes with dark vertical pupils (attached to upper head)
    const scleraGeo = new THREE.SphereGeometry(0.082, 20, 16);
    const scleraMat = new THREE.MeshPhysicalMaterial({
      color: '#d99b26',
      roughness: 0.12,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const pupilGeo = new THREE.SphereGeometry(0.046, 14, 12);
    pupilGeo.scale(0.55, 1.15, 0.85);
    const pupilMat = new THREE.MeshBasicMaterial({ color: '#0f140d' });

    const eyeL = new THREE.Mesh(scleraGeo, scleraMat);
    eyeL.position.set(-0.27, 0.41 - hingeY, 0.24 - hingeZ);
    const pupilL = new THREE.Mesh(pupilGeo, pupilMat);
    pupilL.position.set(-0.042, 0, 0.052);
    eyeL.add(pupilL);

    const eyeR = new THREE.Mesh(scleraGeo, scleraMat);
    eyeR.position.set(0.27, 0.41 - hingeY, 0.24 - hingeZ);
    const pupilR = new THREE.Mesh(pupilGeo, pupilMat);
    pupilR.position.set(0.042, 0, 0.052);
    eyeR.add(pupilR);
    this.upperJawPivot.add(eyeL, eyeR);

    // 5 & 6. Tiny dark nostril pits at tip of snout
    const nostrilGeo = new THREE.SphereGeometry(0.022, 10, 8);
    const nL = new THREE.Mesh(nostrilGeo, pupilMat);
    nL.position.set(-0.11, 0.34 - hingeY, 0.56 - hingeZ);
    const nR = new THREE.Mesh(nostrilGeo, pupilMat);
    nR.position.set(0.11, 0.34 - hingeY, 0.56 - hingeZ);
    this.upperJawPivot.add(nL, nR);

    // 7. Subtle flicking forked red tongue (tucked cleanly when closed or wide open)
    const tMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.45 });
    const tStemGeo = new THREE.CylinderGeometry(0.012, 0.018, 0.28, 8);
    tStemGeo.rotateX(Math.PI / 2);
    const tStem = new THREE.Mesh(tStemGeo, tMat);
    tStem.position.set(0, 0.22 - hingeY, 0.65 - hingeZ);

    const forkGeo = new THREE.CylinderGeometry(0.005, 0.011, 0.12, 6);
    forkGeo.rotateX(Math.PI / 2);
    const fL = new THREE.Mesh(forkGeo, tMat);
    fL.position.set(-0.028, 0.22 - hingeY, 0.81 - hingeZ);
    fL.rotation.y = -0.38;
    const fR = new THREE.Mesh(forkGeo, tMat);
    fR.position.set(0.028, 0.22 - hingeY, 0.81 - hingeZ);
    fR.rotation.y = 0.38;

    this.tongueGroup.add(tStem, fL, fR);
    this.tongueGroup.visible = false;
    this.lowerJawPivot.add(this.tongueGroup);

    this.disposables.push(
      craniumGeo,
      palateGeo, palateMat,
      fangGeo, fangMat,
      jawGeo, jawMat,
      innerFloorGeo, innerFloorMat,
      throatGeo, throatMat,
      scleraGeo, scleraMat,
      pupilGeo, pupilMat,
      nostrilGeo, tMat, tStemGeo, forkGeo,
    );
  }

  private getOrCreateThemeTextures(theme: BoardTheme, cols = this.engine.cols, rows = this.engine.rows): MaterialTextureSet {
    const key = `${cols}x${rows}`;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    if (theme === 'wood') {
      let cached = this.woodTextureCache.get(key);
      if (!cached) {
        cached = createWoodBoardTextures(maxAniso, cols, rows);
        this.woodTextureCache.set(key, cached);
      }
      return cached;
    }
    let cached = this.grassTextureCache.get(key);
    if (!cached) {
      cached = createGrassBoardTextures(cols, rows, maxAniso);
      this.grassTextureCache.set(key, cached);
    }
    return cached;
  }

  private applyThemeToDeckMaterial(): void {
    if (!this.deckMat) return;
    const textures = this.getOrCreateThemeTextures(this.boardTheme, this.builtCols || this.engine.cols, this.builtRows || this.engine.rows);
    this.deckMat.map = textures.albedo;
    this.deckMat.roughnessMap = textures.roughness;
    this.deckMat.bumpMap = textures.bump;
    this.deckMat.bumpScale = this.boardTheme === 'wood' ? 0.02 : 0.026;
    this.deckMat.roughness = this.boardTheme === 'wood' ? 0.68 : 0.94;
    this.deckMat.needsUpdate = true;

    if (this.stoneBorderGroup) {
      this.stoneBorderGroup.visible = this.boardTheme === 'grass';
    }
    if (this.carpenterBorderGroup) {
      this.carpenterBorderGroup.visible = this.boardTheme === 'wood';
    }
    this.builtTheme = this.boardTheme;
  }

  /**
   * Low rustic cobblestone / fieldstone border for Grass Lands with subtle tiny corner daisy tufts.
   */
  private buildStoneBorder(boardW: number, boardD: number): THREE.Group {
    const g = new THREE.Group();
    const borderT = 0.58;
    const stoneH = 0.3;
    const baseY = TABLE_TOP_Y;
    const tones = ['#9d8c78', '#897a67', '#aa9984', '#7e7160', '#948370', '#a3927d'];

    // Seeded pseudo-random for consistent natural masonry layout
    let seed = 4131;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const mats = tones.map(
      (hex) =>
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.94,
          metalness: 0.0,
        }),
    );

    const addStone = (cx: number, cz: number, w: number, d: number, h: number) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      const mat = mats[Math.floor(rand() * mats.length)];
      const m = new THREE.Mesh(geo, mat);
      m.position.set(cx, baseY + h * 0.5, cz);
      m.rotation.y = (rand() - 0.5) * 0.04;
      m.castShadow = !this.isSoftwareGl;
      m.receiveShadow = true;
      g.add(m);
    };

    const outerHalfX = boardW / 2 + borderT;

    // Top and bottom rows spanning full outer width
    for (const side of [-1, 1]) {
      let x = -outerHalfX;
      const cz = side * (boardD / 2 + borderT * 0.5);
      while (x < outerHalfX - 0.05) {
        const remaining = outerHalfX - x;
        const sw = remaining < 1.35 ? remaining : 0.95 + rand() * 0.72;
        const h = stoneH + (rand() - 0.4) * 0.07;
        addStone(x + sw * 0.5, cz, sw - 0.05, borderT - 0.04, h);
        x += sw;
      }
    }

    // Left and right columns between top and bottom rows
    for (const side of [-1, 1]) {
      let z = -boardD / 2;
      const cx = side * (boardW / 2 + borderT * 0.5);
      while (z < boardD / 2 - 0.05) {
        const remaining = boardD / 2 - z;
        const sd = remaining < 1.35 ? remaining : 0.95 + rand() * 0.72;
        const h = stoneH + (rand() - 0.4) * 0.07;
        addStone(cx, z + sd * 0.5, borderT - 0.04, sd - 0.05, h);
        z += sd;
      }
    }

    // Subtle delicate white daisy/clover corner accents tucked right inside the stone edge
    const leafMat = new THREE.MeshStandardMaterial({ color: '#426a26', roughness: 0.9 });
    const petalMat = new THREE.MeshStandardMaterial({ color: '#f5f2e8', roughness: 0.78 });
    const centerMat = new THREE.MeshStandardMaterial({ color: '#e6b83c', roughness: 0.7 });
    const tuftGeo = new THREE.ConeGeometry(0.16, 0.09, 6);
    const petalGeo = new THREE.CircleGeometry(0.055, 8);
    petalGeo.rotateX(-Math.PI / 2);
    const dotGeo = new THREE.CircleGeometry(0.025, 8);
    dotGeo.rotateX(-Math.PI / 2);

    const corners: [number, number][] = [
      [-boardW / 2 + 0.34, -boardD / 2 + 0.34],
      [boardW / 2 - 0.34, -boardD / 2 + 0.34],
      [-boardW / 2 + 0.34, boardD / 2 - 0.34],
      [boardW / 2 - 0.34, boardD / 2 - 0.34],
    ];
    for (const [cx, cz] of corners) {
      for (let i = 0; i < 3; i++) {
        const ox = (rand() - 0.5) * 0.55;
        const oz = (rand() - 0.5) * 0.55;
        const tuft = new THREE.Mesh(tuftGeo, leafMat);
        tuft.position.set(cx + ox, 0.03, cz + oz);
        tuft.scale.set(1.2, 0.75, 1.2);
        g.add(tuft);
        if (i < 2) {
          const daisy = new THREE.Mesh(petalGeo, petalMat);
          daisy.position.set(cx + ox, 0.068, cz + oz);
          const center = new THREE.Mesh(dotGeo, centerMat);
          center.position.set(cx + ox, 0.072, cz + oz);
          g.add(daisy, center);
        }
      }
    }

    return g;
  }

  /**
   * Low dark walnut mitered frame with inlaid brushed-brass inner trim and 4 riveted brass L-brackets.
   */
  private buildCarpenterBorder(boardW: number, boardD: number): THREE.Group {
    const g = new THREE.Group();
    const frameW = 0.68;
    const brassW = 0.1;
    const frameH = 0.25;
    const baseY = TABLE_TOP_Y;

    const walnutMat = new THREE.MeshStandardMaterial({
      color: '#4e2d18',
      roughness: 0.62,
      metalness: 0.04,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#c2a052',
      roughness: 0.3,
      metalness: 0.84,
    });

    // Outer dark walnut perimeter frame
    const outerW = boardW + (brassW + frameW) * 2;
    const outerD = boardD + (brassW + frameW) * 2;
    const innerW = boardW + brassW * 2;
    const innerD = boardD + brassW * 2;

    const railShape = createRoundedRectShape(outerW, outerD, 0.08);
    railShape.holes.push(createRoundedRectHolePath(innerW, innerD, 0.02));
    const railGeo = new THREE.ExtrudeGeometry(railShape, {
      depth: frameH,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 6,
    });
    railGeo.rotateX(Math.PI / 2);
    const rail = new THREE.Mesh(railGeo, walnutMat);
    rail.position.y = baseY + frameH - 0.02;
    rail.castShadow = !this.isSoftwareGl;
    rail.receiveShadow = true;
    g.add(rail);

    // Thin inlaid brushed-brass trim ring hugging the checkerboard edge
    const trimShape = createRoundedRectShape(innerW, innerD, 0.02);
    trimShape.holes.push(createRoundedRectHolePath(boardW, boardD, 0.0));
    const trimGeo = new THREE.ExtrudeGeometry(trimShape, {
      depth: frameH - 0.01,
      bevelEnabled: false,
      curveSegments: 4,
    });
    trimGeo.rotateX(Math.PI / 2);
    const trim = new THREE.Mesh(trimGeo, brassMat);
    trim.position.y = baseY + frameH - 0.015;
    trim.receiveShadow = true;
    g.add(trim);

    // 4 riveted brushed-brass L-bracket corner plates matching the reference image
    const bracketLen = 1.48;
    const bracketThick = 0.065;
    const bracketW = frameW + 0.14;
    const rivetGeo = new THREE.SphereGeometry(0.055, 10, 8);
    rivetGeo.scale(1, 0.55, 1);

    const armXGeo = new THREE.BoxGeometry(bracketLen, bracketThick, bracketW);
    const armZGeo = new THREE.BoxGeometry(bracketW, bracketThick, bracketLen);
    const lipXGeo = new THREE.BoxGeometry(bracketLen, frameH + 0.05, 0.055);
    const lipZGeo = new THREE.BoxGeometry(0.055, frameH + 0.05, bracketLen);

    const plateY = baseY + frameH + bracketThick * 0.5 - 0.01;
    const lipY = baseY + (frameH + 0.05) * 0.5 - 0.01;

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cornerX = sx * (outerW * 0.5 + 0.015);
        const cornerZ = sz * (outerD * 0.5 + 0.015);

        const armX = new THREE.Mesh(armXGeo, brassMat);
        armX.position.set(cornerX - sx * (bracketLen * 0.5), plateY, cornerZ - sz * (bracketW * 0.5));
        armX.castShadow = !this.isSoftwareGl;
        g.add(armX);

        const armZ = new THREE.Mesh(armZGeo, brassMat);
        armZ.position.set(cornerX - sx * (bracketW * 0.5), plateY, cornerZ - sz * (bracketLen * 0.5));
        armZ.castShadow = !this.isSoftwareGl;
        g.add(armZ);

        const lipX = new THREE.Mesh(lipXGeo, brassMat);
        lipX.position.set(cornerX - sx * (bracketLen * 0.5), lipY, cornerZ);
        g.add(lipX);

        const lipZ = new THREE.Mesh(lipZGeo, brassMat);
        lipZ.position.set(cornerX, lipY, cornerZ - sz * (bracketLen * 0.5));
        g.add(lipZ);

        // Decorative brass dome rivets
        const rivetOffsets: [number, number][] = [
          [sx * 0.36, sz * 0.36],
          [sx * 1.15, sz * 0.36],
          [sx * 0.36, sz * 1.15],
        ];
        for (const [rx, rz] of rivetOffsets) {
          const rivet = new THREE.Mesh(rivetGeo, brassMat);
          rivet.position.set(cornerX - rx, plateY + bracketThick * 0.5, cornerZ - rz);
          g.add(rivet);
        }
      }
    }

    return g;
  }

  public rebuildArena(cols: number, rows: number): void {
    while (this.arenaGroup.children.length > 0) {
      const obj = this.arenaGroup.children[0];
      this.arenaGroup.remove(obj);
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
    this.deckMat = null;
    this.stoneBorderGroup = null;
    this.carpenterBorderGroup = null;

    this.builtCols = cols;
    this.builtRows = rows;
    this.builtTheme = this.boardTheme;

    const boardW = cols * CELL_SIZE;
    const boardD = rows * CELL_SIZE;
    const boardTextures = this.getOrCreateThemeTextures(this.boardTheme, cols, rows);

    // 1. Crisp flush solid two-tone checkerboard playing surface (Grass Lands / Carpenter's Board)
    const deckGeo = new THREE.PlaneGeometry(boardW, boardD);
    deckGeo.rotateX(-Math.PI / 2);
    const deckMat = new THREE.MeshStandardMaterial({
      map: boardTextures.albedo,
      roughnessMap: boardTextures.roughness,
      bumpMap: boardTextures.bump,
      bumpScale: this.boardTheme === 'wood' ? 0.02 : 0.026,
      roughness: this.boardTheme === 'wood' ? 0.68 : 0.94,
      metalness: 0.0,
    });
    this.deckMat = deckMat;
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.y = 0;
    deck.receiveShadow = true;
    this.arenaGroup.add(deck);

    // 2. Theme-matched low borders toggled instantaneously on Grass ↔ Wood switch
    this.stoneBorderGroup = this.buildStoneBorder(boardW, boardD);
    this.stoneBorderGroup.visible = this.boardTheme === 'grass';
    this.arenaGroup.add(this.stoneBorderGroup);

    this.carpenterBorderGroup = this.buildCarpenterBorder(boardW, boardD);
    this.carpenterBorderGroup.visible = this.boardTheme === 'wood';
    this.arenaGroup.add(this.carpenterBorderGroup);

    // Resize the outdoor Tuscan teak table, low stone wall, and ledge props around the board
    this.environment?.rebuildTable(boardW, boardD);

    const maxDim = Math.max(boardW, boardD);
    if (this.sunLight) {
      const shadowExtent = Math.max(16, maxDim * 0.92);
      this.sunLight.shadow.camera.left = -shadowExtent;
      this.sunLight.shadow.camera.right = shadowExtent;
      this.sunLight.shadow.camera.top = shadowExtent;
      this.sunLight.shadow.camera.bottom = -shadowExtent;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }
    this.controls.maxDistance = maxDim * 3.1;
    if (this.cameraPreset !== 'orbit') {
      this.computePresetCameraTarget(this.cameraPreset, this.camPosTarget, this.camLookTarget);
    }
  }

  public gridToWorld(gx: number, gz: number, out: THREE.Vector3): THREE.Vector3 {
    out.set(
      (gx - (this.engine.cols - 1) / 2) * CELL_SIZE,
      0,
      (gz - (this.engine.rows - 1) / 2) * CELL_SIZE,
    );
    return out;
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.cameraPreset = preset;
    this.controls.enabled = preset === 'orbit';
    if (preset === 'orbit') {
      this.userOrbiting = false;
      this.controls.target.copy(this.currentLook);
      this.controls.update();
    }
  }

  public setShow3dPath(show: boolean): void {
    this.show3dPath = show;
    this.bfsLine.visible = show;
    this.tailLine.visible = show;
  }

  public setLandingFraming(isLanding: boolean): void {
    this.landingFraming = isLanding;
    if (this.cameraPreset !== 'orbit') {
      this.computePresetCameraTarget(this.cameraPreset, this.camPosTarget, this.camLookTarget);
    }
  }

  public setBoardTheme(theme: BoardTheme): void {
    this.boardTheme = theme;
    if (this.deckMat) {
      this.applyThemeToDeckMaterial();
    } else {
      this.rebuildArena(this.engine.cols, this.engine.rows);
    }
  }

  public spawnBurst(cell: Cell, kind: 'eat' | 'bonus' | 'crash', fruitType?: FruitType): void {
    const origin = this.gridToWorld(cell.x, cell.z, _vec3);
    const isRare = fruitType === 'watermelon' || kind === 'bonus';
    const count = kind === 'crash' ? 18 : isRare ? 20 : 12;
    const baseColor =
      kind === 'crash'
        ? _crashTint
        : fruitType
          ? FRUIT_COLORS[fruitType]
          : FRUIT_COLORS[this.engine.currentFruit.type];

    // Smooth surface ripple ring under eaten fruit
    if (kind !== 'crash') {
      const ripple = this.ripples.find((r) => !r.active);
      if (ripple) {
        ripple.active = true;
        ripple.maxLife = isRare ? 0.72 : 0.54;
        ripple.life = ripple.maxLife;
        ripple.maxScale = isRare ? 2.8 : 2.1;
        ripple.mesh.position.set(origin.x, 0.024, origin.z);
        ripple.mesh.scale.set(0.4, 0.4, 0.4);
        ripple.mesh.visible = true;
        const mat = ripple.mesh.material as THREE.MeshBasicMaterial;
        mat.color.copy(baseColor).lerp(_dorsalTint, 0.45);
        mat.opacity = isRare ? 0.65 : 0.48;
      }
    }

    let spawned = 0;
    for (let i = 0; i < MAX_PARTICLES && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.pos.set(origin.x, 0.36, origin.z);
        const angle = (spawned / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
        const speed = (isRare ? 1.5 : 1.15) + Math.random() * 1.55;
        p.vel.set(
          Math.cos(angle) * speed,
          1.7 + Math.random() * 1.5,
          Math.sin(angle) * speed,
        );
        p.maxLife = 0.5 + Math.random() * 0.28;
        p.life = p.maxLife;
        p.scale = (isRare ? 0.8 : 0.62) + Math.random() * 0.42;
        p.color.copy(baseColor).offsetHSL((Math.random() - 0.5) * 0.025, 0, (Math.random() - 0.5) * 0.06);
        this.particleMesh.setColorAt(i, p.color);
        spawned++;
      }
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    if (kind === 'crash' && !this.reducedMotion) {
      this.shakeIntensity = 0.08; // gentle subtle settle instead of harsh shake
    }
  }

  private computePresetCameraTarget(
    preset: CameraPreset,
    outPos: THREE.Vector3,
    outLook: THREE.Vector3,
  ): void {
    const dim = Math.max(this.engine.cols, this.engine.rows);
    const aspect = Math.max(0.1, this.camera.aspect);
    const aspectPad = aspect < 1 ? 1 / aspect : 1.0;

    if (preset === 'top') {
      outPos.set(0, dim * 1.54 * aspectPad, 0.9);
      outLook.set(0, 0, 0);
      return;
    }

    if (preset === 'chase') {
      const head = this.engine.getInterpolatedHead();
      const hw = this.gridToWorld(head.x, head.z, _vec3);
      const dir = DIR_VECTORS[this.engine.heading];
      outPos.set(hw.x - dir.x * 5.8, 4.1, hw.z - dir.z * 5.8);
      outLook.set(hw.x + dir.x * 3.8, 0.3, hw.z + dir.z * 3.8);
      return;
    }

    const wideLanding = this.landingFraming && this.container.clientWidth >= 768 && preset === 'broadcast';
    const xOffset = wideLanding ? -dim * 0.25 : 0;
    const zOffset = this.landingFraming && !wideLanding && preset === 'broadcast' ? dim * 0.22 : 0;
    const zoomScale = wideLanding ? 1.08 : 1.0;

    // Comfortable Tuscan golden-hour isometric pitch showcasing board, stone wall, pond & valley
    outPos.set(xOffset, dim * 0.78 * aspectPad * zoomScale, dim * 1.18 * aspectPad * zoomScale + zOffset);
    outLook.set(xOffset, -0.15, -0.55 + zOffset);
  }

  private snapCameraToPreset(): void {
    this.computePresetCameraTarget(this.cameraPreset, this.camPosTarget, this.camLookTarget);
    this.camera.position.copy(this.camPosTarget);
    this.currentLook.copy(this.camLookTarget);
    this.camera.lookAt(this.currentLook);
  }

  public handleResize(): void {
    if (this.destroyed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const pixelRatio = this.isSoftwareGl
      ? 1
      : Math.min(window.devicePixelRatio, this.isMobileDevice ? 1.5 : 2);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(pixelRatio);
      this.composer.setSize(width, height);
    }
  }

  private updateContinuousSnakeMesh(
    body: { x: number; z: number }[],
    eatPulse: number,
  ): void {
    const len = body.length;
    if (len < 2) {
      this.bodyTubeData.geo.setDrawRange(0, 0);
      return;
    }

    let ptCount = 0;
    for (let i = 0; i < len; i++) {
      const wx = (body[i].x - (this.engine.cols - 1) / 2) * CELL_SIZE;
      const wz = (body[i].z - (this.engine.rows - 1) / 2) * CELL_SIZE;
      if (ptCount > 0) {
        const prev = this.splinePoints[ptCount - 1];
        const dx = wx - prev.x;
        const dz = wz - prev.z;
        if (dx * dx + dz * dz < 0.0025) continue;
      }
      if (ptCount >= this.splinePoints.length) {
        this.splinePoints.push(new THREE.Vector3(wx, 0.3, wz));
      } else {
        this.splinePoints[ptCount].set(wx, 0.3, wz);
      }
      ptCount++;
    }

    if (ptCount < 2) {
      this.bodyTubeData.geo.setDrawRange(0, 0);
      return;
    }

    this.curvePoints.length = 0;
    for (let i = 0; i < ptCount; i++) {
      this.curvePoints.push(this.splinePoints[i]);
    }
    this.bodyCurve.points = this.curvePoints;
    const ringCount = Math.min(MAX_RING_COUNT, Math.max(24, ptCount * 5));
    const bPos = this.bodyTubeData.pos;
    const bNorm = this.bodyTubeData.norm;
    const bCol = this.bodyTubeData.col;
    const bVerts = RADIAL_SEGMENTS + 1;

    const isCrash = this.engine.status === 'gameover';
    const baseRadius = 0.335;
    const waveMotion = this.reducedMotion ? 0 : 1;

    for (let i = 0; i < ringCount; i++) {
      const t = i / (ringCount - 1);
      this.bodyCurve.getPoint(t, _pt);
      this.bodyCurve.getTangent(t, _tan);

      _tan.y = 0;
      if (_tan.lengthSq() < 0.0001) _tan.set(0, 0, 1);
      else _tan.normalize();
      _right.crossVectors(_tan, _worldUp).normalize();
      _up.copy(_worldUp);

      const neckEase = t < 0.08 ? THREE.MathUtils.lerp(0.82, 1.0, t / 0.08) : 1.0;
      const tailTaper =
        t > 0.65 ? Math.pow(Math.max(0, 1 - (t - 0.65) / 0.35), 0.72) : 1.0;
      const eatWave =
        eatPulse > 0.02
          ? Math.max(0, 1 - Math.abs(t * 2.8 - (1 - eatPulse) * 2.6)) * eatPulse * 0.22
          : 0;
      const r = Math.max(0.015, baseRadius * neckEase * tailTaper * (1 + eatWave));
      const ry = r * 0.84;
      const rx = r * 1.06;

      // Subtle living slither resting smoothly on the grass
      const slitherY = waveMotion * Math.sin(this.elapsed * 4.2 - t * 12) * 0.008 * tailTaper;
      const centerY = ry * 0.96 + slitherY;

      const rowBase = i * bVerts;
      for (let j = 0; j <= RADIAL_SEGMENTS; j++) {
        const ca = this.cosLUT[j];
        const sa = this.sinLUT[j];
        const vIdx = (rowBase + j) * 3;

        const nx = _right.x * ca + _up.x * sa;
        const ny = _right.y * ca + _up.y * sa;
        const nz = _right.z * ca + _up.z * sa;

        bPos[vIdx] = _pt.x + _right.x * (ca * rx);
        bPos[vIdx + 1] = Math.max(0.01, centerY + sa * ry);
        bPos[vIdx + 2] = _pt.z + _right.z * (ca * rx);

        bNorm[vIdx] = nx;
        bNorm[vIdx + 1] = ny;
        bNorm[vIdx + 2] = nz;

        // Consistent emerald green from snout to tail tip
        bCol[vIdx] = _dorsalTint.r;
        bCol[vIdx + 1] = _dorsalTint.g;
        bCol[vIdx + 2] = _dorsalTint.b;
      }
    }

    // Keep unused references cleanly avoided
    void _crashTint;
    void isCrash;

    const triIndices = (ringCount - 1) * RADIAL_SEGMENTS * 6;
    this.bodyTubeData.geo.setDrawRange(0, triIndices);
    this.bodyTubeData.geo.attributes.position.needsUpdate = true;
    this.bodyTubeData.geo.attributes.normal.needsUpdate = true;
    this.bodyTubeData.geo.attributes.color.needsUpdate = true;
  }

  private evaluateFruitApproach(
    headCell: { x: number; z: number },
    dirVec: { x: number; z: number },
  ): { openTarget: number; kind: 'none' | 'food' | 'bonus'; pull: number } {
    if (this.engine.status !== 'running' || this.reducedMotion) {
      return { openTarget: 0, kind: 'none', pull: 0 };
    }

    const candidates: Array<{ kind: 'food' | 'bonus'; x: number; z: number }> = [
      { kind: 'food', x: this.engine.food.x, z: this.engine.food.z },
    ];
    if (this.engine.bonusOrb) {
      candidates.push({
        kind: 'bonus',
        x: this.engine.bonusOrb.cell.x,
        z: this.engine.bonusOrb.cell.z,
      });
    }

    let bestOpen = 0;
    let bestKind: 'none' | 'food' | 'bonus' = 'none';
    let bestPull = 0;

    for (const c of candidates) {
      const dx = c.x - headCell.x;
      const dz = c.z - headCell.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 2.5 || dist < 0.001) continue;

      const dot = (dx * dirVec.x + dz * dirVec.z) / dist;
      // Only open wide when actively heading toward the fruit (not brushing past)
      if (dot < 0.42) continue;

      const proximity = THREE.MathUtils.clamp((2.5 - dist) / 1.65, 0, 1);
      const alignBoost = THREE.MathUtils.smoothstep(dot, 0.42, 0.92);
      const open = THREE.MathUtils.smoothstep(proximity * alignBoost, 0.04, 0.85);
      const pull = THREE.MathUtils.clamp((1.25 - dist) / 1.0, 0, 1) * alignBoost;

      if (open > bestOpen) {
        bestOpen = open;
        bestKind = c.kind;
        bestPull = pull;
      }
    }

    return { openTarget: bestOpen, kind: bestKind, pull: bestPull };
  }

  private updateSnakeVisuals(dt: number): void {
    const body = this.engine.getInterpolatedBody();
    const len = body.length;
    const eatPulse = this.engine.getEatPulse();

    if (len === 0) {
      this.bodyTubeData.geo.setDrawRange(0, 0);
      return;
    }

    const headCell = body[0];
    const dirVec = DIR_VECTORS[this.engine.heading];

    // Evaluate proximity anticipation for opening mouth right before eating a fruit
    const approach = this.evaluateFruitApproach(headCell, dirVec);
    this.strikeTargetKind = approach.kind;
    this.strikeAmount = approach.pull;

    // Detect fresh eat tick to trigger a crisp lunge & snap-shut chomp impulse
    if (eatPulse > this.lastEatPulse + 0.35) {
      this.strikeGlow = 1.0;
    }
    this.lastEatPulse = eatPulse;
    this.strikeGlow = Math.max(0, this.strikeGlow - dt * 5.2);

    let mouthTarget = approach.openTarget;
    // Right as the snake eats, snap the jaws shut quickly for a snappy bite!
    if (eatPulse > 0.55) {
      mouthTarget = 0;
    }

    // Fast snappy open & slightly snappier close
    const jawSpeed = mouthTarget > this.mouthOpen ? 18 : 26;
    this.mouthOpen = THREE.MathUtils.damp(this.mouthOpen, mouthTarget, jawSpeed, dt);
    if (this.reducedMotion) this.mouthOpen = 0;

    // Apply hinged upper/lower jaw rotations (wider vertical gape + slight snout lift)
    this.upperJawPivot.rotation.x = -this.mouthOpen * 0.42;
    this.lowerJawPivot.rotation.x = this.mouthOpen * 0.78;

    const targetYaw = Math.atan2(dirVec.x, dirVec.z);
    let diff = targetYaw - this.headYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.headYaw += diff * (1 - Math.exp(-20 * dt));
    this.snakeHeadGroup.rotation.y = this.headYaw;

    // Subtle anticipatory forward lunge & head raise when mouth is open so lower jaw clears the board
    const lunge = this.reducedMotion ? 0 : this.mouthOpen * 0.1 + this.strikeGlow * 0.14;
    const headBob = this.reducedMotion
      ? 0
      : Math.sin(this.elapsed * 3.8) * 0.012 + this.mouthOpen * 0.18 - this.strikeGlow * 0.03;

    this.gridToWorld(headCell.x, headCell.z, _vec3);
    this.snakeHeadGroup.position.set(
      _vec3.x + Math.sin(this.headYaw) * lunge,
      headBob,
      _vec3.z + Math.cos(this.headYaw) * lunge,
    );

    // Satisfying gulp swell as fruit is swallowed
    const gulpScale = 1 + eatPulse * 0.16;
    const stretchZ = 1 + this.mouthOpen * 0.06;
    this.snakeHeadGroup.scale.set(gulpScale, gulpScale, gulpScale * stretchZ);

    // Occasional brief natural tongue flick (hidden cleanly while opening mouth to eat)
    if (!this.reducedMotion && this.engine.status === 'running' && this.mouthOpen < 0.12) {
      const cycle = this.elapsed % 3.6;
      if (cycle > 3.1 && cycle < 3.45) {
        this.tongueGroup.visible = true;
        const flick = Math.sin(((cycle - 3.1) / 0.35) * Math.PI);
        this.tongueGroup.scale.set(1, 1, 0.4 + flick * 0.75);
      } else {
        this.tongueGroup.visible = false;
      }
    } else {
      this.tongueGroup.visible = false;
    }

    this.updateContinuousSnakeMesh(body, eatPulse);
  }

  private updateFruits(dt: number): void {
    const dirVec = DIR_VECTORS[this.engine.heading];

    // Regular active fruit (with gentle anticipatory hop & lean toward open jaws right before bite)
    this.gridToWorld(this.engine.food.x, this.engine.food.z, _vec3);
    const foodPull = this.strikeTargetKind === 'food' && !this.reducedMotion ? this.strikeAmount : 0;
    const hover = this.reducedMotion ? 0 : Math.sin(this.elapsed * 2.4) * 0.025 + foodPull * 0.12;
    this.foodHolder.position.set(
      _vec3.x - dirVec.x * foodPull * 0.18,
      hover,
      _vec3.z - dirVec.z * foodPull * 0.18,
    );
    const foodScale = 1 + foodPull * 0.09;
    this.foodHolder.scale.set(foodScale, foodScale, foodScale);

    const active = this.engine.currentFruit.type;
    this.fruits.banana.visible = active === 'banana';
    this.fruits.orange.visible = active === 'orange';
    this.fruits.apple.visible = active === 'apple';
    this.fruits.pineapple.visible = active === 'pineapple';
    this.fruits.watermelon.visible = active === 'watermelon';

    const shown = getFruitGroup(this.fruits, active);
    if (!this.reducedMotion) {
      shown.rotation.y += dt * (0.65 + foodPull * 2.2);
    }

    // Timed rare bonus Watermelon resting smoothly on the board
    if (this.engine.bonusOrb) {
      this.bonusHolder.visible = true;
      this.gridToWorld(this.engine.bonusOrb.cell.x, this.engine.bonusOrb.cell.z, _vec3);
      const bonusPull = this.strikeTargetKind === 'bonus' && !this.reducedMotion ? this.strikeAmount : 0;
      const bHover = this.reducedMotion ? 0 : Math.sin(this.elapsed * 3.0) * 0.032 + bonusPull * 0.14;
      this.bonusHolder.position.set(
        _vec3.x - dirVec.x * bonusPull * 0.18,
        bHover,
        _vec3.z - dirVec.z * bonusPull * 0.18,
      );
      const bScale = 1.12 * (1 + bonusPull * 0.1);
      this.bonusHolder.scale.set(bScale, bScale, bScale);
      if (!this.reducedMotion) {
        this.bonusHolder.rotation.y -= dt * (0.72 + bonusPull * 2.2);
      }
    } else {
      this.bonusHolder.visible = false;
    }
  }

  private updateParticles(dt: number): void {
    // Update smooth surface ripple rings
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      const scale = 0.4 + eased * r.maxScale;
      r.mesh.scale.set(scale, scale, scale);
      const mat = r.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - progress) * (1 - progress) * 0.56;
    }

    // Update smooth droplet particles with soft cubic scale fade
    let anyChange = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChange = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vel.y -= 6.8 * dt;
      p.vel.multiplyScalar(1 - 2.1 * dt);
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < 0.05) {
        p.pos.y = 0.05;
        p.vel.y *= -0.18;
      }
      const t = Math.max(0, p.life / p.maxLife);
      const smoothScale = t * t * (3 - 2 * t);
      const s = p.scale * smoothScale;
      _quat.identity();
      _scale.set(s, s, s);
      _mat4.compose(p.pos, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
    }
    if (anyChange) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private update3dPathLines(): void {
    if (!this.show3dPath) return;

    const head = this.engine.getInterpolatedHead();
    const bfsPath = this.engine.plan.bfsPath;
    const bfsAttr = this.bfsLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const bfsArr = bfsAttr.array as Float32Array;
    if (bfsPath.length > 0) {
      this.bfsLine.visible = true;
      let k = 0;
      this.gridToWorld(head.x, head.z, _vec3);
      bfsArr[k++] = _vec3.x;
      bfsArr[k++] = 0.08;
      bfsArr[k++] = _vec3.z;
      const maxPts = Math.min(bfsPath.length, 511);
      for (let i = 0; i < maxPts; i++) {
        this.gridToWorld(bfsPath[i].x, bfsPath[i].z, _vec3);
        bfsArr[k++] = _vec3.x;
        bfsArr[k++] = 0.08;
        bfsArr[k++] = _vec3.z;
      }
      this.bfsLine.geometry.setDrawRange(0, maxPts + 1);
      bfsAttr.needsUpdate = true;
    } else {
      this.bfsLine.visible = false;
    }

    const tailPath = this.engine.plan.tailPath;
    const tailAttr = this.tailLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    const tailArr = tailAttr.array as Float32Array;
    const tailMat = this.tailLine.material as THREE.LineBasicMaterial;
    tailMat.color.set(this.engine.plan.tailSafe ? '#15803d' : '#b45309');
    if (tailPath.length > 0) {
      this.tailLine.visible = true;
      let k = 0;
      const startCell = this.engine.plan.tailSafe && bfsPath.length > 0 ? bfsPath[bfsPath.length - 1] : head;
      this.gridToWorld(startCell.x, startCell.z, _vec3);
      tailArr[k++] = _vec3.x;
      tailArr[k++] = 0.06;
      tailArr[k++] = _vec3.z;
      const maxPts = Math.min(tailPath.length, 511);
      for (let i = 0; i < maxPts; i++) {
        this.gridToWorld(tailPath[i].x, tailPath[i].z, _vec3);
        tailArr[k++] = _vec3.x;
        tailArr[k++] = 0.06;
        tailArr[k++] = _vec3.z;
      }
      this.tailLine.geometry.setDrawRange(0, maxPts + 1);
      tailAttr.needsUpdate = true;
    } else {
      this.tailLine.visible = false;
    }
  }

  private updateCamera(dt: number): void {
    if (this.cameraPreset === 'orbit') {
      if (!this.userOrbiting) this.controls.update();
      return;
    }

    this.computePresetCameraTarget(this.cameraPreset, this.camPosTarget, this.camLookTarget);
    const lambda = this.cameraPreset === 'chase' ? 6.2 : 4.2;

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camPosTarget.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camPosTarget.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camPosTarget.z, lambda, dt);

    this.currentLook.x = THREE.MathUtils.damp(this.currentLook.x, this.camLookTarget.x, lambda + 1.5, dt);
    this.currentLook.y = THREE.MathUtils.damp(this.currentLook.y, this.camLookTarget.y, lambda + 1.5, dt);
    this.currentLook.z = THREE.MathUtils.damp(this.currentLook.z, this.camLookTarget.z, lambda + 1.5, dt);

    const targetFov = this.cameraPreset === 'chase' ? 46 + Math.min(6, this.engine.speed * 0.2) : 40;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.005) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.exp(-9 * dt);
    }

    this.camera.lookAt(this.currentLook.x + sx, this.currentLook.y + sy, this.currentLook.z);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

  private tick = (): void => {
    if (this.destroyed || this.isHidden) return;

    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.builtCols !== this.engine.cols || this.builtRows !== this.engine.rows) {
      this.rebuildArena(this.engine.cols, this.engine.rows);
    } else if (this.builtTheme !== this.boardTheme) {
      this.applyThemeToDeckMaterial();
    }

    this.engine.update(dt);
    this.environment?.update(this.elapsed, this.reducedMotion);
    this.updateSnakeVisuals(dt);
    this.updateFruits(dt);
    this.updateParticles(dt);
    this.update3dPathLines();
    this.updateCamera(dt);

    if (this.composer && this.bokehPass) {
      const uniforms = this.bokehPass.uniforms as Record<string, { value: number }>;
      if (uniforms.focus) {
        uniforms.focus.value = this.camera.position.distanceTo(this.currentLook);
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (now - this.lastTelemetryPush >= 16) {
      this.lastTelemetryPush = now;
      this.callbacks.onFrameUpdate();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostHandler);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredHandler);
    document.removeEventListener('visibilitychange', this.onVisibilityChangeHandler);

    this.grassTextureCache.forEach((t) => t.dispose());
    this.grassTextureCache.clear();
    this.woodTextureCache.forEach((t) => t.dispose());
    this.woodTextureCache.clear();
    this.snakeTextures.dispose();
    this.environment?.dispose();
    this.woodTex.dispose();
    this.fruits.dispose();
    this.bonusFruits.dispose();
    this.pmremEnv?.dispose();
    this.sunLight?.shadow?.map?.dispose();

    for (const d of this.disposables) d.dispose();

    this.arenaGroup.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
        else m.material.dispose();
      }
    });

    this.bokehPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
