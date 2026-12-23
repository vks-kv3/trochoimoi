import * as THREE from 'three';

// Single source of truth for the cozy Timberline mountain town layout.
// Playable snowfield spans [-WORLD_HALF, +WORLD_HALF] on X and Z.

export const WORLD_SIZE = 56;
export const WORLD_HALF = WORLD_SIZE / 2;
export const SNOW_GRID_RES = 84; // logic resolution for clearing, coins & %

export interface RectObstacle {
  x: number;
  z: number;
  hx: number;
  hz: number;
  kind: 'building' | 'clock' | 'garage';
}

export interface BuildingPlacement {
  x: number;
  z: number;
  rotY: number;
  width: number;
  depth: number;
  height: number;
  wallColor: number;
  roofColor: number;
  style: 'cottage' | 'bakery' | 'lodge' | 'chalet' | 'garage';
  hasChimney: boolean;
  hasWreath?: boolean;
}

export interface LampPlacement {
  x: number;
  z: number;
}

export interface SnowmanPlacement {
  x: number;
  z: number;
  rotY: number;
}

export interface TreePlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  hueShift: number;
}

export interface BoulderPlacement {
  x: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotY: number;
}

export const GARAGE_BAY = { x: 11.4, z: 11.4, radius: 3.6 };

export const ROAD_LOOP_HALF = 17.5;
export const ROAD_WIDTH = 5.2;
export const PLAZA_INNER_R = 3.6;
export const PLAZA_OUTER_R = 9.0;

function distToRoundedBox(px: number, pz: number, half: number, r: number): number {
  const ax = Math.abs(px) - (half - r);
  const az = Math.abs(pz) - (half - r);
  const outX = Math.max(ax, 0);
  const outZ = Math.max(az, 0);
  const outside = Math.hypot(outX, outZ);
  const inside = Math.min(Math.max(ax, az), 0);
  return outside + inside - r;
}

export function isOnRoad(x: number, z: number): boolean {
  // 1. Central circular town square around the clocktower
  const distCenter = Math.hypot(x, z);
  if (distCenter >= PLAZA_INNER_R && distCenter <= PLAZA_OUTER_R) return true;

  // 2. Outer rounded square mountain-town loop road
  const dLoop = Math.abs(distToRoundedBox(x, z, ROAD_LOOP_HALF, 4.2));
  if (dLoop <= ROAD_WIDTH * 0.5) return true;

  // 3. Four cardinal cobblestone avenues connecting plaza to outer loop
  if (Math.abs(x) <= 2.35 && Math.abs(z) <= ROAD_LOOP_HALF + 2.2 && distCenter >= PLAZA_INNER_R) return true;
  if (Math.abs(z) <= 2.35 && Math.abs(x) <= ROAD_LOOP_HALF + 2.2 && distCenter >= PLAZA_INNER_R) return true;

  // 4. Cozy garage pull-off driveway on SE quadrant
  if (x >= 7.2 && x <= 15.6 && z >= 8.8 && z <= 14.2) return true;
  // Connector from east avenue / south avenue
  if (x >= 8.4 && x <= 12.8 && z >= 13.0 && z <= 17.5) return true;

  // 5. Bakery courtyard apron on NW side
  if (x >= -15.5 && x <= -7.8 && z >= -14.8 && z <= -10.5) return true;

  return false;
}

// Cozy snow depth multiplier across the map (deeper near outer loop corners & drifts)
export function baseSnowDepthAt(x: number, z: number): number {
  const wave =
    Math.sin(x * 0.24 + 0.5) * Math.cos(z * 0.22 - 0.3) * 0.24 +
    Math.sin((x + z) * 0.16) * 0.14;
  const distOuter = Math.hypot(x, z) / 24;
  return Math.max(0.55, Math.min(1.45, 0.88 + wave + distOuter * 0.16));
}

