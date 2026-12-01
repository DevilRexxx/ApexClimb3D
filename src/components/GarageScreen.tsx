import { useState } from 'react';
import {
  Check,
  Coins,
  Flame,
  Gauge,
  Gem,
  Lock,
  MapPin,
  Paintbrush,
  Play,
  Shield,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import type { AccessoryId, BiomeId, PlayerSave, UpgradeKey, VehicleId } from '../types';
import {
  ACCESSORIES,
  BIOMES,
  PAINT_SWATCHES,
  UPGRADE_META,
  VEHICLES,
  getUpgradeCost,
} from '../data/gameCatalog';
import { GaragePreview3D } from './GaragePreview3D';

interface GarageScreenProps {
  save: PlayerSave;
  onStartRace: () => void;
  onSelectVehicle: (id: VehicleId) => void;
  onUnlockVehicle: (id: VehicleId) => void;
  onSelectBiome: (id: BiomeId) => void;
  onUnlockBiome: (id: BiomeId) => void;
  onUpgrade: (key: UpgradeKey) => void;
  onSetPaint: (hex: string) => void;
  onToggleAccessory: (id: AccessoryId) => void;
  onToggleMute: () => void;
}

export function GarageScreen({
  save,
  onStartRace,
  onSelectVehicle,
  onUnlockVehicle,
  onSelectBiome,
  onUnlockBiome,
  onUpgrade,
  onSetPaint,
  onToggleAccessory,
  onToggleMute,
}: GarageScreenProps) {
  const [tab, setTab] = useState<'vehicles' | 'tune' | 'parts' | 'tracks'>('vehicles');

  const activeVehicle = VEHICLES.find((v) => v.id === save.selectedVehicle) || VEHICLES[0];
  const activeBiome = BIOMES.find((b) => b.id === save.selectedBiome) || BIOMES[0];
  const activeUpgrades = save.upgrades[activeVehicle.id];
  const activePaint = save.paintColors[activeVehicle.id] || activeVehicle.defaultColor;
  const activeAccessories = save.equippedAccessories[activeVehicle.id] || [];

  return (
    <div className="garage-shell">
      <header className="garage-topbar">
        <div className="brand-block">
          <div className="brand-badge">3D</div>
          <div>
            <h1>APEX CLIMB 3D</h1>
            <span>Cup Rally Edition</span>
          </div>
        </div>

        <div className="currency-bar">
          <div className="curr-pill coin-pill">
            <Coins size={16} />
            <span>{save.coins.toLocaleString()}</span>
          </div>
          <div className="curr-pill gem-pill">
            <Gem size={15} />
            <span>{save.gems}</span>
          </div>
          <button
            type="button"
            className="round-icon-btn"
            onClick={onToggleMute}
            title={save.muted ? 'Unmute Sound' : 'Mute Sound'}
          >
            {save.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      <main className="garage-main">
        <section className="stage-panel">
          <div className="stage-header-info">
            <div>
              <h2>{activeVehicle.name}</h2>
              <p>{activeVehicle.tagline}</p>
            </div>
            <div className="track-pill" style={{ borderColor: activeBiome.accentColor }}>
              <MapPin size={14} style={{ color: activeBiome.accentColor }} />
              <span>{activeBiome.name}</span>
              <span className="best-tag">
                <Trophy size={12} /> {save.bestDistances[activeBiome.id] || 0}m
              </span>
            </div>
          </div>

          <div className="stage-3d-wrap">
            <GaragePreview3D
              vehicle={activeVehicle}
              paintColor={activePaint}
              accessories={activeAccessories}
            />
          </div>

          <div className="stage-cta-row">
            <div className="stat-badges">
              <span>ENG Lv.{activeUpgrades.engine}</span>
              <span>SUSP Lv.{activeUpgrades.suspension}</span>
              <span>TIRE Lv.{activeUpgrades.tires}</span>
              <span>NITRO Lv.{activeUpgrades.nitro}</span>
            </div>

            <button type="button" className="race-start-btn" onClick={onStartRace}>
              <Play size={20} fill="currentColor" />
              <span>RACE CUP ({activeBiome.raceLength}m)</span>
            </button>
          </div>
        </section>

        <section className="drawer-panel">
          <nav className="garage-tabs">
            <button
              type="button"
              className={tab === 'vehicles' ? 'active' : ''}
              onClick={() => setTab('vehicles')}
            >
              <Gauge size={16} />
              <span>Vehicles</span>
            </button>
            <button
              type="button"
              className={tab === 'tune' ? 'active' : ''}
              onClick={() => setTab('tune')}
            >
              <Wrench size={16} />
              <span>Upgrade</span>
            </button>
            <button
              type="button"
              className={tab === 'parts' ? 'active' : ''}
              onClick={() => setTab('parts')}
            >
              <Sparkles size={16} />
              <span>Parts & Paint</span>
            </button>
            <button
              type="button"
              className={tab === 'tracks' ? 'active' : ''}
              onClick={() => setTab('tracks')}
            >
              <MapPin size={16} />
              <span>Tracks</span>
            </button>
          </nav>

          <div className="drawer-scroll">
            {tab === 'vehicles' && (
              <div className="cards-grid">
                {VEHICLES.map((v) => {
                  const unlocked = save.unlockedVehicles.includes(v.id);
                  const selected = save.selectedVehicle === v.id;
                  const canAfford = save.coins >= v.unlockCoins;
                  return (
                    <div key={v.id} className={`item-card ${selected ? 'selected' : ''}`}>
                      <div className="card-top">
                        <div>
                          <h3>{v.name}</h3>
                          <p>{v.tagline}</p>
                        </div>
                        <span
                          className="veh-dot"
                          style={{ background: save.paintColors[v.id] || v.defaultColor }}
                        />
                      </div>

                      <div className="card-footer">
                        {unlocked ? (
                          <button
                            type="button"
                            className={`card-btn ${selected ? 'active-btn' : ''}`}
                            onClick={() => onSelectVehicle(v.id)}
                          >
                            {selected ? (
                              <>
                                <Check size={14} /> Selected
                              </>
                            ) : (
                              'Select'
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            className="card-btn buy-btn"
                            onClick={() => onUnlockVehicle(v.id)}
                          >
                            <Lock size={14} />
                            <span>{v.unlockCoins.toLocaleString()} Coins</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'tune' && (
              <div className="cards-grid">
                {(Object.keys(UPGRADE_META) as UpgradeKey[]).map((key) => {
                  const meta = UPGRADE_META[key];
                  const lv = activeUpgrades[key];
                  const maxed = lv >= meta.maxLevel;
                  const cost = getUpgradeCost(key, lv);
                  const canAfford = save.coins >= cost;
                  return (
                    <div key={key} className="item-card">
                      <div className="card-top">
                        <div>
                          <h3>
                            {meta.label} <small>Lv.{lv}/{meta.maxLevel}</small>
                          </h3>
                          <p>{meta.desc}</p>
                        </div>
                      </div>
                      <div className="level-bars">
                        {Array.from({ length: meta.maxLevel }).map((_, i) => (
                          <span key={i} className={`lv-seg ${i < lv ? 'filled' : ''}`} />
                        ))}
                      </div>
                      <div className="card-footer">
                        <button
                          type="button"
                          disabled={maxed || !canAfford}
                          className={`card-btn ${maxed ? 'maxed-btn' : 'buy-btn'}`}
                          onClick={() => onUpgrade(key)}
                        >
                          {maxed ? 'MAX LEVEL' : `Upgrade • ${cost} Coins`}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {tab === 'parts' && (
              <div className="parts-wrap">
                <div className="paint-box">
                  <div className="paint-label">
                    <Paintbrush size={15} />
                    <span>Body Paint Color</span>
                  </div>
                  <div className="swatch-row">
                    {PAINT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`swatch-btn ${activePaint === hex ? 'active' : ''}`}
                        style={{ backgroundColor: hex }}
                        onClick={() => onSetPaint(hex)}
                        aria-label={`Paint ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="cards-grid">
                  {ACCESSORIES.map((acc) => {
                    const owned = save.unlockedAccessories.includes(acc.id);
                    const equipped = activeAccessories.includes(acc.id);
                    const canAfford = save.coins >= acc.costCoins;
                    return (
                      <div key={acc.id} className={`item-card ${equipped ? 'selected' : ''}`}>
                        <div className="card-top">
                          <div>
                            <h3>
                              {acc.name} <span className="acc-badge">{acc.badge}</span>
                            </h3>
                            <p>{acc.description}</p>
                          </div>
                          {acc.id === 'rollcage' ? <Shield size={18} /> : <Flame size={18} />}
                        </div>
                        <div className="card-footer">
                          <button
                            type="button"
                            disabled={!owned && !canAfford}
                            className={`card-btn ${equipped ? 'active-btn' : 'buy-btn'}`}
                            onClick={() => onToggleAccessory(acc.id)}
                          >
                            {owned
                              ? equipped
                                ? 'Equipped (Tap to Remove)'
                                : 'Equip Part'
                              : `Buy • ${acc.costCoins} Coins`}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'tracks' && (
              <div className="cards-grid">
                {BIOMES.map((b) => {
                  const unlocked = save.unlockedBiomes.includes(b.id);
                  const selected = save.selectedBiome === b.id;
                  const canAfford = save.coins >= b.unlockCoins;
                  return (
                    <div key={b.id} className={`item-card ${selected ? 'selected' : ''}`}>
                      <div className="card-top">
                        <div>
                          <h3>{b.name}</h3>
                          <p>{b.subtitle}</p>
                        </div>
                        <span className="veh-dot" style={{ background: b.accentColor }} />
                      </div>
                      <div className="track-meta-row">
                        <span>Goal: {b.raceLength}m</span>
                        <span>Best: {save.bestDistances[b.id] || 0}m</span>
                        <span>Cups: {save.cupWins[b.id] || 0}</span>
                      </div>
                      <div className="card-footer">
                        {unlocked ? (
                          <button
                            type="button"
                            className={`card-btn ${selected ? 'active-btn' : ''}`}
                            onClick={() => onSelectBiome(b.id)}
                          >
                            {selected ? 'Active Track' : 'Select Track'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            className="card-btn buy-btn"
                            onClick={() => onUnlockBiome(b.id)}
                          >
                            <Lock size={14} />
                            <span>Unlock • {b.unlockCoins} Coins</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
