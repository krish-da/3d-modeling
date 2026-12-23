import * as THREE from 'three';

export interface ProceduralTextureSet {
  marbleMap: THREE.CanvasTexture;
  marbleRoughness: THREE.CanvasTexture;
  marbleNormal: THREE.CanvasTexture;
  marbleAo: THREE.CanvasTexture;
  emeraldMarbleMap: THREE.CanvasTexture;
  emeraldMarbleNormal: THREE.CanvasTexture;
  travertineMap: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  travertineNormal: THREE.CanvasTexture;
  walnutMap: THREE.CanvasTexture;
  walnutNormal: THREE.CanvasTexture;
  parquetMap: THREE.CanvasTexture;
  parquetNormal: THREE.CanvasTexture;
  onyxEmissiveMap: THREE.CanvasTexture;
  towerInteriorMap: THREE.CanvasTexture;
  towerInteriorEmissiveMap: THREE.CanvasTexture;
  paverMap: THREE.CanvasTexture;
  paverNormal: THREE.CanvasTexture;
  rugMap: THREE.CanvasTexture;
  rugNormal: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  cityWindowMap: THREE.CanvasTexture;
  cityWindowEmissiveMap: THREE.CanvasTexture;
  asphaltMap: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  warmGlowPoolMap: THREE.CanvasTexture;
  signageMap: THREE.CanvasTexture;
  artworkMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/**
 * Converts a grayscale heightfield canvas into a seamless tangent-space Normal Map
 * using a wrapped 3x3 Sobel kernel for realistic pixel-by-pixel PBR micro-relief.
 */
function heightToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;
  const [nCanvas, nCtx] = makeCanvas(w, h);
  const out = nCtx.createImageData(w, h);

