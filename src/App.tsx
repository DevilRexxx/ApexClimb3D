import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useState } from 'react';
import type { AccessoryId, BiomeId, PlayerSave, RaceSummary, UpgradeKey, VehicleId } from './types';
import { ACCESSORIES, BIOMES, UPGRADE_META, VEHICLES, getUpgradeCost } from './data/gameCatalog';
import { loadSave, writeSave } from './utils/storage';
import { soundEngine } from './utils/sound';
import { GarageScreen } from './components/GarageScreen';
import { RaceScreen } from './components/RaceScreen';

class GameErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null as string | null };

  static getDerivedStateFromError(err: Error) {
    return { error: err?.message || String(err) };
  }

  componentDidCatch(err: Error, info: ErrorInfo) {
    console.error('Apex Climb 3D error:', err, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 24, color: '#fca5a5', background: '#0b1120', minHeight: '100vh' }}>
          <h2 style={{ marginTop: 0 }}>Apex Climb 3D failed to initialize</h2>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{this.state.error}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [save, setSave] = useState<PlayerSave>(() => loadSave());
  const [screen, setScreen] = useState<'garage' | 'race'>('garage');

  useEffect(() => {
    soundEngine.setMuted(save.muted);
    writeSave(save);
  }, [save]);

  const updateSave = useCallback((updater: (prev: PlayerSave) => PlayerSave) => {
    setSave((prev) => updater(prev));
  }, []);

  const activeVehicle = VEHICLES.find((v) => v.id === save.selectedVehicle) || VEHICLES[0];
  const activeBiome = BIOMES.find((b) => b.id === save.selectedBiome) || BIOMES[0];

  const handleUnlockVehicle = (id: VehicleId) => {
    const veh = VEHICLES.find((v) => v.id === id);
    if (!veh) return;
    updateSave((prev) => {
      if (prev.unlockedVehicles.includes(id) || prev.coins < veh.unlockCoins) return prev;
      return {
        ...prev,
        coins: prev.coins - veh.unlockCoins,
        unlockedVehicles: [...prev.unlockedVehicles, id],
        selectedVehicle: id,
      };
    });
  };

  const handleUnlockBiome = (id: BiomeId) => {
    const bio = BIOMES.find((b) => b.id === id);
    if (!bio) return;
    updateSave((prev) => {
      if (prev.unlockedBiomes.includes(id) || prev.coins < bio.unlockCoins) return prev;
      return {
        ...prev,
        coins: prev.coins - bio.unlockCoins,
        unlockedBiomes: [...prev.unlockedBiomes, id],
        selectedBiome: id,
      };
    });
  };

  const handleUpgrade = (key: UpgradeKey) => {
    updateSave((prev) => {
      const vid = prev.selectedVehicle;
      const curLv = prev.upgrades[vid][key];
      const maxLv = UPGRADE_META[key].maxLevel;
      const cost = getUpgradeCost(key, curLv);
      if (curLv >= maxLv || prev.coins < cost) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        upgrades: {
          ...prev.upgrades,
          [vid]: { ...prev.upgrades[vid], [key]: curLv + 1 },
        },
      };
    });
  };

  const handleSetPaint = (hex: string) => {
    updateSave((prev) => ({
      ...prev,
      paintColors: { ...prev.paintColors, [prev.selectedVehicle]: hex },
    }));
  };

  const handleToggleAccessory = (id: AccessoryId) => {
    const spec = ACCESSORIES.find((a) => a.id === id);
    if (!spec) return;
    updateSave((prev) => {
      const vid = prev.selectedVehicle;
      const owned = prev.unlockedAccessories.includes(id);
      if (!owned) {
        if (prev.coins < spec.costCoins) return prev;
        return {
          ...prev,
          coins: prev.coins - spec.costCoins,
          unlockedAccessories: [...prev.unlockedAccessories, id],
          equippedAccessories: {
            ...prev.equippedAccessories,
            [vid]: [...(prev.equippedAccessories[vid] || []), id],
          },
        };
      }

      const cur = prev.equippedAccessories[vid] || [];
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      return {
        ...prev,
        equippedAccessories: { ...prev.equippedAccessories, [vid]: next },
      };
    });
  };

  const handleRaceFinished = useCallback(
    (summary: RaceSummary) => {
      updateSave((prev) => {
        const bid = prev.selectedBiome;
        return {
          ...prev,
          coins: prev.coins + summary.coinsEarned,
          gems: prev.gems + summary.gemsEarned,
          bestDistances: {
            ...prev.bestDistances,
            [bid]: Math.max(prev.bestDistances[bid] || 0, summary.distance),
          },
          cupWins: {
            ...prev.cupWins,
            [bid]: (prev.cupWins[bid] || 0) + (summary.wonCup ? 1 : 0),
          },
        };
      });
    },
    [updateSave]
  );

  if (screen === 'race') {
    return (
      <GameErrorBoundary>
        <RaceScreen
          biome={activeBiome}
          vehicle={activeVehicle}
          paintColor={save.paintColors[activeVehicle.id] || activeVehicle.defaultColor}
          upgrades={save.upgrades[activeVehicle.id]}
          accessories={save.equippedAccessories[activeVehicle.id] || []}
          bestDistance={save.bestDistances[activeBiome.id] || 0}
          muted={save.muted}
          onToggleMute={() => updateSave((p) => ({ ...p, muted: !p.muted }))}
          onRaceFinished={handleRaceFinished}
          onExitToGarage={() => setScreen('garage')}
        />
      </GameErrorBoundary>
    );
  }

  return (
    <GameErrorBoundary>
      <GarageScreen
        save={save}
        onStartRace={() => setScreen('race')}
        onSelectVehicle={(id) => updateSave((p) => ({ ...p, selectedVehicle: id }))}
        onUnlockVehicle={handleUnlockVehicle}
        onSelectBiome={(id) => updateSave((p) => ({ ...p, selectedBiome: id }))}
        onUnlockBiome={handleUnlockBiome}
        onUpgrade={handleUpgrade}
        onSetPaint={handleSetPaint}
        onToggleAccessory={handleToggleAccessory}
        onToggleMute={() => updateSave((p) => ({ ...p, muted: !p.muted }))}
      />
    </GameErrorBoundary>
  );
}
