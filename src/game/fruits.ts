import * as THREE from 'three';
import {
  createAppleTexture,
  createContactShadowTexture,
  createOrangeBumpTexture,
  createPineappleTextures,
  createWatermelonTexture,
} from './textures';
import { FruitType } from './types';

export interface FruitModelLibrary {
  banana: THREE.Group;
  orange: THREE.Group;
  apple: THREE.Group;
  pineapple: THREE.Group;
  watermelon: THREE.Group;
  dispose: () => void;
}

function createLeafGeometry(length = 0.24, width = 0.11): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(width, length * 0.45, 0, length);
  shape.quadraticCurveTo(-width, length * 0.45, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function addShadowDisc(parent: THREE.Group, shadowTex: THREE.CanvasTexture, scale = 0.95): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(scale, scale);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.015;
  parent.add(mesh);
  return mesh;
}

/**
 * Builds sculpted multi-part realistic 3D models for Banana, Orange, Apple, Pineapple, and rare Watermelon.
 * All models pivot cleanly at bottom-center (y = 0) so they sit naturally on the board.
 */
export function createFruitModelLibrary(castShadow: boolean): FruitModelLibrary {
  const disposables: Array<{ dispose: () => void }> = [];
  const shadowTex = createContactShadowTexture();
  const appleTex = createAppleTexture();
  const orangeBump = createOrangeBumpTexture();
  const pineappleTex = createPineappleTextures();
  const watermelonTex = createWatermelonTexture();
  disposables.push(shadowTex, appleTex, orangeBump, pineappleTex, watermelonTex);

  const stemMat = new THREE.MeshStandardMaterial({
    color: '#5c3a21',
    roughness: 0.88,
    metalness: 0.0,
  });
  const leafMat = new THREE.MeshStandardMaterial({
    color: '#3f8a2b',
    roughness: 0.56,
    metalness: 0.0,
  });
  disposables.push(stemMat, leafMat);

  // 1. APPLE
  const apple = new THREE.Group();
  const appleShadow = addShadowDisc(apple, shadowTex, 0.96);
  disposables.push(appleShadow.geometry, appleShadow.material as THREE.Material);

  const appleProfile = [
    new THREE.Vector2(0.0, 0.04),
    new THREE.Vector2(0.11, 0.01),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.35, 0.17),
    new THREE.Vector2(0.37, 0.34),
    new THREE.Vector2(0.31, 0.51),
    new THREE.Vector2(0.18, 0.59),
    new THREE.Vector2(0.07, 0.57),
    new THREE.Vector2(0.0, 0.52),
  ];
  const appleBodyGeo = new THREE.LatheGeometry(appleProfile, 36);
  const appleBodyMat = new THREE.MeshPhysicalMaterial({
    map: appleTex,
    roughness: 0.28,
    metalness: 0.02,
    clearcoat: 0.62,
    clearcoatRoughness: 0.22,
  });
  const appleBody = new THREE.Mesh(appleBodyGeo, appleBodyMat);
  appleBody.castShadow = castShadow;
  appleBody.receiveShadow = true;
  apple.add(appleBody);

  const appleStemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.51, 0),
    new THREE.Vector3(0.02, 0.62, 0.01),
    new THREE.Vector3(0.06, 0.72, 0.02),
  ]);
  const appleStemGeo = new THREE.TubeGeometry(appleStemCurve, 12, 0.022, 8, false);
  const appleStem = new THREE.Mesh(appleStemGeo, stemMat);
  appleStem.castShadow = castShadow;
  apple.add(appleStem);

  const appleLeafGeo = createLeafGeometry(0.24, 0.1);
  const appleLeaf = new THREE.Mesh(appleLeafGeo, leafMat);
  appleLeaf.position.set(0.02, 0.61, 0.01);
  appleLeaf.rotation.set(0.32, -0.5, -0.35);
  appleLeaf.castShadow = castShadow;
  apple.add(appleLeaf);
  disposables.push(appleBodyGeo, appleBodyMat, appleStemGeo, appleLeafGeo);

  // 2. ORANGE
  const orange = new THREE.Group();
  const orangeShadow = addShadowDisc(orange, shadowTex, 0.96);
  disposables.push(orangeShadow.geometry, orangeShadow.material as THREE.Material);

  const orangeGeo = new THREE.SphereGeometry(0.35, 36, 28);
  orangeGeo.scale(1.02, 0.94, 1.02);
  const orangeMat = new THREE.MeshStandardMaterial({
    color: '#f97316',
    roughness: 0.48,
    metalness: 0.0,
    bumpMap: orangeBump,
    bumpScale: 0.022,
  });
  const orangeBody = new THREE.Mesh(orangeGeo, orangeMat);
  orangeBody.position.y = 0.32;
  orangeBody.castShadow = castShadow;
  orangeBody.receiveShadow = true;
  orange.add(orangeBody);

  const calyxGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.04, 6);
  const calyx = new THREE.Mesh(calyxGeo, leafMat);
  calyx.position.y = 0.65;
  orange.add(calyx);

  const oLeafGeo = createLeafGeometry(0.21, 0.08);
  const oLeaf = new THREE.Mesh(oLeafGeo, leafMat);
  oLeaf.position.set(0.02, 0.66, 0);
  oLeaf.rotation.set(0.24, 0.85, -0.2);
  orange.add(oLeaf);
  disposables.push(orangeGeo, orangeMat, calyxGeo, oLeafGeo);

  // 3. BANANA
  const banana = new THREE.Group();
  const bananaShadow = addShadowDisc(banana, shadowTex, 1.05);
  disposables.push(bananaShadow.geometry, bananaShadow.material as THREE.Material);

  const bananaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.34, 0.46, 0.0),
    new THREE.Vector3(-0.18, 0.24, 0.0),
    new THREE.Vector3(0.06, 0.16, 0.0),
    new THREE.Vector3(0.28, 0.26, 0.0),
    new THREE.Vector3(0.4, 0.44, 0.0),
  ]);
  const bananaGeo = new THREE.TubeGeometry(bananaCurve, 28, 0.125, 16, false);
  const bPos = bananaGeo.attributes.position as THREE.BufferAttribute;
  const _center = new THREE.Vector3();
  const _vert = new THREE.Vector3();
  for (let i = 0; i < bPos.count; i++) {
    const ring = Math.floor(i / 17);
    const t = ring / 28;
    const taper = Math.pow(Math.sin(t * Math.PI), 0.48) * 0.88 + 0.14;
    bananaCurve.getPoint(t, _center);
    _vert.fromBufferAttribute(bPos, i).sub(_center).multiplyScalar(taper).add(_center);
    bPos.setXYZ(i, _vert.x, _vert.y, _vert.z);
  }
  bananaGeo.computeVertexNormals();

  const bananaMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.46,
    metalness: 0.0,
  });
  const bananaBody = new THREE.Mesh(bananaGeo, bananaMat);
  bananaBody.position.y = 0.09;
  bananaBody.castShadow = castShadow;
  bananaBody.receiveShadow = true;
  banana.add(bananaBody);

  const bTipGeo = new THREE.CylinderGeometry(0.032, 0.04, 0.1, 10);
  const bStem = new THREE.Mesh(bTipGeo, stemMat);
  bStem.position.set(-0.37, 0.59, 0);
  bStem.rotation.z = -0.62;
  banana.add(bStem);

  const bCap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), stemMat);
  bCap.position.set(0.4, 0.53, 0);
  banana.add(bCap);
  disposables.push(bananaGeo, bananaMat, bTipGeo, bCap.geometry);

  // 4. PINEAPPLE
  const pineapple = new THREE.Group();
  const pineShadow = addShadowDisc(pineapple, shadowTex, 1.0);
  disposables.push(pineShadow.geometry, pineShadow.material as THREE.Material);

  const pineProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.15, 0.02),
    new THREE.Vector2(0.26, 0.14),
    new THREE.Vector2(0.29, 0.31),
    new THREE.Vector2(0.27, 0.46),
    new THREE.Vector2(0.18, 0.57),
    new THREE.Vector2(0.08, 0.61),
    new THREE.Vector2(0.0, 0.61),
  ];
  const pineGeo = new THREE.LatheGeometry(pineProfile, 32);
  const pineMat = new THREE.MeshStandardMaterial({
    map: pineappleTex.albedo,
    bumpMap: pineappleTex.bump,
    bumpScale: 0.032,
    roughness: 0.62,
    metalness: 0.0,
  });
  const pineBody = new THREE.Mesh(pineGeo, pineMat);
  pineBody.castShadow = castShadow;
  pineBody.receiveShadow = true;
  pineapple.add(pineBody);

  const frondGeo = createLeafGeometry(0.32, 0.068);
  const frondMat = new THREE.MeshStandardMaterial({
    color: '#2d7a2b',
    roughness: 0.58,
    metalness: 0.0,
  });
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const f = new THREE.Mesh(frondGeo, frondMat);
    f.position.y = 0.59;
    f.rotation.order = 'YXZ';
    f.rotation.y = angle;
    f.rotation.x = 0.95;
    f.castShadow = castShadow;
    pineapple.add(f);
  }
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2 + 0.3;
    const f = new THREE.Mesh(frondGeo, leafMat);
    f.scale.set(0.75, 0.85, 0.85);
    f.position.y = 0.61;
    f.rotation.order = 'YXZ';
    f.rotation.y = angle;
    f.rotation.x = 0.42;
    f.castShadow = castShadow;
    pineapple.add(f);
  }
  disposables.push(pineGeo, pineMat, frondGeo, frondMat);

  // 5. RARE WATERMELON (vibrant juicy red wedge resting on curved striped green rind with seeds)
  const watermelon = new THREE.Group();
  const melonShadow = addShadowDisc(watermelon, shadowTex, 1.18);
  disposables.push(melonShadow.geometry, melonShadow.material as THREE.Material);

  const sliceRindGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.16, 36, 1, false, Math.PI, Math.PI);
  sliceRindGeo.rotateX(Math.PI / 2);
  const sliceRindMat = new THREE.MeshStandardMaterial({
    map: watermelonTex,
    roughness: 0.42,
    metalness: 0.0,
  });
  const sliceRind = new THREE.Mesh(sliceRindGeo, sliceRindMat);
  sliceRind.position.set(0, 0.48, 0);
  sliceRind.castShadow = castShadow;
  sliceRind.receiveShadow = true;
  watermelon.add(sliceRind);

  const pithGeo = new THREE.CylinderGeometry(0.415, 0.415, 0.168, 32, 1, false, Math.PI, Math.PI);
  pithGeo.rotateX(Math.PI / 2);
  const pithMat = new THREE.MeshStandardMaterial({
    color: '#d9f2cc',
    roughness: 0.56,
  });
  const pith = new THREE.Mesh(pithGeo, pithMat);
  pith.position.set(0, 0.48, 0);
  watermelon.add(pith);

  const fleshGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.176, 32, 1, false, Math.PI, Math.PI);
  fleshGeo.rotateX(Math.PI / 2);
  const fleshMat = new THREE.MeshPhysicalMaterial({
    color: '#e11d48',
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: 0.35,
    clearcoatRoughness: 0.3,
  });
  const flesh = new THREE.Mesh(fleshGeo, fleshMat);
  flesh.position.set(0, 0.48, 0);
  flesh.castShadow = castShadow;
  watermelon.add(flesh);

  // Tiny glossy dark teardrop seeds scattered neatly on both faces
  const seedGeo = new THREE.SphereGeometry(0.022, 10, 8);
  seedGeo.scale(0.75, 1.35, 0.55);
  const seedMat = new THREE.MeshStandardMaterial({ color: '#1b1411', roughness: 0.28 });
  const seedCoords: [number, number][] = [
    [-0.18, 0.39],
    [-0.06, 0.31],
    [0.08, 0.32],
    [0.19, 0.41],
    [0.0, 0.41],
  ];
  for (const [sx, sy] of seedCoords) {
    const sF = new THREE.Mesh(seedGeo, seedMat);
    sF.position.set(sx, sy, 0.088);
    const sB = new THREE.Mesh(seedGeo, seedMat);
    sB.position.set(sx, sy, -0.088);
    watermelon.add(sF, sB);
  }

  // Slight joyful lean so the slice catches warm sunlight cleanly
  watermelon.rotation.x = -0.14;
  watermelon.position.y = 0.02;

  disposables.push(sliceRindGeo, sliceRindMat, pithGeo, pithMat, fleshGeo, fleshMat, seedGeo, seedMat);

  return {
    banana,
    orange,
    apple,
    pineapple,
    watermelon,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function getFruitGroup(lib: FruitModelLibrary, type: FruitType): THREE.Group {
  return lib[type];
}
