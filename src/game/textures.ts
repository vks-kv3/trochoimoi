import * as THREE from 'three';

export interface ProceduralTextures {
  snowAlbedo: THREE.CanvasTexture;
  snowBump: THREE.CanvasTexture;
  woodAlbedo: THREE.CanvasTexture;
  roofShingle: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  plowChevron: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  particleSoft: THREE.CanvasTexture;
  iceSurface: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function configureTex(tex: THREE.CanvasTexture, isColor: boolean, maxAniso: number, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAniso: number): ProceduralTextures {
  const list: THREE.CanvasTexture[] = [];
  const track = (t: THREE.CanvasTexture) => {
    list.push(t);
    return t;
  };

  // 1. Crisp alpine snow albedo with tiny subtle warm/cool wind ripples & sparkles
  const [snowC, sCtx] = makeCanvas(256);
  sCtx.fillStyle = '#eef4fa';
  sCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 18 + Math.random() * 44;
    const h = 4 + Math.random() * 10;
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(206, 222, 240, 0.25)' : 'rgba(255, 255, 255, 0.45)';
    sCtx.beginPath();
    sCtx.ellipse(x, y, w, h, -0.18, 0, Math.PI * 2);
    sCtx.fill();
  }
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    sCtx.fillStyle = i % 5 === 0 ? 'rgba(255, 252, 240, 0.85)' : 'rgba(182, 204, 228, 0.35)';
    sCtx.fillRect(x, y, 2, 2);
  }
  const snowAlbedo = track(configureTex(new THREE.CanvasTexture(snowC), true, maxAniso, 6, 6));

  // 2. Snow bump map
  const [sbC, sbCtx] = makeCanvas(256);
  sbCtx.fillStyle = '#808080';
  sbCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 8 + Math.random() * 24;
    const g = sbCtx.createRadialGradient(x, y, 0, x, y, r);
    const bright = i % 2 === 0 ? 185 : 95;
    g.addColorStop(0, `rgba(${bright},${bright},${bright},0.35)`);
    g.addColorStop(1, 'rgba(128,128,128,0)');
    sbCtx.fillStyle = g;
    sbCtx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const snowBump = track(configureTex(new THREE.CanvasTexture(sbC), false, maxAniso, 8, 8));

  // 3. Cozy timber chalet plank siding
  const [wC, wCtx] = makeCanvas(256);
  wCtx.fillStyle = '#8a5a3c';
  wCtx.fillRect(0, 0, 256, 256);
  const planks = 8;
  const ph = 256 / planks;
  for (let p = 0; p < planks; p++) {
    const shade = (p * 17) % 19 - 9;
    wCtx.fillStyle = `rgb(${132 + shade}, ${88 + shade}, ${58 + shade})`;
    wCtx.fillRect(0, p * ph + 1, 256, ph - 2);
    wCtx.fillStyle = 'rgba(42, 24, 14, 0.35)';
    wCtx.fillRect(0, (p + 1) * ph - 2, 256, 2);
    for (let g = 0; g < 16; g++) {
      wCtx.fillStyle = g % 2 === 0 ? 'rgba(65, 38, 22, 0.14)' : 'rgba(200, 150, 110, 0.1)';
      wCtx.fillRect(0, p * ph + Math.random() * (ph - 3), 256, 1.5);
    }
  }
  const woodAlbedo = track(configureTex(new THREE.CanvasTexture(wC), true, maxAniso, 1, 1));

  // 4. Shingled slate roof
  const [rC, rCtx] = makeCanvas(256);
  rCtx.fillStyle = '#3f4954';
  rCtx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rh = 256 / rows;
  const cw = 256 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const jitter = ((r * 31 + c * 17) % 18) - 9;
      rCtx.fillStyle = `rgb(${64 + jitter}, ${72 + jitter}, ${82 + jitter})`;
      rCtx.fillRect(c * cw + offset + 1, r * rh + 1, cw - 2, rh - 2);
      rCtx.fillStyle = 'rgba(20, 24, 30, 0.45)';
      rCtx.fillRect(c * cw + offset, (r + 1) * rh - 3, cw, 3);
    }
  }
  const roofShingle = track(configureTex(new THREE.CanvasTexture(rC), true, maxAniso, 2, 2));

  // 5. Cobblestone foundation stone wall
  const [stC, stCtx] = makeCanvas(256);
  stCtx.fillStyle = '#6f737a';
  stCtx.fillRect(0, 0, 256, 256);
  const sRows = 6;
  const sRh = 256 / sRows;
  for (let r = 0; r < sRows; r++) {
    let x = r % 2 === 0 ? 0 : -18;
    while (x < 256) {
      const sw = 32 + ((x * 13 + r * 29) & 15);
      const tone = 112 + (((x * 7 + r * 19) % 34) - 17);
      stCtx.fillStyle = `rgb(${tone}, ${tone - 2}, ${tone - 4})`;
      stCtx.beginPath();
      stCtx.roundRect(x + 2, r * sRh + 2, sw - 4, sRh - 4, 4);
      stCtx.fill();
      x += sw;
    }
  }
  const stoneWall = track(configureTex(new THREE.CanvasTexture(stC), true, maxAniso, 2, 1));

  // 6. Plow blade warning stripe chevron texture
  const [pcC, pcCtx] = makeCanvas(256);
  pcCtx.fillStyle = '#f2b129';
  pcCtx.fillRect(0, 0, 256, 256);
  pcCtx.fillStyle = '#252930';
  for (let i = -256; i < 512; i += 48) {
    pcCtx.beginPath();
    pcCtx.moveTo(i, 200);
    pcCtx.lineTo(i + 24, 200);
    pcCtx.lineTo(i + 58, 256);
    pcCtx.lineTo(i + 34, 256);
    pcCtx.closePath();
    pcCtx.fill();
  }
  pcCtx.fillStyle = 'rgba(255,255,255,0.22)';
  pcCtx.fillRect(0, 0, 256, 28);
  const plowChevron = track(configureTex(new THREE.CanvasTexture(pcC), true, maxAniso, 1, 1));

  // 7. Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128);
  const csGrad = csCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  csGrad.addColorStop(0, 'rgba(22, 34, 52, 0.58)');
  csGrad.addColorStop(0.55, 'rgba(22, 34, 52, 0.25)');
  csGrad.addColorStop(1, 'rgba(22, 34, 52, 0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = track(configureTex(new THREE.CanvasTexture(csC), true, maxAniso, 1, 1));
  contactShadow.wrapS = THREE.ClampToEdgeWrapping;
  contactShadow.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Soft circular puff / snowflake particle sprite
  const [pC, pCtx] = makeCanvas(64);
  const pGrad = pCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  pGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  pGrad.addColorStop(0.55, 'rgba(240, 248, 255, 0.85)');
  pGrad.addColorStop(1, 'rgba(235, 246, 255, 0)');
  pCtx.fillStyle = pGrad;
  pCtx.fillRect(0, 0, 64, 64);
  const particleSoft = track(configureTex(new THREE.CanvasTexture(pC), true, maxAniso, 1, 1));
  particleSoft.wrapS = THREE.ClampToEdgeWrapping;
  particleSoft.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Frozen pond / ice patch texture
  const [iceC, iceCtx] = makeCanvas(256);
  iceCtx.fillStyle = '#9fd3e8';
  iceCtx.fillRect(0, 0, 256, 256);
  const iceGrad = iceCtx.createLinearGradient(0, 0, 256, 256);
  iceGrad.addColorStop(0, 'rgba(220, 246, 255, 0.45)');
  iceGrad.addColorStop(0.5, 'rgba(130, 198, 226, 0.2)');
  iceGrad.addColorStop(1, 'rgba(235, 250, 255, 0.45)');
  iceCtx.fillStyle = iceGrad;
  iceCtx.fillRect(0, 0, 256, 256);
  iceCtx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  iceCtx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    iceCtx.beginPath();
    const sx = Math.random() * 256;
    const sy = Math.random() * 256;
    iceCtx.moveTo(sx, sy);
    iceCtx.lineTo(sx + (Math.random() - 0.5) * 60, sy + (Math.random() - 0.5) * 60);
    iceCtx.stroke();
  }
  const iceSurface = track(configureTex(new THREE.CanvasTexture(iceC), true, maxAniso, 1, 1));

  return {
    snowAlbedo,
    snowBump,
    woodAlbedo,
    roofShingle,
    stoneWall,
    plowChevron,
    contactShadow,
    particleSoft,
    iceSurface,
    dispose: () => {
      for (const tex of list) tex.dispose();
    },
  };
}
