import * as THREE from 'three';

export interface MaterialTextureSet {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Generates a continuous, plain natural grass lawn texture ("Grass Lands")
 * with soft organic sunlit variation and fine grass blades — no grid boxes or stripes.
 */
export function createGrassBoardTextures(
  _cols: number,
  _rows: number,
  maxAnisotropy: number,
): MaterialTextureSet {
  const size = 1024;
  const rand = seededRand(4217);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Smooth continuous lush green base (no boxes or checkerboard)
  aCtx.fillStyle = '#568c32';
  aCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#e0e0e0';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Broad soft organic sunlight & shade drift across the plain lawn
  for (let i = 0; i < 48; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const radius = 90 + rand() * 190;
    const grad = aCtx.createRadialGradient(cx, cy, 8, cx, cy, radius);
    const warm = rand() > 0.45;
    grad.addColorStop(0, warm ? 'rgba(118, 174, 62, 0.16)' : 'rgba(46, 86, 26, 0.16)');
    grad.addColorStop(1, 'rgba(86, 140, 50, 0)');
    aCtx.fillStyle = grad;
    aCtx.beginPath();
    aCtx.arc(cx, cy, radius, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Fine organic grass blades layered evenly across the entire plain surface
  for (let i = 0; i < 10500; i++) {
    const bx = rand() * size;
    const by = rand() * size;
    const len = 4 + rand() * 9;
    const angle = (rand() - 0.5) * 0.72;
    const tone = rand();
    if (tone > 0.62) aCtx.strokeStyle = 'rgba(150, 208, 86, 0.22)';
    else if (tone > 0.28) aCtx.strokeStyle = 'rgba(72, 126, 36, 0.18)';
    else aCtx.strokeStyle = 'rgba(34, 68, 18, 0.2)';

    aCtx.lineWidth = 0.8 + rand() * 0.85;
    aCtx.beginPath();
    aCtx.moveTo(bx, by);
    aCtx.lineTo(bx + Math.sin(angle) * len, by - Math.cos(angle) * len);
    aCtx.stroke();

    if (i % 2 === 0) {
      bCtx.strokeStyle = tone > 0.5 ? 'rgba(192, 192, 192, 0.28)' : 'rgba(86, 86, 86, 0.28)';
      bCtx.lineWidth = 0.9;
      bCtx.beginPath();
      bCtx.moveTo(bx, by);
      bCtx.lineTo(bx + Math.sin(angle) * len, by - Math.cos(angle) * len);
      bCtx.stroke();
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.minFilter = THREE.LinearMipmapLinearFilter;
  albedo.magFilter = THREE.LinearFilter;
  albedo.anisotropy = maxAnisotropy;
  albedo.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.minFilter = THREE.LinearMipmapLinearFilter;
  roughness.magFilter = THREE.LinearFilter;
  roughness.anisotropy = maxAnisotropy;
  roughness.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.minFilter = THREE.LinearMipmapLinearFilter;
  bump.magFilter = THREE.LinearFilter;
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;

  return {
    albedo,
    roughness,
    bump,
    dispose: () => {
      albedo.dispose();
      roughness.dispose();
      bump.dispose();
    },
  };
}

/**
 * Generates a continuous, plain warm hardwood board texture ("Carpenter's Board")
 * with natural flowing wood grain and subtle tonal depth — no grid boxes or checkerboard squares.
 */
export function createWoodBoardTextures(
  maxAnisotropy: number,
  _cols = 16,
  _rows = 16,
): MaterialTextureSet {
  const size = 1024;
  const rand = seededRand(8813);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  // Smooth warm medium walnut-maple hardwood base (no squares or plank seams)
  const baseGrad = aCtx.createLinearGradient(0, 0, size, size);
  baseGrad.addColorStop(0, '#9d6d46');
  baseGrad.addColorStop(0.5, '#a8764d');
  baseGrad.addColorStop(1, '#94643f');
  aCtx.fillStyle = baseGrad;
  aCtx.fillRect(0, 0, size, size);

  rCtx.fillStyle = '#c0c0c0';
  rCtx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, size, size);

  // Soft natural warm/cool tonal drift along the timber grain
  for (let i = 0; i < 36; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 200 + rand() * 340;
    const ry = 36 + rand() * 90;
    aCtx.save();
    aCtx.translate(cx, cy);
    aCtx.scale(1, ry / rx);
    const grad = aCtx.createRadialGradient(0, 0, 8, 0, 0, rx);
    const dark = rand() > 0.5;
    grad.addColorStop(0, dark ? 'rgba(68, 38, 18, 0.14)' : 'rgba(218, 174, 126, 0.12)');
    grad.addColorStop(1, 'rgba(157, 109, 70, 0)');
    aCtx.fillStyle = grad;
    aCtx.beginPath();
    aCtx.arc(0, 0, rx, 0, Math.PI * 2);
    aCtx.fill();
    aCtx.restore();
  }

  // Flowing horizontal wood grain fibers across the full board
  for (let i = 0; i < 240; i++) {
    const yBase = rand() * size;
    const amp = 3 + rand() * 11;
    const freq = 0.004 + rand() * 0.007;
    const phase = rand() * Math.PI * 2;
    const dark = rand() > 0.35;
    const alpha = dark ? 0.07 + rand() * 0.11 : 0.04 + rand() * 0.07;

    aCtx.strokeStyle = dark
      ? `rgba(58, 31, 14, ${alpha.toFixed(3)})`
      : `rgba(222, 180, 134, ${alpha.toFixed(3)})`;
    aCtx.lineWidth = 0.9 + rand() * 2.2;
    aCtx.beginPath();
    for (let x = 0; x <= size; x += 24) {
      const y = yBase + Math.sin(x * freq + phase) * amp;
      if (x === 0) aCtx.moveTo(x, y);
      else aCtx.lineTo(x, y);
    }
    aCtx.stroke();

    if (i % 2 === 0) {
      bCtx.strokeStyle = dark ? 'rgba(92, 92, 92, 0.25)' : 'rgba(168, 168, 168, 0.22)';
      bCtx.lineWidth = 1.1;
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 32) {
        const y = yBase + Math.sin(x * freq + phase) * amp;
        if (x === 0) bCtx.moveTo(x, y);
        else bCtx.lineTo(x, y);
      }
      bCtx.stroke();
    }
  }

  // Fine wood pore flecks for tactile matte realism
  for (let i = 0; i < 2400; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const pw = 5 + rand() * 18;
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(54, 28, 12, 0.08)' : 'rgba(220, 178, 132, 0.06)';
    aCtx.fillRect(px, py, pw, 1);
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.minFilter = THREE.LinearMipmapLinearFilter;
  albedo.magFilter = THREE.LinearFilter;
  albedo.anisotropy = maxAnisotropy;
  albedo.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.minFilter = THREE.LinearMipmapLinearFilter;
  roughness.magFilter = THREE.LinearFilter;
  roughness.anisotropy = maxAnisotropy;
  roughness.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.minFilter = THREE.LinearMipmapLinearFilter;
  bump.magFilter = THREE.LinearFilter;
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;

  return {
    albedo,
    roughness,
    bump,
    dispose: () => {
      albedo.dispose();
      roughness.dispose();
      bump.dispose();
    },
  };
}

/**
 * Generates seamless lush meadow grass for the surrounding open ground plane.
 */
export function createMeadowGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(9911);

  ctx.fillStyle = '#538e36';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 36 + rand() * 85;
    const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
    const warm = rand() > 0.45;
    grad.addColorStop(0, warm ? 'rgba(116, 174, 58, 0.22)' : 'rgba(56, 108, 34, 0.2)');
    grad.addColorStop(1, 'rgba(83, 142, 54, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 2400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 9;
    const tilt = (rand() - 0.5) * 0.8;
    ctx.strokeStyle =
      rand() > 0.5 ? 'rgba(138, 198, 74, 0.26)' : 'rgba(48, 94, 28, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(tilt) * len, y - Math.cos(tilt) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates warm natural cedar wood grain texture for the garden border frame.
 */
export function createWoodBorderTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(513);

  ctx.fillStyle = '#8b5e3c';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 2) {
    const wave = Math.sin(y * 0.08) * 14 + Math.sin(y * 0.21) * 6;
    const dark = rand() > 0.45;
    ctx.strokeStyle = dark
      ? `rgba(92, 56, 32, ${(0.12 + rand() * 0.14).toFixed(3)})`
      : `rgba(176, 128, 86, ${(0.12 + rand() * 0.1).toFixed(3)})`;
    ctx.lineWidth = 1.5 + rand() * 1.5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 32) {
      const py = y + Math.sin((x + wave) * 0.015) * 4;
      if (x === 0) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a consistent, uniform emerald garden green scale texture across the entire snake
 * (no patchy saddle mottling or uneven brightness swings between head and body).
 */
export function createRealisticSnakeTextures(maxAnisotropy: number): MaterialTextureSet {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;

  // Uniform rich emerald base
  aCtx.fillStyle = '#256c2a';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#686868';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#787878';
  rCtx.fillRect(0, 0, size, size);

  const cols = 14;
  const rows = 18;
  const cw = size / cols;
  const rh = size / rows;

  for (let row = -1; row <= rows + 1; row++) {
    const offset = row % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols + 1; col++) {
      const cx = col * cw + offset;
      const cy = row * rh;
      const rx = cw * 0.52;
      const ry = rh * 0.62;

      // Consistent emerald green on every scale — subtle relief comes from rim shading & bump map
      const grad = aCtx.createRadialGradient(
        cx,
        cy - ry * 0.16,
        1,
        cx,
        cy,
        Math.max(rx, ry),
      );
      grad.addColorStop(0, '#368f3c');
      grad.addColorStop(0.68, '#2b7830');
      grad.addColorStop(1, '#205b24');

      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.moveTo(cx, cy - ry * 0.85);
      aCtx.quadraticCurveTo(cx + rx, cy, cx, cy + ry * 0.92);
      aCtx.quadraticCurveTo(cx - rx, cy, cx, cy - ry * 0.85);
      aCtx.fill();

      // Tactile bump dome per overlapping scale
      const bg = bCtx.createRadialGradient(cx, cy - ry * 0.1, 1, cx, cy, Math.max(rx, ry));
      bg.addColorStop(0, '#dfdfdf');
      bg.addColorStop(0.7, '#aeaeae');
      bg.addColorStop(1, '#585858');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - ry * 0.85);
      bCtx.quadraticCurveTo(cx + rx, cy, cx, cy + ry * 0.92);
      bCtx.quadraticCurveTo(cx - rx, cy, cx, cy - ry * 0.85);
      bCtx.fill();

      // Smooth even satin sheen across every scale
      const rg = rCtx.createRadialGradient(cx, cy - ry * 0.1, 1, cx, cy, Math.max(rx, ry));
      rg.addColorStop(0, '#5a5a5a');
      rg.addColorStop(0.75, '#747474');
      rg.addColorStop(1, '#9c9c9c');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.moveTo(cx, cy - ry * 0.85);
      rCtx.quadraticCurveTo(cx + rx, cy, cx, cy + ry * 0.92);
      rCtx.quadraticCurveTo(cx - rx, cy, cx, cy - ry * 0.85);
      rCtx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(albedoCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(2, 2);
  albedo.anisotropy = maxAnisotropy;
  albedo.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.repeat.set(2, 2);
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(roughCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(2, 2);
  roughness.anisotropy = maxAnisotropy;
  roughness.needsUpdate = true;

  return {
    albedo,
    bump,
    roughness,
    dispose: () => {
      albedo.dispose();
      bump.dispose();
      roughness.dispose();
    },
  };
}

/**
 * Generates crisp speckled red apple peel albedo texture.
 */
export function createAppleTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(101);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#c81e1e');
  grad.addColorStop(0.5, '#dc2626');
  grad.addColorStop(0.85, '#b91c1c');
  grad.addColorStop(1, '#9a3412');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const blush = ctx.createRadialGradient(size * 0.35, size * 0.38, 10, size * 0.35, size * 0.38, 86);
  blush.addColorStop(0, 'rgba(250, 204, 21, 0.35)');
  blush.addColorStop(1, 'rgba(220, 38, 38, 0)');
  ctx.fillStyle = blush;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = 'rgba(254, 243, 199, 0.25)';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 0.7 + rand() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates dimpled citrus pore bump texture for oranges.
 */
export function createOrangeBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(202);

  ctx.fillStyle = '#c8c8c8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 2;
    ctx.fillStyle = 'rgba(65, 65, 65, 0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates golden-amber diamond cross-hatch peel albedo & bump for pineapples.
 */
export function createPineappleTextures(): {
  albedo: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  aCtx.fillStyle = '#925d17';
  aCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#303030';
  bCtx.fillRect(0, 0, size, size);

  const cols = 10;
  const rows = 8;
  const cw = size / cols;
  const rh = size / rows;

  for (let r = -1; r <= rows + 1; r++) {
    const ox = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols + 1; c++) {
      const cx = c * cw + ox;
      const cy = r * rh;

      const ag = aCtx.createRadialGradient(cx, cy, 1, cx, cy, cw * 0.65);
      ag.addColorStop(0, '#f5c23b');
      ag.addColorStop(0.55, '#d98a1c');
      ag.addColorStop(0.9, '#8c5312');
      ag.addColorStop(1, '#5e340a');
      aCtx.fillStyle = ag;
      aCtx.beginPath();
      aCtx.moveTo(cx, cy - rh * 0.62);
      aCtx.lineTo(cx + cw * 0.56, cy);
      aCtx.lineTo(cx, cy + rh * 0.62);
      aCtx.lineTo(cx - cw * 0.56, cy);
      aCtx.closePath();
      aCtx.fill();

      const bg = bCtx.createRadialGradient(cx, cy, 1, cx, cy, cw * 0.65);
      bg.addColorStop(0, '#f0f0f0');
      bg.addColorStop(0.7, '#999999');
      bg.addColorStop(1, '#202020');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.moveTo(cx, cy - rh * 0.62);
      bCtx.lineTo(cx + cw * 0.56, cy);
      bCtx.lineTo(cx, cy + rh * 0.62);
      bCtx.lineTo(cx - cw * 0.56, cy);
      bCtx.closePath();
      bCtx.fill();
    }
  }

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.needsUpdate = true;

  return {
    albedo,
    bump,
    dispose: () => {
      albedo.dispose();
      bump.dispose();
    },
  };
}

/**
 * Generates a realistic striped dark-and-light green watermelon rind texture.
 */
export function createWatermelonTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(606);

  ctx.fillStyle = '#195e2c';
  ctx.fillRect(0, 0, size, size);

  const stripes = 9;
  const sw = size / stripes;
  for (let i = 0; i < stripes; i++) {
    const sx = i * sw + sw * 0.5;
    ctx.strokeStyle = '#6ec25a';
    ctx.lineWidth = sw * 0.34;
    ctx.beginPath();
    for (let y = 0; y <= size; y += 16) {
      const wobble = Math.sin(y * 0.08 + i * 1.4) * 3.5 + (rand() - 0.5) * 2.2;
      if (y === 0) ctx.moveTo(sx + wobble, y);
      else ctx.lineTo(sx + wobble, y);
    }
    ctx.stroke();

    // Soft pale core highlight inside stripe
    ctx.strokeStyle = 'rgba(174, 228, 128, 0.42)';
    ctx.lineWidth = sw * 0.14;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a natural soft ambient contact shadow sprite for grounding fruits on the surface.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    8,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, 'rgba(18, 32, 12, 0.48)');
  grad.addColorStop(0.45, 'rgba(18, 32, 12, 0.2)');
  grad.addColorStop(1, 'rgba(18, 32, 12, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates warm planked teak tabletop textures (albedo, roughness, bump) with subtle seams
 * and natural wood grain fibers for the table holding the game board.
 */
export function createTablePlankTextures(maxAnisotropy: number): MaterialTextureSet {
  const size = 1024;
  const rand = seededRand(7331);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const planks = 8;
  const plankH = size / planks;
  const baseTones = ['#705038', '#79573d', '#684830', '#7c5a40', '#6c4d35', '#74533a', '#65462e', '#78563c'];

  for (let p = 0; p < planks; p++) {
    const y0 = p * plankH;
    aCtx.fillStyle = baseTones[p % baseTones.length];
    aCtx.fillRect(0, y0, size, plankH);

    // High roughness for weathered matte teak (no distracting sun glare behind snake or fruit)
    rCtx.fillStyle = p % 2 === 0 ? '#dadada' : '#e6e6e6';
    rCtx.fillRect(0, y0, size, plankH);

    bCtx.fillStyle = '#8a8a8a';
    bCtx.fillRect(0, y0, size, plankH);

    // Natural weathered grain strokes & subtle sun-bleached fibers
    for (let i = 0; i < 72; i++) {
      const gy = y0 + 3 + rand() * (plankH - 6);
      const dark = rand() > 0.44;
      aCtx.strokeStyle = dark
        ? `rgba(42, 26, 14, ${(0.08 + rand() * 0.14).toFixed(3)})`
        : `rgba(182, 146, 112, ${(0.07 + rand() * 0.11).toFixed(3)})`;
      aCtx.lineWidth = 1.0 + rand() * 1.8;
      aCtx.beginPath();
      const phase = rand() * Math.PI * 2;
      for (let x = 0; x <= size; x += 64) {
        const py = gy + Math.sin(x * 0.008 + phase) * 3.2;
        if (x === 0) aCtx.moveTo(x, py);
        else aCtx.lineTo(x, py);
      }
      aCtx.stroke();

      bCtx.strokeStyle = dark ? 'rgba(92, 92, 92, 0.25)' : 'rgba(172, 172, 172, 0.22)';
      bCtx.lineWidth = 1.2;
      bCtx.stroke();
    }

    // Dark recessed plank groove seam
    aCtx.fillStyle = 'rgba(28, 16, 8, 0.75)';
    aCtx.fillRect(0, y0, size, 3);
    aCtx.fillStyle = 'rgba(195, 158, 120, 0.14)';
    aCtx.fillRect(0, y0 + 3, size, 2);

    bCtx.fillStyle = '#1e1e1e';
    bCtx.fillRect(0, y0, size, 4);
    rCtx.fillStyle = '#f5f5f5';
    rCtx.fillRect(0, y0, size, 4);
  }

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;
  albedo.needsUpdate = true;

  const roughness = new THREE.CanvasTexture(rCanvas);
  roughness.colorSpace = THREE.NoColorSpace;
  roughness.wrapS = THREE.RepeatWrapping;
  roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = maxAnisotropy;
  roughness.needsUpdate = true;

  const bump = new THREE.CanvasTexture(bCanvas);
  bump.colorSpace = THREE.NoColorSpace;
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = maxAnisotropy;
  bump.needsUpdate = true;

  return {
    albedo,
    roughness,
    bump,
    dispose: () => {
      albedo.dispose();
      roughness.dispose();
      bump.dispose();
    },
  };
}

/**
 * Generates rustic Mediterranean terracotta/brick terrace paver texture for the patio floor.
 */
export function createStonePatioTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(5519);

  // Warm sandy lime mortar joints
  ctx.fillStyle = '#cbbca5';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const bh = size / rows;
  const bw = size / cols;
  const clayShades = ['#b86644', '#c2714b', '#a85a3b', '#c97852', '#b26140', '#bf6c47'];

  for (let r = 0; r < rows; r++) {
    const ox = r % 2 === 0 ? 0 : bw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * bw + ox;
      const y = r * bh;
      ctx.fillStyle = clayShades[Math.floor(rand() * clayShades.length)];
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);

      // Subtle weathered terracotta surface variation & grit
      for (let i = 0; i < 24; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(235, 185, 145, 0.18)' : 'rgba(92, 42, 26, 0.18)';
        ctx.beginPath();
        ctx.arc(x + 6 + rand() * (bw - 12), y + 5 + rand() * (bh - 10), 1 + rand() * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 7);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates speckled matte cream stoneware texture for the pitcher, teacup, and saucer.
 */
export function createSpeckledCeramicTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRand(404);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#eee6d8');
  grad.addColorStop(0.75, '#e2d7c4');
  grad.addColorStop(1, '#cfc0a6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.6 + rand() * 1.45;
    ctx.fillStyle = rand() > 0.35 ? 'rgba(92, 68, 48, 0.48)' : 'rgba(138, 102, 72, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}
