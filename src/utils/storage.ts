import type { PlayerSave } from '../types';

const SAVE_KEY = 'apex_climb_3d_save_v1';

export const DEFAULT_SAVE: PlayerSave = {
  coins: 1500,
  gems: 15,
  selectedVehicle: 'jeep',
  selectedBiome: 'countryside',
  unlockedVehicles: ['jeep'],
  unlockedBiomes: ['countryside'],
  upgrades: {
    jeep: { engine: 1, suspension: 1, tires: 1, nitro: 1 },
    buggy: { engine: 1, suspension: 1, tires: 1, nitro: 1 },
    monster: { engine: 1, suspension: 1, tires: 1, nitro: 1 },
    rally: { engine: 1, suspension: 1, tires: 1, nitro: 1 },
  },
  paintColors: {
    jeep: '#ef4444',
    buggy: '#f59e0b',
    monster: '#22c55e',
    rally: '#38bdf8',
  },
  unlockedAccessories: [],
  equippedAccessories: {
    jeep: [],
    buggy: [],
    monster: [],
    rally: [],
  },
  bestDistances: {
    countryside: 0,
    desert: 0,
    arctic: 0,
    neon_city: 0,
  },
  cupWins: {
    countryside: 0,
    desert: 0,
    arctic: 0,
    neon_city: 0,
  },
  muted: false,
};

export function loadSave(): PlayerSave {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return DEFAULT_SAVE;
    const parsed = JSON.parse(raw) as Partial<PlayerSave>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades || {}) },
      paintColors: { ...DEFAULT_SAVE.paintColors, ...(parsed.paintColors || {}) },
      equippedAccessories: {
        ...DEFAULT_SAVE.equippedAccessories,
        ...(parsed.equippedAccessories || {}),
      },
      bestDistances: { ...DEFAULT_SAVE.bestDistances, ...(parsed.bestDistances || {}) },
      cupWins: { ...DEFAULT_SAVE.cupWins, ...(parsed.cupWins || {}) },
    };
  } catch {
    return DEFAULT_SAVE;
  }
}

export function writeSave(save: PlayerSave): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // ignore storage errors
  }
}
