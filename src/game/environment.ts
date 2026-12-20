import * as THREE from 'three';
import {
  createSpeckledCeramicTexture,
  createStonePatioTexture,
  createTablePlankTextures,
  MaterialTextureSet,
} from './textures';

export const TABLE_TOP_Y = -0.025;
export const PATIO_Y = -6.4;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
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

/**
 * Generates a subtle procedural weathered Tuscan stone wall texture (warm limestone/sandstone blocks).
 */
function createStoneWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(5113);

  // Mortar base
  ctx.fillStyle = '#8b7a68';
  ctx.fillRect(0, 0, w, h);

  const rowCount = 4;
  const rh = h / rowCount;
  const tones = ['#a9967f', '#9c8a74', '#b4a189', '#8f7d69', '#a28e75', '#96826c'];

  for (let r = 0; r < rowCount; r++) {
    let x = r % 2 === 0 ? 0 : -34;
    while (x < w) {
      const bw = 54 + Math.floor(rand() * 52);
      const y = r * rh;
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      ctx.fillRect(x + 2, y + 2, bw - 4, rh - 4);

      // Subtle mineral speckles on stone face
      for (let s = 0; s < 16; s++) {
        ctx.fillStyle =
          rand() > 0.5 ? 'rgba(255,244,224,0.09)' : 'rgba(58,44,32,0.1)';
        ctx.fillRect(
          x + 3 + rand() * Math.max(4, bw - 8),
          y + 3 + rand() * Math.max(4, rh - 8),
          3 + rand() * 5,
          2 + rand() * 4,
        );
      }

      // Soft bottom shadow edge per course
      ctx.fillStyle = 'rgba(52,38,26,0.16)';
      ctx.fillRect(x + 2, y + rh - 5, bw - 4, 3);
      x += bw;
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3.2, 1.2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates weathered terracotta brick coping texture for the top cap of the terrace wall.
 */
function createTerracottaCopingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(7741);

  ctx.fillStyle = '#8b6852';
  ctx.fillRect(0, 0, w, h);

  const brickCount = 8;
  const bw = w / brickCount;
  const tones = ['#b56747', '#a85d40', '#c07352', '#9f573b', '#b96d4c'];

  for (let i = 0; i < brickCount; i++) {
    ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
    ctx.fillRect(i * bw + 3, 4, bw - 6, h - 8);
    // Warm sunlit dust wear
    for (let s = 0; s < 18; s++) {
      ctx.fillStyle =
        rand() > 0.45 ? 'rgba(244,214,180,0.09)' : 'rgba(72,36,22,0.1)';
      ctx.fillRect(i * bw + 4 + rand() * (bw - 12), 6 + rand() * (h - 16), 6 + rand() * 10, 4 + rand() * 8);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3.5, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Soft painterly Tuscan golden-hour sky dome:
 * warm golden cream/amber near the horizon fading gently into soft pale hazy blue overhead.
 */
function createSkyDome(sunDir: THREE.Vector3): { mesh: THREE.Mesh; dispose: () => void } {
  const geo = new THREE.SphereGeometry(148, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
      uZenith: { value: new THREE.Color('#9ab6c9') },
      uCream: { value: new THREE.Color('#efe4cf') },
      uHorizon: { value: new THREE.Color('#f2d0a2') },
      uGlow: { value: new THREE.Color('#fff0cc') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uCream;
      uniform vec3 uHorizon;
      uniform vec3 uGlow;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uCream, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.85, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uGlow * pow(sunAmt, 4.5) * 0.2;
        if (d.y < 0.0) {
          col = mix(uHorizon, vec3(0.76, 0.72, 0.62), clamp(-d.y * 4.5, 0.0, 1.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return {
    mesh,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

function buildTerracottaBowl(castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.32, 0),
    new THREE.Vector2(0.56, 0.22),
    new THREE.Vector2(0.68, 0.48),
    new THREE.Vector2(0.64, 0.52),
    new THREE.Vector2(0.54, 0.28),
    new THREE.Vector2(0.26, 0.08),
    new THREE.Vector2(0, 0.06),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  const mat = new THREE.MeshStandardMaterial({
    color: '#9c563a',
    roughness: 0.92,
    metalness: 0.0,
  });
  const bowl = new THREE.Mesh(geo, mat);
  bowl.castShadow = castShadow;
  bowl.receiveShadow = true;
  g.add(bowl);
  return g;
}

function buildStonewarePitcher(castShadow: boolean, ceramicTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const ceramicMat = new THREE.MeshStandardMaterial({
    map: ceramicTex,
    color: '#cbbda9',
    roughness: 0.9,
    metalness: 0.0,
  });

  const pitcherPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.42, 0),
    new THREE.Vector2(0.56, 0.52),
    new THREE.Vector2(0.46, 1.08),
    new THREE.Vector2(0.32, 1.42),
    new THREE.Vector2(0.4, 1.62),
    new THREE.Vector2(0.33, 1.62),
    new THREE.Vector2(0.26, 1.36),
  ];
  const pitcherGeo = new THREE.LatheGeometry(pitcherPts, 24);
  const pitcher = new THREE.Mesh(pitcherGeo, ceramicMat);
  pitcher.castShadow = castShadow;
  pitcher.receiveShadow = true;
  g.add(pitcher);

  const handleGeo = new THREE.TorusGeometry(0.3, 0.055, 10, 18, Math.PI * 1.15);
  const handle = new THREE.Mesh(handleGeo, ceramicMat);
  handle.position.set(-0.48, 0.96, 0);
  handle.rotation.z = Math.PI * 0.45;
  handle.castShadow = castShadow;
  g.add(handle);

  return g;
}

function buildPottedAgave(castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const potPts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.46, 0),
    new THREE.Vector2(0.6, 0.54),
    new THREE.Vector2(0.66, 0.62),
    new THREE.Vector2(0.66, 0.78),
    new THREE.Vector2(0.56, 0.78),
    new THREE.Vector2(0.52, 0.6),
  ];
  const potGeo = new THREE.LatheGeometry(potPts, 24);
  const potMat = new THREE.MeshStandardMaterial({
    color: '#ab5e3c',
    roughness: 0.95,
    metalness: 0.0,
  });
  const pot = new THREE.Mesh(potGeo, potMat);
  pot.castShadow = castShadow;
  pot.receiveShadow = true;
  g.add(pot);

  const soilGeo = new THREE.CylinderGeometry(0.54, 0.52, 0.09, 20);
  const soilMat = new THREE.MeshStandardMaterial({ color: '#3b2b1e', roughness: 0.98 });
  const soil = new THREE.Mesh(soilGeo, soilMat);
  soil.position.y = 0.66;
  g.add(soil);

  // Thick sculptural blue-green agave/succulent rosette matching reference
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.22, 0.34, 0, 0.86);
  leafShape.quadraticCurveTo(-0.22, 0.34, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 6);
  const leafMatA = new THREE.MeshStandardMaterial({
    color: '#486f56',
    roughness: 0.76,
    side: THREE.DoubleSide,
  });
  const leafMatB = new THREE.MeshStandardMaterial({
    color: '#5b8265',
    roughness: 0.74,
    side: THREE.DoubleSide,
  });

  const rings = [
    { count: 5, tilt: 0.34, scale: 0.72, y: 0.68 },
    { count: 7, tilt: 0.78, scale: 0.98, y: 0.66 },
    { count: 8, tilt: 1.12, scale: 0.9, y: 0.64 },
  ];
  rings.forEach((ring, ri) => {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + ri * 0.45;
      const leaf = new THREE.Mesh(leafGeo, (i + ri) % 2 === 0 ? leafMatA : leafMatB);
      leaf.position.set(Math.sin(a) * 0.08, ring.y, Math.cos(a) * 0.08);
      leaf.rotation.order = 'YXZ';
      leaf.rotation.y = a;
      leaf.rotation.x = ring.tilt;
      leaf.scale.setScalar(ring.scale);
      leaf.castShadow = castShadow;
      g.add(leaf);
    }
  });

  return g;
}

/**
 * Softly folded natural beige linen napkin resting flat on the right table margin.
 */
function buildFoldedLinen(castShadow: boolean): THREE.Group {
  const g = new THREE.Group();
  const clothMat = new THREE.MeshStandardMaterial({
    color: '#d8ccb8',
    roughness: 0.97,
    metalness: 0.0,
  });
  const creaseMat = new THREE.MeshStandardMaterial({
    color: '#c7b8a2',
    roughness: 0.98,
    metalness: 0.0,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.09, 2.35), clothMat);
  base.position.y = 0.045;
  base.castShadow = castShadow;
  base.receiveShadow = true;
  g.add(base);

  const fold = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.08, 2.15), clothMat);
  fold.position.set(-0.04, 0.12, 0.05);
  fold.rotation.y = 0.04;
  fold.castShadow = castShadow;
  fold.receiveShadow = true;
  g.add(fold);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.086, 0.12), creaseMat);
  stripe.position.set(-0.04, 0.122, -0.78);
  stripe.rotation.y = 0.04;
  g.add(stripe);

  return g;
}