  const sample = (x: number, y: number) => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      out.data[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      out.data[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      out.data[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      out.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(nCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Honed Italian Calacatta Oro Marble (Luminous Cream-Ivory + Gold/Dove Veins)
  const [mCanvas, mCtx] = makeCanvas(1024, 1024);
  mCtx.fillStyle = '#f2ece2';
  mCtx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 42; i++) {
    mCtx.strokeStyle =
      i % 4 === 0
        ? 'rgba(182, 142, 88, 0.34)'
        : i % 2 === 0
          ? 'rgba(128, 120, 110, 0.22)'
          : 'rgba(156, 146, 134, 0.16)';
    mCtx.lineWidth = i % 5 === 0 ? 4.2 : 1.5;
    mCtx.beginPath();
    let x = (i * 89) % 1024;
    let y = 0;
    mCtx.moveTo(x, y);
    for (let step = 1; step <= 14; step++) {
      x += Math.sin(step * 1.35 + i * 0.9) * 52;
      y = (step / 14) * 1024;
      mCtx.lineTo(x, y);
    }
    mCtx.stroke();
  }
  mCtx.strokeStyle = 'rgba(146, 135, 120, 0.28)';
  mCtx.lineWidth = 2;
  for (let g = 0; g <= 1024; g += 256) {
    mCtx.beginPath();
    mCtx.moveTo(g, 0);
    mCtx.lineTo(g, 1024);
    mCtx.stroke();
    mCtx.beginPath();
    mCtx.moveTo(0, g);
    mCtx.lineTo(1024, g);
    mCtx.stroke();
  }
  const marbleMap = new THREE.CanvasTexture(mCanvas);
  marbleMap.colorSpace = THREE.SRGBColorSpace;
  marbleMap.wrapS = marbleMap.wrapT = THREE.RepeatWrapping;
  marbleMap.repeat.set(5, 5);
  marbleMap.anisotropy = maxAnisotropy;

  const [mrCanvas, mrCtx] = makeCanvas(256, 256);
  mrCtx.fillStyle = '#525252';
  mrCtx.fillRect(0, 0, 256, 256);
  mrCtx.strokeStyle = '#787878';
  mrCtx.lineWidth = 2;
  for (let g = 0; g <= 256; g += 64) {
    mrCtx.beginPath();
    mrCtx.moveTo(g, 0);
    mrCtx.lineTo(g, 256);
    mrCtx.stroke();
    mrCtx.beginPath();
    mrCtx.moveTo(0, g);
    mrCtx.lineTo(256, g);
    mrCtx.stroke();
  }
  const marbleRoughness = new THREE.CanvasTexture(mrCanvas);
  marbleRoughness.wrapS = marbleRoughness.wrapT = THREE.RepeatWrapping;
  marbleRoughness.repeat.set(5, 5);

  // Marble heightfield for bevelled tile grout normals & crevice AO
  const [mhCanvas, mhCtx] = makeCanvas(256, 256);
  mhCtx.fillStyle = '#e8e8e8';
  mhCtx.fillRect(0, 0, 256, 256);
  mhCtx.strokeStyle = '#606060';
  mhCtx.lineWidth = 3;
  for (let g = 0; g <= 256; g += 64) {
    mhCtx.beginPath();
    mhCtx.moveTo(g, 0);
    mhCtx.lineTo(g, 256);
    mhCtx.stroke();
    mhCtx.beginPath();
    mhCtx.moveTo(0, g);
    mhCtx.lineTo(256, g);
    mhCtx.stroke();
  }
  const marbleNormal = heightToNormalTexture(mhCanvas, 1.4, 5, 5);
  const marbleAo = new THREE.CanvasTexture(mhCanvas);
  marbleAo.wrapS = marbleAo.wrapT = THREE.RepeatWrapping;
  marbleAo.repeat.set(5, 5);

  // 1B. Verde Alpi Emerald Veined Marble (Waterfall Kitchen Island)
  const [emCanvas, emCtx] = makeCanvas(512, 512);
  const [emhCanvas, emhCtx] = makeCanvas(512, 512);
  emCtx.fillStyle = '#18372c';
  emCtx.fillRect(0, 0, 512, 512);
  emhCtx.fillStyle = '#808080';
  emhCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 28; i++) {
    emCtx.strokeStyle =
      i % 3 === 0 ? 'rgba(218, 198, 152, 0.34)' : 'rgba(130, 175, 152, 0.24)';
    emCtx.lineWidth = i % 5 === 0 ? 3.2 : 1.4;
    emhCtx.strokeStyle = i % 3 === 0 ? '#a8a8a8' : '#6a6a6a';
    emhCtx.lineWidth = 2;
    emCtx.beginPath();
    emhCtx.beginPath();
    let vx = (i * 59) % 512;
    emCtx.moveTo(vx, 0);
    emhCtx.moveTo(vx, 0);
    for (let s = 1; s <= 10; s++) {
      vx += Math.sin(s * 1.4 + i) * 32;
      const vy = (s / 10) * 512;
      emCtx.lineTo(vx, vy);
      emhCtx.lineTo(vx, vy);
    }
    emCtx.stroke();
    emhCtx.stroke();
  }
  const emeraldMarbleMap = new THREE.CanvasTexture(emCanvas);
  emeraldMarbleMap.colorSpace = THREE.SRGBColorSpace;
  emeraldMarbleMap.wrapS = emeraldMarbleMap.wrapT = THREE.RepeatWrapping;
  emeraldMarbleMap.anisotropy = maxAnisotropy;
  const emeraldMarbleNormal = heightToNormalTexture(emhCanvas, 1.3, 1, 1);

  // 2. Warm Architectural Limestone / Travertine (Albedo + Micro-Bump + Normal)
  const [tCanvas, tCtx] = makeCanvas(512, 512);
  tCtx.fillStyle = '#ddd3c4';
  tCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const shade = 212 + Math.floor(Math.sin(y * 0.11) * 10 + Math.cos(y * 0.31) * 6);
    tCtx.fillStyle = `rgba(${shade}, ${shade - 9}, ${shade - 21}, 0.32)`;
    tCtx.fillRect(0, y, 512, 2);
  }
  tCtx.strokeStyle = 'rgba(116, 104, 88, 0.24)';
  tCtx.lineWidth = 1.5;
  for (let y = 0; y <= 512; y += 128) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(512, y);
    tCtx.stroke();
  }
  const travertineMap = new THREE.CanvasTexture(tCanvas);
  travertineMap.colorSpace = THREE.SRGBColorSpace;
  travertineMap.wrapS = travertineMap.wrapT = THREE.RepeatWrapping;
  travertineMap.anisotropy = maxAnisotropy;