export const BUILDINGS: BuildingPlacement[] = [
  // NW Cozy Bakery Shop overlooking the apron
  { x: -11.4, z: -7.5, rotY: 0, width: 5.4, depth: 3.8, height: 3.0, wallColor: 0xe8d5b8, roofColor: 0x7c3232, style: 'bakery', hasChimney: true, hasWreath: true },
  // NE Alpine Lodge / Chalet
  { x: 10.6, z: -10.6, rotY: Math.PI * 0.25, width: 5.6, depth: 4.2, height: 3.4, wallColor: 0x9b6643, roofColor: 0x3b4856, style: 'lodge', hasChimney: true },
  // SW Timber Cottage
  { x: -10.5, z: 10.4, rotY: -Math.PI * 0.25, width: 4.8, depth: 3.8, height: 2.8, wallColor: 0xc28a63, roofColor: 0x455a4b, style: 'cottage', hasChimney: true, hasWreath: true },
  // SE Alpine Plow Workshop / Garage (interactive shop bay sits in front!)
  { x: 11.4, z: 7.4, rotY: 0, width: 5.6, depth: 3.6, height: 2.9, wallColor: 0x7f4f32, roofColor: 0x334155, style: 'garage', hasChimney: true },

  // Outer perimeter scenic cottages ringing the loop road
  { x: -23.8, z: -9.5, rotY: Math.PI * 0.5, width: 5.2, depth: 4.0, height: 3.1, wallColor: 0xd9c2a3, roofColor: 0x5c3c3c, style: 'chalet', hasChimney: true },
  { x: -24.2, z: 6.5, rotY: Math.PI * 0.5, width: 4.8, depth: 3.8, height: 2.9, wallColor: 0x8f5b3c, roofColor: 0x3e4c59, style: 'cottage', hasChimney: true },
  { x: -8.5, z: -24.2, rotY: 0, width: 5.4, depth: 4.2, height: 3.3, wallColor: 0x7e4e34, roofColor: 0x364d44, style: 'lodge', hasChimney: true, hasWreath: true },
  { x: 9.2, z: -24.4, rotY: 0, width: 4.8, depth: 3.9, height: 2.9, wallColor: 0xdfd0ba, roofColor: 0x6b3535, style: 'cottage', hasChimney: true },
  { x: 24.4, z: -8.0, rotY: -Math.PI * 0.5, width: 5.0, depth: 3.9, height: 3.0, wallColor: 0xa66c46, roofColor: 0x3b4856, style: 'chalet', hasChimney: true },
  { x: 24.2, z: 8.8, rotY: -Math.PI * 0.5, width: 4.8, depth: 3.8, height: 2.8, wallColor: 0xd2b898, roofColor: 0x455a4b, style: 'cottage', hasChimney: true },
  { x: -7.6, z: 24.2, rotY: Math.PI, width: 5.2, depth: 4.0, height: 3.1, wallColor: 0x99623e, roofColor: 0x6f3939, style: 'cottage', hasChimney: true, hasWreath: true },
  { x: 8.8, z: 24.4, rotY: Math.PI, width: 5.0, depth: 3.8, height: 2.9, wallColor: 0xdfd2be, roofColor: 0x3e4c59, style: 'chalet', hasChimney: true },
];

export const POND_CENTER = { x: -11.8, z: 10.6 }; // Note: adjusted visually below on outer SW corner
export const FROZEN_POND = { x: -23.4, z: 22.8, rx: 5.8, rz: 4.4 };

export const LAMP_POSTS: LampPlacement[] = [
  // Four cozy lanterns guarding the central plaza
  { x: 5.2, z: 5.2 },
  { x: -5.2, z: 5.2 },
  { x: 5.2, z: -5.2 },
  { x: -5.2, z: -5.2 },
  // Outer loop corners & avenues
  { x: 14.0, z: 0 },
  { x: -14.0, z: 0 },
  { x: 0, z: 14.0 },
  { x: 0, z: -14.0 },
  { x: 20.6, z: 12.6 },
  { x: -20.6, z: 12.6 },
  { x: 20.6, z: -12.6 },
  { x: -20.6, z: -12.6 },
];

export const SNOWMEN: SnowmanPlacement[] = [
  { x: -6.4, z: 8.6, rotY: 0.6 },
  { x: 6.2, z: -8.8, rotY: -0.9 },
  { x: -13.6, z: -10.8, rotY: 0.35 },
  { x: 14.4, z: 15.2, rotY: -2.4 },
  { x: 0.0, z: 21.4, rotY: Math.PI },
  { x: -21.2, z: -1.4, rotY: 1.5 },
];

