export type GameMode = 'title' | 'playing' | 'paused' | 'shop' | 'shiftComplete' | 'timeUp';

export type UpgradeKey = 'blade' | 'engine' | 'drift' | 'salt' | 'heated';

export interface UpgradeDef {
  key: UpgradeKey;
  label: string;
  shortDesc: string;
  maxLevel: number;
  costs: number[];
  statLabel: (level: number) => string;
}

export interface SkinDef {
  id: string;
  name: string;
  hex: number;
  accentHex: number;
  swatch: string;
  cost: number;
}

export interface SaveData {
  coins: number;
  totalEarned: number;
  bestShift: number;
  bestScore: number;
  upgrades: Record<UpgradeKey, number>;
  unlockedSkins: string[];
  selectedSkin: string;
  muted: boolean;
}

export interface ShiftConfig {
  shift: number;
  name: string;
  targetPct: number;
  durationSec: number;
  snowDepthMult: number;
  goldenDrifts: number;
  cocoaCount: number;
  icePatches: number;
  rewardBonus: number;
}

export interface FloatingPopup {
  id: number;
  text: string;
  subText?: string;
  x: number; // viewport %
  y: number; // viewport %
  color: string;
}

export interface MinimapEntity {
  x: number; // normalized 0..1
  z: number; // normalized 0..1
  kind: 'golden' | 'cocoa' | 'garage';
}

export interface HudSnapshot {
  mode: GameMode;
  shift: number;
  shiftName: string;
  targetPct: number;
  clearedPct: number;
  timeLeft: number;
  coins: number;
  shiftCoins: number;
  score: number;
  bestScore: number;
  speedKmh: number;
  comboCount: number;
  comboMult: number;
  comboBank: number;
  comboTimer: number; // 0..1
  isDrifting: boolean;
  boostCharge: number; // 0..1
  boostActive: boolean;
  nearGarage: boolean;
  targetReached: boolean;
  muted: boolean;
  hornCooldown: number;
  truckX: number;
  truckZ: number;
  truckHeading: number;
  upgrades: Record<UpgradeKey, number>;
  unlockedSkins: string[];
  selectedSkin: string;
  lastSummary: {
    clearedPct: number;
    shiftCoins: number;
    targetBonus: number;
    spotlessBonus: number;
    timeBonus: number;
    bestCombo: number;
    scoreGained: number;
    passed: boolean;
  } | null;
  entities: MinimapEntity[];
  snowMapVersion: number;
}

export const UPGRADES: UpgradeDef[] = [
  {
    key: 'blade',
    label: 'Plow Blade',
    shortDesc: 'Wider scoop clears more cobblestone per pass and upgrades blade armor.',
    maxLevel: 5,
    costs: [0, 120, 280, 520, 880],
    statLabel: (lv) => `${(2.8 + (lv - 1) * 0.62).toFixed(1)}m wide`,
  },
  {
    key: 'engine',
    label: 'Turbo Engine',
    shortDesc: 'Higher top speed and punchier torque through packed mountain snow.',
    maxLevel: 5,
    costs: [0, 110, 260, 480, 820],
    statLabel: (lv) => `${Math.round(14 + (lv - 1) * 2.5)} m/s`,
  },
  {
    key: 'drift',
    label: 'Studded Tires',
    shortDesc: 'Snappier turn-in, silkier drifts, and a stronger post-drift boost.',
    maxLevel: 5,
    costs: [0, 100, 240, 460, 760],
    statLabel: (lv) => `+${(lv - 1) * 18}% drift grip`,
  },
  {
    key: 'salt',
    label: 'Salt Spreader',
    shortDesc: 'Earns extra coins per cleared tile and keeps combo chains alive longer.',
    maxLevel: 5,
    costs: [0, 140, 320, 590, 960],
    statLabel: (lv) => `${(1 + (lv - 1) * 0.28).toFixed(2)}× value`,
  },
  {
    key: 'heated',
    label: 'Heated Edge',
    shortDesc: 'Slices through deep snowbanks and ice with almost zero slowdown.',
    maxLevel: 5,
    costs: [0, 130, 300, 550, 900],
    statLabel: (lv) => `${Math.round(35 + (lv - 1) * 16)}% melt power`,
  },
];

