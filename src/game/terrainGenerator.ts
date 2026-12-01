import type { BiomeId } from '../types';

export interface TerrainPickup {
  id: string;
  kind: 'coin' | 'gem' | 'fuel';
  x: number;
  y: number;
  value: number;
  collected: boolean;
}

export interface TerrainProp {
  kind: 'tree' | 'rock' | 'cactus' | 'lamp' | 'sign';
  x: number;
  y: number;
  scale: number;
}

export interface GeneratedTrack {
  points: Array<{ x: number; y: number }>;
  pickups: TerrainPickup[];
  props: TerrainProp[];
  finishX: number;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function generateTrack(biome: BiomeId, finishX: number): GeneratedTrack {
  const seedMap: Record<BiomeId, number> = {
    countryside: 1031,
    desert: 2089,
    arctic: 3191,
    neon_city: 4217,
  };
  const rand = seededRandom(seedMap[biome]);

  const step = 2.0;
  const totalLength = finishX + 120;
  const points: Array<{ x: number; y: number }> = [];

  const phase1 = rand() * Math.PI * 2;
  const phase2 = rand() * Math.PI * 2;
  const phase3 = rand() * Math.PI * 2;

  for (let x = -24; x <= totalLength; x += step) {
    if (x <= 18) {
      points.push({ x, y: 0 });
      continue;
    }
    if (x >= finishX - 10) {
      // Smoothly level out for the finish arch
      const prevY = points[points.length - 1]?.y ?? 0;
      const t = Math.min(1, (x - (finishX - 10)) / 18);
      const target = Math.round(prevY * 0.5) * 0.5;
      points.push({ x, y: prevY * (1 - t * 0.25) + target * (t * 0.25) });
      continue;
    }

    const progress = Math.min(1, (x - 18) / finishX);
    const ampScale = 0.75 + progress * 1.45;
    const biomeWave =
      biome === 'desert' ? 1.2 : biome === 'arctic' ? 1.15 : biome === 'neon_city' ? 1.05 : 1.0;

    const h1 = Math.sin(x * 0.045 + phase1) * 2.5 * ampScale * biomeWave;
    const h2 = Math.sin(x * 0.11 + phase2) * 1.35 * ampScale;
    const h3 = Math.cos(x * 0.23 + phase3) * 0.55 * Math.min(1.3, 0.5 + progress);
    const ramp =
      Math.sin(x * 0.017) > 0.78 ? Math.pow((Math.sin(x * 0.017) - 0.78) * 4.5, 1.5) * 3.4 : 0;

    // Fade in gently from x = 18..42
    const fadeIn = Math.min(1, (x - 18) / 24);
    const y = (h1 + h2 + h3 + ramp) * fadeIn;
    points.push({ x, y });
  }

  const getHeightAt = (targetX: number): number => {
    const idx = Math.max(0, Math.min(points.length - 2, Math.floor((targetX + 24) / step)));
    const p1 = points[idx];
    const p2 = points[idx + 1];
    const frac = Math.max(0, Math.min(1, (targetX - p1.x) / (p2.x - p1.x)));
    return p1.y + (p2.y - p1.y) * frac;
  };

  const pickups: TerrainPickup[] = [];
  let pId = 0;

  // Place coin arcs and gems every ~30-45m
  for (let x = 28; x < finishX - 20; x += 26 + rand() * 14) {
    const count = 4 + Math.floor(rand() * 3);
    const isHighArc = rand() > 0.62;
    for (let i = 0; i < count; i++) {
      const cx = x + i * 2.4;
      const baseH = getHeightAt(cx);
      const arcBoost = isHighArc ? Math.sin((i / (count - 1)) * Math.PI) * 2.3 : 0;
      const isGem = isHighArc && i === Math.floor(count / 2) && rand() > 0.45;
      pickups.push({
        id: `pk-${pId++}`,
        kind: isGem ? 'gem' : 'coin',
        x: cx,
        y: baseH + 1.35 + arcBoost,
        value: isGem ? 2 : 25,
        collected: false,
      });
    }
  }

  // Place fuel cans reliably every ~135m
  for (let fx = 125; fx < finishX - 40; fx += 130 + rand() * 25) {
    pickups.push({
      id: `fuel-${pId++}`,
      kind: 'fuel',
      x: fx,
      y: getHeightAt(fx) + 1.2,
      value: 45,
      collected: false,
    });
  }

  // Place background 3D props
  const props: TerrainProp[] = [];
  for (let x = -10; x < finishX + 80; x += 14 + rand() * 16) {
    const y = getHeightAt(x);
    const kind: TerrainProp['kind'] =
      biome === 'desert'
        ? rand() > 0.35
          ? 'cactus'
          : 'rock'
        : biome === 'neon_city'
          ? 'lamp'
          : biome === 'arctic'
            ? rand() > 0.5
              ? 'rock'
              : 'tree'
            : rand() > 0.3
              ? 'tree'
              : 'rock';
    props.push({
      kind,
      x,
      y,
      scale: 0.8 + rand() * 0.65,
    });
  }

  return { points, pickups, props, finishX };
}