export function buildObstacles(): RectObstacle[] {
  const obs: RectObstacle[] = [
    // Central clocktower plinth
    { x: 0, z: 0, hx: 2.8, hz: 2.8, kind: 'clock' },
  ];
  for (const b of BUILDINGS) {
    const rot90 = Math.abs(Math.sin(b.rotY)) > 0.5;
    const isDiag = Math.abs(Math.sin(b.rotY * 2)) > 0.5;
    const hx = isDiag ? Math.max(b.width, b.depth) * 0.48 : (rot90 ? b.depth : b.width) * 0.52;
    const hz = isDiag ? Math.max(b.width, b.depth) * 0.48 : (rot90 ? b.width : b.depth) * 0.52;
    obs.push({
      x: b.x,
      z: b.z,
      hx,
      hz,
      kind: b.style === 'garage' ? 'garage' : 'building',
    });
  }
  return obs;
}

export function generateTrees(): TreePlacement[] {
  const trees: TreePlacement[] = [];
  const obs = buildObstacles();
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const canPlace = (x: number, z: number, pad: number): boolean => {
    if (isOnRoad(x, z)) return false;
    // Keep road shoulders clear
    if (isOnRoad(x + pad, z) || isOnRoad(x - pad, z) || isOnRoad(x, z + pad) || isOnRoad(x, z - pad)) return false;
    if (Math.hypot(x, z) < 10.6) return false;
    if (Math.hypot(x - FROZEN_POND.x, z - FROZEN_POND.z) < 6.4) return false;
    for (const o of obs) {
      if (Math.abs(x - o.x) < o.hx + pad + 1.2 && Math.abs(z - o.z) < o.hz + pad + 1.2) return false;
    }
    for (const s of SNOWMEN) {
      if (Math.hypot(x - s.x, z - s.z) < 2.2) return false;
    }
    for (const t of trees) {
      if (Math.hypot(x - t.x, z - t.z) < 2.9) return false;
    }
    return true;
  };

  // Curated courtyard pines inside town corners
  const innerSpots = [
    [-11.2, -13.2], [-13.6, -5.2], [7.2, -13.2], [13.2, -7.2],
    [-7.2, 13.0], [-13.4, 7.6], [13.2, 5.2],
  ];
  for (const [x, z] of innerSpots) {
    if (canPlace(x, z, 0.9)) {
      trees.push({ x, z, scale: 0.78 + rand() * 0.28, rotY: rand() * Math.PI * 2, hueShift: (rand() - 0.5) * 0.08 });
    }
  }

  // Dense alpine forest encircling the cozy mountain town
  for (let i = 0; i < 650 && trees.length < 135; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 21 + rand() * 28;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (Math.abs(x) < 21 && Math.abs(z) < 21) continue;
    if (canPlace(x, z, 1.0)) {
      trees.push({
        x,
        z,
        scale: 0.85 + rand() * 0.55 + Math.max(0, (dist - 30) * 0.015),
        rotY: rand() * Math.PI * 2,
        hueShift: (rand() - 0.5) * 0.1,
      });
    }
  }

  return trees;
}

export function generateBoulders(): BoulderPlacement[] {
  const boulders: BoulderPlacement[] = [];
  let seed = 8821;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 42; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 26 + rand() * 22;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (Math.hypot(x - FROZEN_POND.x, z - FROZEN_POND.z) < 5.5) continue;
    boulders.push({
      x,
      z,
      scaleX: 0.7 + rand() * 1.1,
      scaleY: 0.45 + rand() * 0.7,
      scaleZ: 0.65 + rand() * 1.0,
      rotY: rand() * Math.PI * 2,
    });
  }
  return boulders;
}