export const SKINS: SkinDef[] = [
  { id: 'crimson', name: 'Crimson Cab', hex: 0xc83e32, accentHex: 0xf4b63f, swatch: '#c83e32', cost: 0 },
  { id: 'teal', name: 'Alpine Teal', hex: 0x1f7a8c, accentHex: 0xf3e5ab, swatch: '#1f7a8c', cost: 240 },
  { id: 'pine', name: 'Forest Pine', hex: 0x2f6f4e, accentHex: 0xe6a145, swatch: '#2f6f4e', cost: 480 },
  { id: 'sunburst', name: 'Timber Gold', hex: 0xd98a1c, accentHex: 0x243447, swatch: '#d98a1c', cost: 850 },
  { id: 'slate', name: 'Midnight Blue', hex: 0x2a3b57, accentHex: 0xf26430, swatch: '#2a3b57', cost: 1300 },
];

export const DEFAULT_SAVE: SaveData = {
  coins: 0,
  totalEarned: 0,
  bestShift: 1,
  bestScore: 0,
  upgrades: {
    blade: 1,
    engine: 1,
    drift: 1,
    salt: 1,
    heated: 1,
  },
  unlockedSkins: ['crimson'],
  selectedSkin: 'crimson',
  muted: false,
};

const SAVE_KEY = 'timberline_plow_save_v1';

export function loadSave(): SaveData {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
      totalEarned: typeof parsed.totalEarned === 'number' ? Math.max(0, Math.floor(parsed.totalEarned)) : 0,
      bestShift: typeof parsed.bestShift === 'number' ? Math.max(1, Math.floor(parsed.bestShift)) : 1,
      bestScore: typeof parsed.bestScore === 'number' ? Math.max(0, Math.floor(parsed.bestScore)) : 0,
      upgrades: {
        blade: clampLevel(parsed.upgrades?.blade),
        engine: clampLevel(parsed.upgrades?.engine),
        drift: clampLevel(parsed.upgrades?.drift),
        salt: clampLevel(parsed.upgrades?.salt),
        heated: clampLevel(parsed.upgrades?.heated),
      },
      unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
        ? Array.from(new Set(['crimson', ...parsed.unlockedSkins]))
        : ['crimson'],
      selectedSkin: typeof parsed.selectedSkin === 'string' ? parsed.selectedSkin : 'crimson',
      muted: Boolean(parsed.muted),
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSave(save: SaveData): void {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore quota errors
  }
}

function clampLevel(val: unknown): number {
  const n = typeof val === 'number' ? Math.floor(val) : 1;
  return Math.max(1, Math.min(5, n));
}

const SHIFT_NAMES = [
  'Morning Flurry',
  'Bakery Rush',
  'Alpine Gale',
  'Clocktower Drift',
  'Winter Festival',
  'Summit Blizzard',
  'Lantern Squall',
  'Grand Whiteout',
];

export function getShiftConfig(shift: number): ShiftConfig {
  const idx = (shift - 1) % SHIFT_NAMES.length;
  const cycle = Math.floor((shift - 1) / SHIFT_NAMES.length);
  return {
    shift,
    name: cycle > 0 ? `${SHIFT_NAMES[idx]} ${cycle + 1}` : SHIFT_NAMES[idx],
    targetPct: Math.min(92, 78 + (shift - 1) * 3),
    durationSec: Math.max(95, 130 - Math.min(3, Math.floor((shift - 1) / 2)) * 5 + (shift > 4 ? 10 : 0)),
    snowDepthMult: Math.min(1.85, 0.92 + (shift - 1) * 0.14),
    goldenDrifts: Math.min(10, 4 + shift),
    cocoaCount: Math.min(5, 3 + Math.floor(shift / 2)),
    icePatches: Math.min(6, Math.max(2, shift + 1)),
    rewardBonus: 120 + (shift - 1) * 55,
  };
}

export function getSkinById(id: string): SkinDef {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}
