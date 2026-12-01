export type VehicleId = 'jeep' | 'buggy' | 'monster' | 'rally';
export type BiomeId = 'countryside' | 'desert' | 'arctic' | 'neon_city';
export type UpgradeKey = 'engine' | 'suspension' | 'tires' | 'nitro';
export type AccessoryId = 'rollcage' | 'spoiler' | 'exhaust_flame' | 'neon_glow';

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  tagline: string;
  unlockCoins: number;
  baseTorque: number;
  baseMaxSpeed: number;
  baseAirTorque: number;
  baseSpringHz: number;
  baseFriction: number;
  chassisWidth: number;
  chassisHeight: number;
  wheelRadius: number;
  wheelBase: number;
  wheelOffsetY: number;
  defaultColor: string;
}

export interface BiomeSpec {
  id: BiomeId;
  name: string;
  subtitle: string;
  unlockCoins: number;
  raceLength: number; // meters
  gravity: number;
  groundFriction: number;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  surfaceColor: string;
  dirtColor: string;
  hillColorFar: string;
  hillColorNear: string;
  accentColor: string;
  isNight: boolean;
}

export interface AccessorySpec {
  id: AccessoryId;
  name: string;
  description: string;
  costCoins: number;
  badge: string;
}

export interface VehicleUpgradeLevels {
  engine: number;
  suspension: number;
  tires: number;
  nitro: number;
}

export interface PlayerSave {
  coins: number;
  gems: number;
  selectedVehicle: VehicleId;
  selectedBiome: BiomeId;
  unlockedVehicles: VehicleId[];
  unlockedBiomes: BiomeId[];
  upgrades: Record<VehicleId, VehicleUpgradeLevels>;
  paintColors: Record<VehicleId, string>;
  unlockedAccessories: AccessoryId[];
  equippedAccessories: Record<VehicleId, AccessoryId[]>;
  bestDistances: Record<BiomeId, number>;
  cupWins: Record<BiomeId, number>;
  muted: boolean;
}

export interface StuntEvent {
  id: string;
  label: string;
  points: number;
  color: string;
}

export interface HudSnapshot {
  distance: number;
  rivalDistance: number;
  raceLength: number;
  speedKmh: number;
  rpmRatio: number;
  fuel: number; // 0..100
  nitro: number; // 0..100
  nitroActive: boolean;
  coinsCollected: number;
  gemsCollected: number;
  stuntScore: number;
  flips: number;
  airTime: number;
}

export interface RaceSummary {
  reason: 'finished' | 'crashed' | 'out_of_fuel';
  wonCup: boolean;
  distance: number;
  rivalDistance: number;
  raceLength: number;
  coinsEarned: number;
  gemsEarned: number;
  stuntScore: number;
  flips: number;
  isNewBest: boolean;
}