// Generate the beautiful base cobblestone road + town square + sidewalks CanvasTexture
export function createTownRoadTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const toPx = (world: number) => ((world + WORLD_HALF) / WORLD_SIZE) * size;
  const scalePx = (meters: number) => (meters / WORLD_SIZE) * size;

  // Base off-road alpine snow ground
  ctx.fillStyle = '#dde7f2';
  ctx.fillRect(0, 0, size, size);

  // Subtle snow ground drifts
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(201, 216, 234, 0.35)' : 'rgba(255, 255, 255, 0.4)';
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, 18 + Math.random() * 55, 8 + Math.random() * 22, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper to paint stone curb border and warm cobblestone road fill
  const drawRoadMask = (pad: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.strokeStyle = fill;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Outer rounded loop
    const loopR = scalePx(4.2);
    const loopHalf = scalePx(ROAD_LOOP_HALF);
    ctx.lineWidth = scalePx(ROAD_WIDTH + pad * 2);
    ctx.beginPath();
    ctx.roundRect(size / 2 - loopHalf, size / 2 - loopHalf, loopHalf * 2, loopHalf * 2, loopR);
    ctx.stroke();

    // Central plaza ring
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, scalePx(PLAZA_OUTER_R + pad), 0, Math.PI * 2);
    ctx.fill();

    // Cardinal avenues
    const avW = scalePx(4.7 + pad * 2);
    const avLen = scalePx(ROAD_LOOP_HALF * 2 + 4.4);
    ctx.fillRect(size / 2 - avW / 2, size / 2 - avLen / 2, avW, avLen);
    ctx.fillRect(size / 2 - avLen / 2, size / 2 - avW / 2, avLen, avW);

    // Garage courtyard apron (SE)
    ctx.beginPath();
    ctx.roundRect(toPx(7.2 - pad), toPx(8.8 - pad), scalePx(8.4 + pad * 2), scalePx(5.4 + pad * 2), scalePx(1.2));
    ctx.fill();
    ctx.fillRect(toPx(8.4 - pad), toPx(13.0 - pad), scalePx(4.4 + pad * 2), scalePx(4.8 + pad * 2));

    // Bakery courtyard apron (NW)
    ctx.beginPath();
    ctx.roundRect(toPx(-15.5 - pad), toPx(-14.8 - pad), scalePx(7.7 + pad * 2), scalePx(4.3 + pad * 2), scalePx(1.2));
    ctx.fill();
  };

  // Warm snow-cleared stone curb border
  drawRoadMask(0.45, '#8a929e');
  // Main cobblestone roadbed base
  drawRoadMask(0, '#46505e');

  // Paint crisp cobblestone texture clipped onto the road surface
  ctx.save();
  // Create clip via subtle cobblestone speckles drawn everywhere then masked by drawing ground again?
  // Better: paint cobblestones only where road pixel was set via offscreen pattern mask!
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = size;
  maskCanvas.height = size;
  const mCtx = maskCanvas.getContext('2d')!;
  const origDraw = () => {
    mCtx.fillStyle = '#000';
    mCtx.strokeStyle = '#000';
    mCtx.lineJoin = 'round';
    mCtx.lineCap = 'round';
    const loopR = scalePx(4.2);
    const loopHalf = scalePx(ROAD_LOOP_HALF);
    mCtx.lineWidth = scalePx(ROAD_WIDTH);
    mCtx.beginPath();
    mCtx.roundRect(size / 2 - loopHalf, size / 2 - loopHalf, loopHalf * 2, loopHalf * 2, loopR);
    mCtx.stroke();
    mCtx.beginPath();
    mCtx.arc(size / 2, size / 2, scalePx(PLAZA_OUTER_R), 0, Math.PI * 2);
    mCtx.fill();
    const avW = scalePx(4.7);
    const avLen = scalePx(ROAD_LOOP_HALF * 2 + 4.4);
    mCtx.fillRect(size / 2 - avW / 2, size / 2 - avLen / 2, avW, avLen);
    mCtx.fillRect(size / 2 - avLen / 2, size / 2 - avW / 2, avLen, avW);
    mCtx.beginPath();
    mCtx.roundRect(toPx(7.2), toPx(8.8), scalePx(8.4), scalePx(5.4), scalePx(1.2));
    mCtx.fill();
    mCtx.fillRect(toPx(8.4), toPx(13.0), scalePx(4.4), scalePx(4.8));
    mCtx.beginPath();
    mCtx.roundRect(toPx(-15.5), toPx(-14.8), scalePx(7.7), scalePx(4.3), scalePx(1.2));
    mCtx.fill();
  };
  origDraw();

  // Draw cobblestone bricks onto offscreen canvas
  const cobbleC = document.createElement('canvas');
  cobbleC.width = size;
  cobbleC.height = size;
  const cCtx = cobbleC.getContext('2d')!;
  cCtx.fillStyle = '#3c4552';
  cCtx.fillRect(0, 0, size, size);
  const brickW = 14;
  const brickH = 9;
  for (let y = 0; y < size; y += brickH) {
    const off = ((y / brickH) % 2) * (brickW * 0.5);
    for (let x = -brickW; x < size; x += brickW) {
      const h = (x * 13 + y * 29) & 31;
      const warm = h > 22 ? 12 : 0;
      cCtx.fillStyle = `rgb(${76 + h + warm}, ${82 + h}, ${94 + h - warm * 0.5})`;
      cCtx.beginPath();
      cCtx.roundRect(x + off + 1, y + 1, brickW - 2, brickH - 2, 2);
      cCtx.fill();
    }
  }
  // Warm golden lane dashes along outer loop & avenues
  cCtx.strokeStyle = 'rgba(232, 198, 128, 0.42)';
  cCtx.lineWidth = 3;
  cCtx.setLineDash([16, 18]);
  cCtx.beginPath();
  cCtx.roundRect(size / 2 - scalePx(ROAD_LOOP_HALF), size / 2 - scalePx(ROAD_LOOP_HALF), scalePx(ROAD_LOOP_HALF * 2), scalePx(ROAD_LOOP_HALF * 2), scalePx(4.2));
  cCtx.stroke();
  cCtx.setLineDash([]);

  // Central decorative stone plaza rosette
  const cx = size / 2;
  const cy = size / 2;
  cCtx.strokeStyle = 'rgba(218, 200, 174, 0.48)';
  cCtx.lineWidth = 10;
  cCtx.beginPath();
  cCtx.arc(cx, cy, scalePx(6.2), 0, Math.PI * 2);
  cCtx.stroke();
  cCtx.strokeStyle = 'rgba(236, 188, 92, 0.35)';
  cCtx.lineWidth = 3;
  cCtx.setLineDash([12, 12]);
  cCtx.beginPath();
  cCtx.arc(cx, cy, scalePx(6.2), 0, Math.PI * 2);
  cCtx.stroke();
  cCtx.setLineDash([]);

  // Garage bay painted chevrons (SE courtyard)
  cCtx.strokeStyle = 'rgba(245, 184, 58, 0.72)';
  cCtx.lineWidth = 4;
  cCtx.setLineDash([10, 8]);
  cCtx.strokeRect(toPx(9.3), toPx(9.8), scalePx(4.2), scalePx(3.4));
  cCtx.setLineDash([]);

  // Composite cobblestone clipped by road mask
  cCtx.globalCompositeOperation = 'destination-in';
  cCtx.drawImage(maskCanvas, 0, 0);
  cCtx.globalCompositeOperation = 'source-over';
  ctx.drawImage(cobbleC, 0, 0);
  ctx.restore();

  // Inner snowy park island inside clocktower circle
  ctx.fillStyle = '#dce6f2';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, scalePx(PLAZA_INNER_R - 0.1), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9aa3b0';
  ctx.lineWidth = 6;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

// Compute all valid road grid coordinates for spawning golden drifts, cocoa, ice patches
export function getRoadSpawnPoints(count: number, seedInit: number, minSpacing: number, avoidGarage = true): Array<{ x: number; z: number }> {
  const pts: Array<{ x: number; z: number }> = [];
  let seed = seedInit;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 800 && pts.length < count; i++) {
    const x = (rand() - 0.5) * 40;
    const z = (rand() - 0.5) * 40;
    if (!isOnRoad(x, z)) continue;
    // Stay away from exact center spawn point (0, 6.2)
    if (Math.hypot(x - 0, z - 6.3) < 4.5) continue;
    if (avoidGarage && Math.hypot(x - GARAGE_BAY.x, z - GARAGE_BAY.z) < 4.8) continue;
    let ok = true;
    for (const p of pts) {
      if (Math.hypot(x - p.x, z - p.z) < minSpacing) {
        ok = false;
        break;
      }
    }
    if (ok) pts.push({ x, z });
  }
  return pts;
}