  const [tbCanvas, tbCtx] = makeCanvas(256, 256);
  tbCtx.fillStyle = '#909090';
  tbCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) {
    const v = 138 + Math.floor(Math.sin(y * 0.26) * 22);
    tbCtx.fillStyle = `rgb(${v},${v},${v})`;
    tbCtx.fillRect(0, y, 256, 1);
  }
  tbCtx.fillStyle = '#5c5c5c';
  for (let y = 0; y <= 256; y += 64) {
    tbCtx.fillRect(0, y, 256, 2);
  }
  const travertineBump = new THREE.CanvasTexture(tbCanvas);
  travertineBump.wrapS = travertineBump.wrapT = THREE.RepeatWrapping;
  const travertineNormal = heightToNormalTexture(tbCanvas, 1.8, 1, 1);

  // 3. Fluted Walnut Wood Millwork (Warm Honey-Walnut Albedo + Fluted Normal)
  const [wCanvas, wCtx] = makeCanvas(256, 256);
  const [whCanvas, whCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#623e27';
  wCtx.fillRect(0, 0, 256, 256);
  whCtx.fillStyle = '#808080';
  whCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 6) {
    wCtx.fillStyle = x % 12 === 0 ? '#4c2e1c' : '#7b5236';
    wCtx.fillRect(x, 0, 4, 256);
    whCtx.fillStyle = x % 12 === 0 ? '#404040' : '#d6d6d6';
    whCtx.fillRect(x, 0, 4, 256);
  }
  const walnutMap = new THREE.CanvasTexture(wCanvas);
  walnutMap.colorSpace = THREE.SRGBColorSpace;
  walnutMap.wrapS = walnutMap.wrapT = THREE.RepeatWrapping;
  walnutMap.repeat.set(3, 1);
  const walnutNormal = heightToNormalTexture(whCanvas, 2.2, 3, 1);

  // 4. Backlit Honey-Alabaster Onyx Slab
  const [oCanvas, oCtx] = makeCanvas(256, 256);
  const oGrad = oCtx.createRadialGradient(128, 128, 14, 128, 128, 150);
  oGrad.addColorStop(0, '#fff0c7');
  oGrad.addColorStop(0.5, '#e2a354');
  oGrad.addColorStop(1, '#6a3e16');
  oCtx.fillStyle = oGrad;
  oCtx.fillRect(0, 0, 256, 256);
  oCtx.strokeStyle = 'rgba(255, 245, 218, 0.35)';
  oCtx.lineWidth = 2.2;
  for (let i = 0; i < 10; i++) {
    oCtx.beginPath();
    oCtx.moveTo(0, i * 28);
    oCtx.bezierCurveTo(85, i * 28 + 16, 175, i * 28 - 14, 256, i * 28 + 8);
    oCtx.stroke();
  }
  const onyxEmissiveMap = new THREE.CanvasTexture(oCanvas);
  onyxEmissiveMap.colorSpace = THREE.SRGBColorSpace;

  // 5. Tower Interior Vignette Texture (Luminous sunlit/cove-lit room depth behind glazing)
  const [tiCanvas, tiCtx] = makeCanvas(512, 256);
  const [tieCanvas, tieCtx] = makeCanvas(512, 256);
  const wallGrad = tiCtx.createLinearGradient(0, 0, 0, 256);
  wallGrad.addColorStop(0, '#fff0d4');
  wallGrad.addColorStop(0.24, '#e7d8c2');
  wallGrad.addColorStop(0.76, '#b7a691');
  wallGrad.addColorStop(1, '#7c6e5e');
  tiCtx.fillStyle = wallGrad;
  tiCtx.fillRect(0, 0, 512, 256);

  const emGrad = tieCtx.createLinearGradient(0, 0, 0, 256);
  emGrad.addColorStop(0, '#ffe8be');
  emGrad.addColorStop(0.28, '#e3ae67');
  emGrad.addColorStop(0.74, '#6e4a25');
  emGrad.addColorStop(1, '#342312');
  tieCtx.fillStyle = emGrad;
  tieCtx.fillRect(0, 0, 512, 256);

  for (let bay = 0; bay < 6; bay++) {
    const bx = bay * 85;
    const isLit = bay % 5 !== 2;
    // Walnut divider pier
    tiCtx.fillStyle = '#4b3322';
    tiCtx.fillRect(bx, 18, 9, 238);
    tieCtx.fillStyle = '#0e0905';
    tieCtx.fillRect(bx, 18, 9, 238);

    // Sheer floor-to-ceiling drape highlights along edge of bays
    tiCtx.fillStyle = 'rgba(255, 248, 236, 0.28)';
    tiCtx.fillRect(bx + 10, 22, 12, 226);

    // Recessed warm ceiling cove bar
    tiCtx.fillStyle = isLit ? '#fff5df' : '#beb09c';
    tiCtx.fillRect(bx + 14, 14, 66, 9);
    tieCtx.fillStyle = isLit ? '#ffd895' : '#4a3824';
    tieCtx.fillRect(bx + 14, 14, 66, 9);

    // Furniture silhouette inside room
    tiCtx.fillStyle = 'rgba(66, 52, 40, 0.4)';
    tiCtx.fillRect(bx + 24, 168, 46, 40);
    if (isLit) {
      const lamp = tieCtx.createRadialGradient(bx + 48, 78, 5, bx + 48, 78, 52);
      lamp.addColorStop(0, 'rgba(255, 234, 186, 0.96)');
      lamp.addColorStop(0.5, 'rgba(255, 200, 118, 0.48)');
      lamp.addColorStop(1, 'rgba(255, 178, 86, 0)');
      tieCtx.fillStyle = lamp;
      tieCtx.fillRect(bx + 8, 20, 74, 126);
    }
  }
  const towerInteriorMap = new THREE.CanvasTexture(tiCanvas);
  towerInteriorMap.colorSpace = THREE.SRGBColorSpace;
  towerInteriorMap.wrapS = towerInteriorMap.wrapT = THREE.RepeatWrapping;
  towerInteriorMap.repeat.set(3, 1);

  const towerInteriorEmissiveMap = new THREE.CanvasTexture(tieCanvas);
  towerInteriorEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  towerInteriorEmissiveMap.wrapS = towerInteriorEmissiveMap.wrapT = THREE.RepeatWrapping;
  towerInteriorEmissiveMap.repeat.set(3, 1);

  // 6. Compound Architectural Granite Paver Map + Normal
  const [pCanvas, pCtx] = makeCanvas(512, 512);
  const [phCanvas, phCtx] = makeCanvas(512, 512);
  pCtx.fillStyle = '#756f66';
  pCtx.fillRect(0, 0, 512, 512);
  phCtx.fillStyle = '#383838';
  phCtx.fillRect(0, 0, 512, 512);
  const blockW = 64;
  const blockH = 32;
  for (let row = 0; row < 16; row++) {
    const offset = (row % 2) * 32;
    for (let col = -1; col < 9; col++) {
      const hash = ((row * 37 + col * 73) & 31) - 15;
      const base = 114 + hash;
      pCtx.fillStyle = `rgb(${base + 5}, ${base}, ${base - 6})`;
      pCtx.fillRect(col * blockW + offset + 1, row * blockH + 1, blockW - 2, blockH - 2);
      const hv = 175 + hash * 2;
      phCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      phCtx.fillRect(col * blockW + offset + 2, row * blockH + 2, blockW - 4, blockH - 4);
    }
  }
  const paverMap = new THREE.CanvasTexture(pCanvas);
  paverMap.colorSpace = THREE.SRGBColorSpace;
  paverMap.wrapS = paverMap.wrapT = THREE.RepeatWrapping;
  paverMap.repeat.set(10, 10);
  paverMap.anisotropy = maxAnisotropy;
  const paverNormal = heightToNormalTexture(phCanvas, 2.1, 10, 10);

  // 7. Silk-Wool Boucle Woven Rug Texture + Woven Normal
  const [rCanvas, rCtx] = makeCanvas(256, 256);
  const [rhCanvas, rhCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#bfb3a2';
  rCtx.fillRect(0, 0, 256, 256);
  rhCtx.fillStyle = '#808080';
  rhCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 3) {
    rCtx.fillStyle = y % 6 === 0 ? 'rgba(150, 138, 122, 0.28)' : 'rgba(224, 214, 200, 0.25)';
    rCtx.fillRect(0, y, 256, 2);
    rhCtx.fillStyle = y % 6 === 0 ? '#5a5a5a' : '#b8b8b8';
    rhCtx.fillRect(0, y, 256, 2);
  }
  rCtx.strokeStyle = 'rgba(130, 114, 94, 0.42)';
  rCtx.lineWidth = 8;
  rCtx.strokeRect(10, 10, 236, 236);
  const rugMap = new THREE.CanvasTexture(rCanvas);
  rugMap.colorSpace = THREE.SRGBColorSpace;
  const rugNormal = heightToNormalTexture(rhCanvas, 1.4, 2, 2);

  // 8. Animated Water Ripple Normal Map
  const [wnCanvas, wnCtx] = makeCanvas(256, 256);
  const wnData = wnCtx.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const idx = (y * 256 + x) * 4;
      const u = (x / 256) * Math.PI * 2;
      const v = (y / 256) * Math.PI * 2;
      const dx =
        Math.cos(u * 4 + v * 2) * 0.4 + Math.cos(u * 7 - v * 5) * 0.25;
      const dy =
        Math.sin(v * 5 - u * 3) * 0.4 + Math.sin(v * 8 + u * 4) * 0.25;
      wnData.data[idx] = Math.round((dx * 0.5 + 0.5) * 255);
      wnData.data[idx + 1] = Math.round((dy * 0.5 + 0.5) * 255);
      wnData.data[idx + 2] = 240;
      wnData.data[idx + 3] = 255;
    }
  }
  wnCtx.putImageData(wnData, 0, 0);
  const waterNormalMap = new THREE.CanvasTexture(wnCanvas);
  waterNormalMap.wrapS = waterNormalMap.wrapT = THREE.RepeatWrapping;
  waterNormalMap.repeat.set(4, 3);

  // 9. Photoreal Neighboring Urban Facade (Sunlit Limestone Piers + Slate Curtain Glazing)
  const [cCanvas, cCtx] = makeCanvas(512, 512);
  const [ceCanvas, ceCtx] = makeCanvas(512, 512);
  cCtx.fillStyle = '#cfc5b6';
  cCtx.fillRect(0, 0, 512, 512);
  ceCtx.fillStyle = '#000000';
  ceCtx.fillRect(0, 0, 512, 512);

  const cols = 10;
  const rows = 18;
  const cellW = 512 / cols;
  const cellH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    cCtx.fillStyle = '#e5ddd0';
    cCtx.fillRect(0, r * cellH, 512, 7);
    for (let col = 0; col < cols; col++) {
      const hash = Math.abs(Math.sin(r * 23.17 + col * 41.73) * 913.7) % 1;
      const wx = col * cellW + 4;
      const wy = r * cellH + 8;
      const ww = cellW - 8;
      const wh = cellH - 11;

      cCtx.fillStyle = hash > 0.35 ? '#4c6070' : '#5f7384';
      cCtx.fillRect(wx, wy, ww, wh);
      cCtx.fillStyle = 'rgba(218, 230, 242, 0.2)';
      cCtx.fillRect(wx, wy, ww, 4);

      if (hash > 0.72) {
        ceCtx.fillStyle = hash > 0.88 ? '#eab870' : '#c69352';
        ceCtx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
      }
    }
  }
  const cityWindowMap = new THREE.CanvasTexture(cCanvas);
  cityWindowMap.colorSpace = THREE.SRGBColorSpace;
  cityWindowMap.wrapS = cityWindowMap.wrapT = THREE.RepeatWrapping;
  cityWindowMap.anisotropy = maxAnisotropy;

  const cityWindowEmissiveMap = new THREE.CanvasTexture(ceCanvas);
  cityWindowEmissiveMap.colorSpace = THREE.SRGBColorSpace;
  cityWindowEmissiveMap.wrapS = cityWindowEmissiveMap.wrapT = THREE.RepeatWrapping;

  // 9B. Warm Walnut Herringbone Parquet Flooring (Master & Guest Bedroom Suites)
  const [pqCanvas, pqCtx] = makeCanvas(256, 256);
  const [pqhCanvas, pqhCtx] = makeCanvas(256, 256);
  pqCtx.fillStyle = '#6c4a32';
  pqCtx.fillRect(0, 0, 256, 256);
  pqhCtx.fillStyle = '#929292';
  pqhCtx.fillRect(0, 0, 256, 256);
  const plankW = 32;
  const plankH = 16;
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const shade = ((row * 7 + col * 13) % 5) - 2;
      pqCtx.fillStyle = `rgb(${116 + shade * 8}, ${78 + shade * 5}, ${52 + shade * 4})`;
      const px = col * plankW;
      const py = row * plankH;
      pqCtx.fillRect(px + 1, py + 1, plankW - 2, plankH - 2);
      pqhCtx.strokeStyle = '#505050';
      pqhCtx.lineWidth = 1;
      pqhCtx.strokeRect(px, py, plankW, plankH);
    }
  }
  const parquetMap = new THREE.CanvasTexture(pqCanvas);
  parquetMap.colorSpace = THREE.SRGBColorSpace;
  parquetMap.wrapS = parquetMap.wrapT = THREE.RepeatWrapping;
  parquetMap.repeat.set(4, 4);
  parquetMap.anisotropy = maxAnisotropy;
  const parquetNormal = heightToNormalTexture(pqhCanvas, 1.3, 4, 4);

  // 10. Crisp Asphalt Road Texture + Asphalt Micro-Grain Normal
  const [aCanvas, aCtx] = makeCanvas(256, 256);
  const [ahCanvas, ahCtx] = makeCanvas(256, 256);
  aCtx.fillStyle = '#1e2024';
  aCtx.fillRect(0, 0, 256, 256);
  ahCtx.fillStyle = '#707070';
  ahCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 25 + (i % 16);
    aCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    aCtx.fillRect(x, y, 2, 2);
    const hv = 90 + (i % 90);
    ahCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
    ahCtx.fillRect(x, y, 2, 2);
  }
  // Edge curb strips + subtle dashed lane dividers
  aCtx.fillStyle = 'rgba(205, 198, 185, 0.35)';
  aCtx.fillRect(3, 0, 3, 256);
  aCtx.fillRect(250, 0, 3, 256);
  aCtx.fillStyle = 'rgba(240, 224, 185, 0.42)';
  for (let y = 10; y < 256; y += 44) {
    aCtx.fillRect(126, y, 4, 22);
  }
  const asphaltMap = new THREE.CanvasTexture(aCanvas);
  asphaltMap.colorSpace = THREE.SRGBColorSpace;
  asphaltMap.wrapS = asphaltMap.wrapT = THREE.RepeatWrapping;
  asphaltMap.anisotropy = maxAnisotropy;
  const asphaltNormal = heightToNormalTexture(ahCanvas, 1.3, 1, 1);

  // 11. Radial Soft AO / Contact Shadow Disc
  const [sCanvas, sCtx] = makeCanvas(128, 128);
  const sGrad = sCtx.createRadialGradient(64, 64, 10, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(10, 8, 6, 0.58)');
  sGrad.addColorStop(0.55, 'rgba(10, 8, 6, 0.22)');
  sGrad.addColorStop(1, 'rgba(10, 8, 6, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(sCanvas);

  // 12. Warm 2700K Additive Light Pool Decal
  const [gpCanvas, gpCtx] = makeCanvas(128, 128);
  const gpGrad = gpCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  gpGrad.addColorStop(0, 'rgba(255, 210, 140, 0.72)');
  gpGrad.addColorStop(0.45, 'rgba(255, 182, 96, 0.28)');
  gpGrad.addColorStop(1, 'rgba(255, 160, 70, 0)');
  gpCtx.fillStyle = gpGrad;
  gpCtx.fillRect(0, 0, 128, 128);
  const warmGlowPoolMap = new THREE.CanvasTexture(gpCanvas);
  warmGlowPoolMap.colorSpace = THREE.SRGBColorSpace;

  // 13. Architectural Podium Signage ("LA MARQUE · LILAMANI")
  const [sigCanvas, sigCtx] = makeCanvas(512, 128);
  sigCtx.fillStyle = '#15161a';
  sigCtx.fillRect(0, 0, 512, 128);
  sigCtx.strokeStyle = '#d3b27b';
  sigCtx.lineWidth = 3;
  sigCtx.strokeRect(10, 10, 492, 108);
  sigCtx.fillStyle = '#f0d49c';
  sigCtx.font = '600 42px Georgia, serif';
  sigCtx.textAlign = 'center';
  sigCtx.fillText('LA MARQUE', 256, 66);
  sigCtx.fillStyle = '#c8ad7e';
  sigCtx.font = '500 15px sans-serif';
  sigCtx.fillText('BY LILAMANI  ·  ISCON–AMBLI', 256, 96);
  const signageMap = new THREE.CanvasTexture(sigCanvas);
  signageMap.colorSpace = THREE.SRGBColorSpace;
  signageMap.anisotropy = maxAnisotropy;

  // 14. Modern Abstract Gallery Canvas Artwork (Gold Leaf & Travertine Ochre)
  const [artCanvas, artCtx] = makeCanvas(256, 256);
  artCtx.fillStyle = '#23201c';
  artCtx.fillRect(0, 0, 256, 256);
  const artGrad = artCtx.createLinearGradient(0, 0, 256, 256);
  artGrad.addColorStop(0, '#c8a875');
  artGrad.addColorStop(0.55, '#8f6b3e');
  artGrad.addColorStop(1, '#362d24');
  artCtx.fillStyle = artGrad;
  artCtx.beginPath();
  artCtx.arc(134, 128, 72, 0, Math.PI * 2);
  artCtx.fill();
  artCtx.strokeStyle = 'rgba(244, 232, 206, 0.45)';
  artCtx.lineWidth = 3;
  artCtx.beginPath();
  artCtx.moveTo(28, 190);
  artCtx.bezierCurveTo(90, 90, 165, 165, 226, 62);
  artCtx.stroke();
  const artworkMap = new THREE.CanvasTexture(artCanvas);
  artworkMap.colorSpace = THREE.SRGBColorSpace;

  return {
    marbleMap,
    marbleRoughness,
    marbleNormal,
    marbleAo,
    emeraldMarbleMap,
    emeraldMarbleNormal,
    travertineMap,
    travertineBump,
    travertineNormal,
    walnutMap,
    walnutNormal,
    parquetMap,
    parquetNormal,
    onyxEmissiveMap,
    towerInteriorMap,
    towerInteriorEmissiveMap,
    paverMap,
    paverNormal,
    rugMap,
    rugNormal,
    waterNormalMap,
    cityWindowMap,
    cityWindowEmissiveMap,
    asphaltMap,
    asphaltNormal,
    contactShadowMap,
    warmGlowPoolMap,
    signageMap,
    artworkMap,
    dispose: () => {
      marbleMap.dispose();
      marbleRoughness.dispose();
      marbleNormal.dispose();
      marbleAo.dispose();
      emeraldMarbleMap.dispose();
      emeraldMarbleNormal.dispose();
      travertineMap.dispose();
      travertineBump.dispose();
      travertineNormal.dispose();
      walnutMap.dispose();
      walnutNormal.dispose();
      parquetMap.dispose();
      parquetNormal.dispose();
      onyxEmissiveMap.dispose();
      towerInteriorMap.dispose();
      towerInteriorEmissiveMap.dispose();
      paverMap.dispose();
      paverNormal.dispose();
      rugMap.dispose();
      rugNormal.dispose();
      waterNormalMap.dispose();
      cityWindowMap.dispose();
      cityWindowEmissiveMap.dispose();
      asphaltMap.dispose();
      asphaltNormal.dispose();
      contactShadowMap.dispose();
      warmGlowPoolMap.dispose();
      signageMap.dispose();
      artworkMap.dispose();
    },
  };
}
