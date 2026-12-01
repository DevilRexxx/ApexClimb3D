import { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Flame,
  Fuel,
  Gem,
  Home,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BiomeSpec, HudSnapshot, RaceSummary, StuntEvent, VehicleSpec, VehicleUpgradeLevels, AccessoryId } from '../types';
import { GameEngine } from '../game/GameEngine';

interface RaceScreenProps {
  biome: BiomeSpec;
  vehicle: VehicleSpec;
  paintColor: string;
  upgrades: VehicleUpgradeLevels;
  accessories: AccessoryId[];
  bestDistance: number;
  muted: boolean;
  onToggleMute: () => void;
  onRaceFinished: (summary: RaceSummary) => void;
  onExitToGarage: () => void;
}

export function RaceScreen({
  biome,
  vehicle,
  paintColor,
  upgrades,
  accessories,
  bestDistance,
  muted,
  onToggleMute,
  onRaceFinished,
  onExitToGarage,
}: RaceScreenProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<RaceSummary | null>(null);
  const [runKey, setRunKey] = useState(0);
  const [stunts, setStunts] = useState<StuntEvent[]>([]);

  const [hud, setHud] = useState<HudSnapshot>({
    distance: 0,
    rivalDistance: 0,
    raceLength: biome.raceLength,
    speedKmh: 0,
    rpmRatio: 0,
    fuel: 100,
    nitro: 100,
    nitroActive: false,
    coinsCollected: 0,
    gemsCollected: 0,
    stuntScore: 0,
    flips: 0,
    airTime: 0,
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    setSummary(null);
    setPaused(false);

    const engine = new GameEngine({
      container: el,
      biome,
      vehicle,
      paintColor,
      upgrades,
      accessories,
      bestDistance,
      onHud: (next) => setHud(next),
      onStunt: (ev) => {
        setStunts((prev) => [...prev.slice(-3), ev]);
        window.setTimeout(() => {
          setStunts((prev) => prev.filter((item) => item.id !== ev.id));
        }, 1450);
      },
      onFinish: (res) => {
        setSummary(res);
        onRaceFinished(res);
      },
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, biome.id, vehicle.id]);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        engineRef.current?.setControls({ gas: true });
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        engineRef.current?.setControls({ brake: true });
      } else if (e.key === ' ' || e.key === 'Shift') {
        engineRef.current?.setControls({ nitro: true });
      } else if (e.key === 'Escape') {
        setPaused((p) => {
          const next = !p;
          engineRef.current?.setPaused(next);
          return next;
        });
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') {
        engineRef.current?.setControls({ gas: false });
      } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') {
        engineRef.current?.setControls({ brake: false });
      } else if (e.key === ' ' || e.key === 'Shift') {
        engineRef.current?.setControls({ nitro: false });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const playerPct = Math.min(100, Math.max(0, (hud.distance / hud.raceLength) * 100));
  const rivalPct = Math.min(100, Math.max(0, (hud.rivalDistance / hud.raceLength) * 100));
  const gap = hud.distance - hud.rivalDistance;
  const lowFuel = hud.fuel < 25;

  return (
    <div className="race-root">
      <div ref={mountRef} className="race-canvas-host" />

      {/* Top HUD */}
      <div className="hud-top">
        <div className="hud-left-meters">
          <div className={`meter-pill ${lowFuel ? 'danger-pulse' : ''}`}>
            <Fuel size={16} />
            <div className="meter-track">
              <div
                className="meter-fill fuel-fill"
                style={{ width: `${Math.max(0, Math.min(100, hud.fuel))}%` }}
              />
            </div>
          </div>

          <div className="meter-pill">
            <Flame size={16} className="nitro-icon" />
            <div className="meter-track">
              <div
                className="meter-fill nitro-fill"
                style={{ width: `${Math.max(0, Math.min(100, hud.nitro))}%` }}
              />
            </div>
          </div>

          <div className="hud-currencies">
            <span className="hud-chip coin">
              <Coins size={14} /> +{hud.coinsCollected}
            </span>
            <span className="hud-chip gem">
              <Gem size={14} /> +{hud.gemsCollected}
            </span>
          </div>
        </div>

        <div className="hud-progress-box">
          <div className="progress-labels">
            <span>{hud.distance}m / {hud.raceLength}m</span>
            <span className={gap >= 0 ? 'lead-pos' : 'behind-pos'}>
              {gap >= 0 ? `+${gap}m LEAD` : `${gap}m RIVAL`}
            </span>
          </div>
          <div className="progress-rail">
            <div className="rival-marker" style={{ left: `${rivalPct}%` }} title="AI Rival" />
            <div className="player-marker" style={{ left: `${playerPct}%` }} title="You" />
          </div>
        </div>

        <div className="hud-top-actions">
          <div className="speed-badge">
            <strong>{hud.speedKmh}</strong>
            <span>KM/H</span>
          </div>
          <button type="button" className="hud-icon-btn" onClick={onToggleMute}>
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            type="button"
            className="hud-icon-btn"
            onClick={() => {
              const next = !paused;
              setPaused(next);
              engineRef.current?.setPaused(next);
            }}
          >
            {paused ? <Play size={18} /> : <Pause size={18} />}
          </button>
        </div>
      </div>

      {/* Stunt Popups */}
      <div className="stunt-stack">
        {stunts.map((s) => (
          <div key={s.id} className="stunt-popup" style={{ color: s.color }}>
            <span>{s.label}</span>
            {s.points > 0 && <small>+{s.points}</small>}
          </div>
        ))}
      </div>

      {/* Touch & Mouse Pedals */}
      {!summary && (
        <div className="pedals-overlay">
          <button
            type="button"
            className="pedal-btn brake-pedal"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              engineRef.current?.setControls({ brake: true });
            }}
            onPointerUp={() => engineRef.current?.setControls({ brake: false })}
            onPointerCancel={() => engineRef.current?.setControls({ brake: false })}
          >
            <span className="pedal-cap">BRAKE</span>
            <small>A / ←</small>
          </button>

          <div className="right-pedals">
            <button
              type="button"
              className={`nitro-btn ${hud.nitroActive ? 'firing' : ''}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setControls({ nitro: true });
              }}
              onPointerUp={() => engineRef.current?.setControls({ nitro: false })}
              onPointerCancel={() => engineRef.current?.setControls({ nitro: false })}
            >
              <Flame size={22} />
              <span>NITRO</span>
            </button>

            <button
              type="button"
              className="pedal-btn gas-pedal"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setControls({ gas: true });
              }}
              onPointerUp={() => engineRef.current?.setControls({ gas: false })}
              onPointerCancel={() => engineRef.current?.setControls({ gas: false })}
            >
              <span className="pedal-cap">GAS</span>
              <small>D / →</small>
            </button>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {paused && !summary && (
        <div className="race-modal-backdrop">
          <div className="race-modal">
            <h2>RACE PAUSED</h2>
            <p>
              {biome.name} • {hud.distance}m
            </p>
            <div className="modal-btn-col">
              <button
                type="button"
                className="modal-btn primary"
                onClick={() => {
                  setPaused(false);
                  engineRef.current?.setPaused(false);
                }}
              >
                <Play size={18} /> Resume
              </button>
              <button
                type="button"
                className="modal-btn"
                onClick={() => setRunKey((k) => k + 1)}
              >
                <RotateCcw size={18} /> Restart Race
              </button>
              <button type="button" className="modal-btn" onClick={onExitToGarage}>
                <Home size={18} /> Back to Garage
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Results Overlay */}
      {summary && (
        <div className="race-modal-backdrop">
          <div className="race-modal">
            <div className={`result-banner ${summary.wonCup ? 'win' : summary.reason === 'finished' ? 'finish' : 'crash'}`}>
              {summary.wonCup ? (
                <>
                  <Trophy size={26} /> 1ST PLACE CUP VICTORY!
                </>
              ) : summary.reason === 'finished' ? (
                'FINISH LINE CROSSED (2ND)'
              ) : summary.reason === 'out_of_fuel' ? (
                'OUT OF FUEL!'
              ) : (
                'DRIVER DOWN!'
              )}
            </div>

            {summary.isNewBest && <div className="new-best-tag">NEW DISTANCE RECORD!</div>}

            <div className="result-stats">
              <div>
                <span>Distance</span>
                <strong>{summary.distance}m</strong>
              </div>
              <div>
                <span>Flips / Stunts</span>
                <strong>{summary.flips} ({summary.stuntScore} pts)</strong>
              </div>
              <div>
                <span>Coins Earned</span>
                <strong className="gold-text">+{summary.coinsEarned}</strong>
              </div>
              <div>
                <span>Gems Earned</span>
                <strong className="cyan-text">+{summary.gemsEarned}</strong>
              </div>
            </div>

            <div className="modal-btn-row">
              <button
                type="button"
                className="modal-btn primary"
                onClick={() => setRunKey((k) => k + 1)}
              >
                <RotateCcw size={17} /> Race Again
              </button>
              <button type="button" className="modal-btn" onClick={onExitToGarage}>
                <Home size={17} /> Garage
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