/**
 * Slatted teak patio chair peeking on the back-right side behind the table.
 */
function buildTeakChair(castShadow: boolean, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // Rear vertical posts (bottom at PATIO_Y = -6.4 relative to TABLE_TOP_Y = 0)
  const height = 8.4;
  const legGeo = new THREE.BoxGeometry(0.28, height, 0.28);
  const backL = new THREE.Mesh(legGeo, mat);
  backL.position.set(-1.3, height * 0.5, -1.2);
  backL.rotation.x = -0.14;
  const backR = new THREE.Mesh(legGeo, mat);
  backR.position.set(1.3, height * 0.5, -1.2);
  backR.rotation.x = -0.14;
  backL.castShadow = castShadow;
  backR.castShadow = castShadow;
  g.add(backL, backR);

  // Horizontal backrest slats
  const slatGeo = new THREE.BoxGeometry(2.7, 0.34, 0.12);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(slatGeo, mat);
    const t = i / 3;
    slat.position.set(0, 5.2 + t * 2.55, -1.35 - t * 0.36);
    slat.rotation.x = -0.14;
    slat.castShadow = castShadow;
    slat.receiveShadow = true;
    g.add(slat);
  }

  // Front legs & seat frame
  const frontLegGeo = new THREE.BoxGeometry(0.26, 4.1, 0.26);
  const fL = new THREE.Mesh(frontLegGeo, mat);
  fL.position.set(-1.3, 2.05, 1.15);
  const fR = new THREE.Mesh(frontLegGeo, mat);
  fR.position.set(1.3, 2.05, 1.15);
  g.add(fL, fR);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.2, 2.65), mat);
  seat.position.set(0, 4.05, -0.05);
  seat.receiveShadow = true;
  g.add(seat);

  return g;
}

/**
 * Small distant Tuscan villa silhouette on a sunny far hill beyond the pond.
 */
function buildDistantVilla(): THREE.Group {
  const g = new THREE.Group();
  const stucco = new THREE.MeshStandardMaterial({ color: '#dccab0', roughness: 0.94 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#a86144', roughness: 0.9 });

  const main = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 3.8), stucco);
  main.position.y = 1.6;
  g.add(main);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.5, 4), roofMat);
  roof.position.y = 3.95;
  roof.rotation.y = Math.PI * 0.25;
  roof.scale.set(1.12, 1, 0.8);
  g.add(roof);

  const wing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 2.8), stucco);
  wing.position.set(3.8, 1.1, 0.4);
  g.add(wing);

  const wingRoof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.1, 4), roofMat);
  wingRoof.position.set(3.8, 2.75, 0.4);
  wingRoof.rotation.y = Math.PI * 0.25;
  g.add(wingRoof);

  return g;
}

export class SereneTableEnvironment {
  public root = new THREE.Group();
  private tableGroup = new THREE.Group();
  private wallGroup = new THREE.Group();
  private tableTextures: MaterialTextureSet;
  private patioTex: THREE.CanvasTexture;
  private ceramicTex: THREE.CanvasTexture;
  private stoneWallTex: THREE.CanvasTexture;
  private copingTex: THREE.CanvasTexture;
  private motes: THREE.Points | null = null;
  private moteBasePositions: Float32Array | null = null;
  private castShadow: boolean;
  private skyDispose: () => void;
  private disposables: Array<{ dispose: () => void }> = [];

  constructor(maxAnisotropy: number, castShadow: boolean, sunDir: THREE.Vector3) {
    this.castShadow = castShadow;
    this.tableTextures = createTablePlankTextures(maxAnisotropy);
    this.patioTex = createStonePatioTexture(maxAnisotropy);
    this.ceramicTex = createSpeckledCeramicTexture();
    this.stoneWallTex = createStoneWallTexture(maxAnisotropy);
    this.copingTex = createTerracottaCopingTexture(maxAnisotropy);

    // 1. Soft Tuscan golden-hour sky dome
    const sky = createSkyDome(sunDir);
    this.root.add(sky.mesh);
    this.skyDispose = sky.dispose;

    // 2. Rustic terracotta brick patio pavers beneath the table
    const patioGeo = new THREE.CylinderGeometry(30, 30, 0.5, 48);
    const patioMat = new THREE.MeshStandardMaterial({
      map: this.patioTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const patio = new THREE.Mesh(patioGeo, patioMat);
    patio.position.y = PATIO_Y - 0.25;
    patio.receiveShadow = true;
    this.root.add(patio);
    this.disposables.push(patioGeo, patioMat);

    // 3. Rolling green Tuscan valley hills with subtle vineyard rows
    this.buildRollingHills();

    // 4. Calm reflective oval pond catching golden sky light
    const pondGeo = new THREE.CircleGeometry(24, 48);
    pondGeo.rotateX(-Math.PI / 2);
    const pondMat = new THREE.MeshPhysicalMaterial({
      color: '#88abbb',
      roughness: 0.14,
      metalness: 0.16,
      clearcoat: 0.92,
      clearcoatRoughness: 0.1,
    });
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.position.set(10, PATIO_Y - 2.1, -50);
    pond.scale.set(1.65, 1, 0.62);
    this.root.add(pond);
    this.disposables.push(pondGeo, pondMat);

    // 5. Distant Tuscan farmhouse villa on a sunlit hill behind the pond
    const villa = buildDistantVilla();
    villa.position.set(-22, PATIO_Y + 6.4, -76);
    villa.rotation.y = 0.25;
    this.root.add(villa);
    villa.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        this.disposables.push(m.geometry, m.material as THREE.Material);
      }
    });

    // 6. Midground olive groves, cypress avenues, and framing terrace trees
    this.buildTreeGroves();
    this.buildFramingFoliage();

    // 7. Delicate sunlit dust motes/pollen drifting gently on the right side
    this.buildFloatingMotes();

    // 8. Low stone terrace wall + terracotta coping & ledge props (scales outside the table)
    this.root.add(this.wallGroup);

    // 9. Dynamically sized slatted weathered teak table & chair
    this.root.add(this.tableGroup);
  }

  private buildRollingHills(): void {
    const geo = new THREE.PlaneGeometry(250, 250, 84, 84);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cLow = new THREE.Color('#667e47');
    const cMid = new THREE.Color('#7a9254');
    const cVine = new THREE.Color('#8c9e5e');
    const cHigh = new THREE.Color('#97a77b');
    const cTmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const dist = Math.hypot(x, z);

      // Gentle depression where the calm pond sits
      const pondDist = Math.hypot((x - 10) * 0.65, z + 50);
      const pondDip = pondDist < 34 ? Math.cos((pondDist / 34) * Math.PI * 0.5) * 3.0 : 0;

      // Soft rolling Mediterranean valley undulations
      const wave =
        Math.sin(x * 0.036) * 2.5 +
        Math.cos(z * 0.044 + 0.9) * 2.8 +
        Math.sin((x + z) * 0.025) * 3.3;
      const rimLift = THREE.MathUtils.smoothstep(dist, 30, 118) * 10.2;
      const flattenUnderPatio = THREE.MathUtils.smoothstep(dist, 24, 38);

      const y = PATIO_Y - 1.1 + flattenUnderPatio * (wave + rimLift - 0.5) - pondDip;
      pos.setY(i, y);

      const hNorm = THREE.MathUtils.clamp((y - (PATIO_Y - 3)) / 14, 0, 1);
      if (hNorm < 0.5) cTmp.copy(cLow).lerp(cMid, hNorm * 2);
      else cTmp.copy(cMid).lerp(cHigh, (hNorm - 0.5) * 2);

      // Subtle vineyard striping across the midground hills behind the wall
      if (z < -26 && z > -78 && pondDist > 21) {
        const stripe = Math.sin(x * 0.85 + z * 0.42);
        if (stripe > 0.25) cTmp.lerp(cVine, 0.42);
        else if (stripe < -0.35) cTmp.lerp(cLow, 0.24);
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
    });
    const terrain = new THREE.Mesh(geo, mat);
    this.root.add(terrain);
    this.disposables.push(geo, mat);
  }

  private buildTreeGroves(): void {
    const rand = seededRand(242);
    const oliveCount = 30;
    const cypressCount = 28;
    const total = oliveCount + cypressCount;

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 3.2, 8);
    trunkGeo.translate(0, 1.6, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b5744', roughness: 0.95 });

    const oliveGeo = new THREE.SphereGeometry(2.35, 14, 12);
    oliveGeo.scale(1.18, 0.72, 1.1);
    oliveGeo.translate(0, 4.1, 0);

    const cypressPts = [
      new THREE.Vector2(0.18, 0),
      new THREE.Vector2(0.75, 0.8),
      new THREE.Vector2(1.05, 2.2),
      new THREE.Vector2(0.92, 4.2),
      new THREE.Vector2(0.62, 6.2),
      new THREE.Vector2(0.28, 7.6),
      new THREE.Vector2(0, 8.2),
    ];
    const cypressGeo = new THREE.LatheGeometry(cypressPts, 10);
    cypressGeo.translate(0, 1.2, 0);

    const foliageMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      metalness: 0.0,
    });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, total);
    const olives = new THREE.InstancedMesh(oliveGeo, foliageMat, oliveCount);
    const olivesSub = new THREE.InstancedMesh(oliveGeo, foliageMat, oliveCount);
    const cypresses = new THREE.InstancedMesh(cypressGeo, foliageMat, cypressCount);

    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const scl = new THREE.Vector3();
    const tint = new THREE.Color();

    let ti = 0;
    let oi = 0;
    let ci = 0;
    for (let i = 0; i < total; i++) {
      const isCypress = i >= oliveCount;
      const angle = isCypress
        ? ((i - oliveCount) / cypressCount) * Math.PI * 2 + (rand() - 0.5) * 0.25
        : (i / oliveCount) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const dist = isCypress ? 46 + rand() * 36 : 29 + rand() * 16;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;

      // Keep pond & villa open for clean vista sightline
      if (Math.hypot((x - 10) * 0.65, z + 50) < 22) continue;
      if (Math.hypot(x + 22, z + 76) < 9) continue;

      const hillBoost = THREE.MathUtils.smoothstep(dist, 30, 110) * 7.2;
      const y = PATIO_Y - 1.1 + hillBoost + Math.sin(x * 0.036) * 1.2;
      const s = 0.8 + rand() * 0.62;

      pos.set(x, y, z);
      euler.set((rand() - 0.5) * 0.04, rand() * Math.PI * 2, (rand() - 0.5) * 0.04);
      quat.setFromEuler(euler);
      scl.set(s, s * (0.9 + rand() * 0.25), s);
      mat4.compose(pos, quat, scl);

      if (isCypress && ci < cypressCount) {
        trunks.setMatrixAt(ti++, mat4);
        cypresses.setMatrixAt(ci, mat4);
        tint.setHSL(0.28 + (rand() - 0.5) * 0.03, 0.24 + rand() * 0.08, 0.27 + rand() * 0.07);
        cypresses.setColorAt(ci, tint);
        ci++;
      } else if (!isCypress && oi < oliveCount) {
        trunks.setMatrixAt(ti++, mat4);
        olives.setMatrixAt(oi, mat4);
        tint.setHSL(0.22 + (rand() - 0.5) * 0.04, 0.2 + rand() * 0.08, 0.44 + rand() * 0.08);
        olives.setColorAt(oi, tint);

        pos.set(x + (rand() - 0.5) * 2.1 * s, y + 0.35 * s, z + (rand() - 0.5) * 2.1 * s);
        scl.set(s * 0.78, s * 0.72, s * 0.78);
        mat4.compose(pos, quat, scl);
        olivesSub.setMatrixAt(oi, mat4);
        olivesSub.setColorAt(oi, tint.clone().offsetHSL(0, 0, 0.04));
        oi++;
      }
    }

    trunks.count = ti;
    trunks.instanceMatrix.needsUpdate = true;
    olives.count = oi;
    olives.instanceMatrix.needsUpdate = true;
    if (olives.instanceColor) olives.instanceColor.needsUpdate = true;
    olivesSub.count = oi;
    olivesSub.instanceMatrix.needsUpdate = true;
    if (olivesSub.instanceColor) olivesSub.instanceColor.needsUpdate = true;
    cypresses.count = ci;
    cypresses.instanceMatrix.needsUpdate = true;
    if (cypresses.instanceColor) cypresses.instanceColor.needsUpdate = true;

    this.root.add(trunks, olives, olivesSub, cypresses);
    this.disposables.push(trunkGeo, trunkMat, oliveGeo, cypressGeo, foliageMat);
  }

  /**
   * Lush foreground/perimeter Tuscan framing trees just outside the terrace wall:
   * tall slender cypress on the far left & spreading olive canopy on the back-right.
   */
  private buildFramingFoliage(): void {
    const cypressPts = [
      new THREE.Vector2(0.25, 0),
      new THREE.Vector2(1.05, 1.8),
      new THREE.Vector2(1.38, 5.2),
      new THREE.Vector2(1.18, 9.6),
      new THREE.Vector2(0.75, 13.8),
      new THREE.Vector2(0.32, 16.5),
      new THREE.Vector2(0, 18.0),
    ];
    const cyGeo = new THREE.LatheGeometry(cypressPts, 12);
    const cyMat = new THREE.MeshStandardMaterial({ color: '#455c31', roughness: 0.94 });
    const leftCypress = new THREE.Mesh(cyGeo, cyMat);
    leftCypress.position.set(-22, PATIO_Y - 0.5, -24);
    this.root.add(leftCypress);
    this.disposables.push(cyGeo, cyMat);

    // Tall olive tree behind the right terrace wall framing the sky
    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.72, 13.5, 10);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b5542', roughness: 0.95 });
    const oliveTrunk = new THREE.Mesh(trunkGeo, trunkMat);
    oliveTrunk.position.set(19.5, PATIO_Y + 6.4, -22);
    oliveTrunk.rotation.z = 0.24;
    this.root.add(oliveTrunk);

    const puffGeo = new THREE.SphereGeometry(3.4, 14, 12);
    const oliveMatA = new THREE.MeshStandardMaterial({ color: '#687d4b', roughness: 0.92 });
    const oliveMatB = new THREE.MeshStandardMaterial({ color: '#7c915b', roughness: 0.92 });
    const offsets: [number, number, number, number, boolean][] = [
      [15.8, PATIO_Y + 14.5, -21, 1.15, true],
      [19.2, PATIO_Y + 15.8, -22.5, 1.32, false],
      [12.6, PATIO_Y + 13.6, -20.2, 0.92, true],
      [22.4, PATIO_Y + 13.8, -21.5, 1.05, false],
    ];
    for (const [x, y, z, s, alt] of offsets) {
      const m = new THREE.Mesh(puffGeo, alt ? oliveMatA : oliveMatB);
      m.position.set(x, y, z);
      m.scale.set(s * 1.18, s * 0.78, s * 1.0);
      this.root.add(m);
    }

    // Lush low olive/rosemary shrubs hugging the outer left stone wall
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#536c39', roughness: 0.95 });
    const shrubGeo = new THREE.SphereGeometry(2.1, 12, 10);
    const sPos: [number, number, number, number][] = [
      [-19, PATIO_Y + 2.1, -11, 1.15],
      [-18.5, PATIO_Y + 2.8, -14.5, 0.98],
      [-21, PATIO_Y + 1.8, -8, 0.9],
    ];
    for (const [x, y, z, s] of sPos) {
      const m = new THREE.Mesh(shrubGeo, shrubMat);
      m.position.set(x, y, z);
      m.scale.set(s * 1.1, s * 0.85, s * 1.05);
      this.root.add(m);
    }

    this.disposables.push(trunkGeo, trunkMat, puffGeo, oliveMatA, oliveMatB, shrubGeo, shrubMat);
  }

  private buildFloatingMotes(): void {
    const count = 88;
    const rand = seededRand(909);
    const positions = new Float32Array(count * 3);
    this.moteBasePositions = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = i < count * 0.65 ? 3.5 + rand() * 14 : (rand() - 0.5) * 32;
      const y = 0.6 + rand() * 8.2;
      const z = (rand() - 0.5) * 28 - 1.5;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      this.moteBasePositions[i * 3] = x;
      this.moteBasePositions[i * 3 + 1] = y;
      this.moteBasePositions[i * 3 + 2] = z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#ffefc2',
      size: 0.14,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.motes = new THREE.Points(geo, mat);
    this.root.add(this.motes);
    this.disposables.push(geo, mat);
  }

  public update(elapsed: number, reducedMotion: boolean): void {
    if (reducedMotion || !this.motes || !this.moteBasePositions) return;
    const attr = this.motes.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    const count = arr.length / 3;
    for (let i = 0; i < count; i++) {
      const b = i * 3;
      const phase = i * 0.73;
      arr[b] = this.moteBasePositions[b] + Math.sin(elapsed * 0.32 + phase) * 0.55;
      arr[b + 1] = this.moteBasePositions[b + 1] + Math.cos(elapsed * 0.25 + phase * 1.3) * 0.38;
      arr[b + 2] = this.moteBasePositions[b + 2] + Math.sin(elapsed * 0.28 + phase * 0.7) * 0.45;
    }
    attr.needsUpdate = true;
  }

  private clearGroup(group: THREE.Group): void {
    while (group.children.length > 0) {
      const obj = group.children[0];
      group.remove(obj);
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }
  }

  /**
   * Rebuilds the low Tuscan stone terrace wall capped with terracotta brick coping
   * and anchors the slatted teak table, chair, ledge ceramics & folded linen around the board.
   */
  public rebuildTable(boardW: number, boardD: number): void {
    this.clearGroup(this.tableGroup);
    this.clearGroup(this.wallGroup);

    const tableW = boardW + 6.4;
    const tableD = boardD + 4.4;
    const topThickness = 0.44;

    // 1. Weathered slatted matte teak tabletop (top surface flush at TABLE_TOP_Y = -0.025)
    const topShape = createRoundedRectShape(tableW, tableD, 0.22);
    const topGeo = new THREE.ExtrudeGeometry(topShape, {
      depth: topThickness,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
      curveSegments: 8,
    });
    topGeo.rotateX(Math.PI / 2);
    const uvAttr = topGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, uvAttr.getX(i) * 0.085, uvAttr.getY(i) * 0.085);
    }
    uvAttr.needsUpdate = true;

    const teakMat = new THREE.MeshStandardMaterial({
      map: this.tableTextures.albedo,
      roughnessMap: this.tableTextures.roughness,
      bumpMap: this.tableTextures.bump,
      bumpScale: 0.028,
      roughness: 0.94,
      metalness: 0.0,
    });
    const topMesh = new THREE.Mesh(topGeo, teakMat);
    topMesh.position.y = TABLE_TOP_Y - 0.06;
    topMesh.castShadow = this.castShadow;
    topMesh.receiveShadow = true;
    this.tableGroup.add(topMesh);

    const slabBottomY = TABLE_TOP_Y - 0.06 - topThickness - 0.06;

    // 2. Sturdy weathered teak apron frame & square legs (matching the reference photo)
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#6b4c32',
      roughness: 0.92,
      metalness: 0.0,
    });
    const apronH = 0.56;
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(tableW - 1.5, apronH, tableD - 1.5),
      frameMat,
    );
    apron.position.y = slabBottomY - apronH * 0.5;
    apron.castShadow = this.castShadow;
    apron.receiveShadow = true;
    this.tableGroup.add(apron);

    const legH = slabBottomY - PATIO_Y;
    const legGeo = new THREE.BoxGeometry(0.68, legH, 0.68);
    const lx = tableW / 2 - 1.1;
    const lz = tableD / 2 - 1.0;
    const legCoords: [number, number][] = [
      [-lx, -lz],
      [lx, -lz],
      [-lx, lz],
      [lx, lz],
    ];
    for (const [px, pz] of legCoords) {
      const leg = new THREE.Mesh(legGeo, frameMat);
      leg.position.set(px, PATIO_Y + legH * 0.5, pz);
      leg.castShadow = this.castShadow;
      leg.receiveShadow = true;
      this.tableGroup.add(leg);
    }

    // Lower teak stretcher rails uniting left and right leg pairs
    const railY = PATIO_Y + 1.45;
    const railGeoSide = new THREE.BoxGeometry(0.32, 0.34, tableD - 2.1);
    const railL = new THREE.Mesh(railGeoSide, frameMat);
    railL.position.set(-lx, railY, 0);
    const railR = new THREE.Mesh(railGeoSide, frameMat);
    railR.position.set(lx, railY, 0);
    this.tableGroup.add(railL, railR);

    // 3. Softly folded beige linen napkin on the right margin of the table beside the board
    const linen = buildFoldedLinen(this.castShadow);
    linen.position.set(tableW / 2 - 1.45, TABLE_TOP_Y, 0.8);
    linen.rotation.y = -0.14;
    this.tableGroup.add(linen);

    // 4. Slatted teak patio chair partially peeking on the back-right side behind the table
    const chair = buildTeakChair(this.castShadow, frameMat);
    chair.position.set(tableW / 2 + 1.35, PATIO_Y, -(tableD / 2 - 0.85));
    chair.rotation.y = -0.78;
    this.tableGroup.add(chair);

    // 5. Low weathered Tuscan stone terrace wall capped with terracotta brick coping
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.stoneWallTex,
      roughness: 0.96,
      metalness: 0.0,
    });
    const copingMat = new THREE.MeshStandardMaterial({
      map: this.copingTex,
      roughness: 0.9,
      metalness: 0.0,
    });

    const wallZ = -(tableD / 2 + 4.4);
    const wallTopY = TABLE_TOP_Y + 1.45;
    const wallH = wallTopY - PATIO_Y;
    const wallSpan = Math.max(46, tableW + 22);
    const wallThick = 1.65;
    const copingH = 0.38;

    // Back main low stone wall
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallSpan, wallH - copingH, wallThick),
      wallMat,
    );
    backWall.position.set(0, PATIO_Y + (wallH - copingH) * 0.5, wallZ);
    backWall.receiveShadow = true;
    this.wallGroup.add(backWall);

    const backCoping = new THREE.Mesh(
      new THREE.BoxGeometry(wallSpan + 0.5, copingH, wallThick + 0.36),
      copingMat,
    );
    backCoping.position.set(0, wallTopY - copingH * 0.5, wallZ);
    backCoping.castShadow = this.castShadow;
    backCoping.receiveShadow = true;
    this.wallGroup.add(backCoping);

    // Side return wing wall on the right for crisp patio framing
    const wingLen = 20;
    const wingX = tableW / 2 + 6.4;
    const rightWall = new THREE.Mesh(
      new THREE.BoxGeometry(wallThick, wallH - copingH, wingLen),
      wallMat,
    );
    rightWall.position.set(wingX, PATIO_Y + (wallH - copingH) * 0.5, wallZ + wingLen * 0.5);
    rightWall.receiveShadow = true;
    this.wallGroup.add(rightWall);

    const rightCoping = new THREE.Mesh(
      new THREE.BoxGeometry(wallThick + 0.36, copingH, wingLen + 0.4),
      copingMat,
    );
    rightCoping.position.set(wingX, wallTopY - copingH * 0.5, wallZ + wingLen * 0.5);
    rightCoping.receiveShadow = true;
    this.wallGroup.add(rightCoping);

    // Ledge props resting cleanly on the terracotta coping (matching the reference photo)
    const bowl = buildTerracottaBowl(this.castShadow);
    bowl.position.set(-tableW * 0.14, wallTopY, wallZ);
    bowl.scale.setScalar(1.38);
    this.wallGroup.add(bowl);

    const pitcher = buildStonewarePitcher(this.castShadow, this.ceramicTex);
    pitcher.position.set(tableW * 0.34, wallTopY, wallZ + 0.05);
    pitcher.rotation.y = 0.42;
    pitcher.scale.setScalar(1.22);
    this.wallGroup.add(pitcher);

    const agave = buildPottedAgave(this.castShadow);
    agave.position.set(wingX, wallTopY, wallZ + 3.6);
    agave.scale.setScalar(1.24);
    this.wallGroup.add(agave);
  }

  public dispose(): void {
    this.skyDispose();
    this.tableTextures.dispose();
    this.patioTex.dispose();
    this.ceramicTex.dispose();
    this.stoneWallTex.dispose();
    this.copingTex.dispose();
    for (const d of this.disposables) d.dispose();
    this.clearGroup(this.tableGroup);
    this.clearGroup(this.wallGroup);
  }
}
