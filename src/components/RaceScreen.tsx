import { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Flag,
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
import type {
  AccessoryId,
  BiomeSpec,
  HudSnapshot,
  RaceSummary,
  StuntEvent,
  VehicleSpec,
  VehicleUpgradeLevels,
} from '../types';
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

function DialGauge({
  label,
  ratio,
  color,
}: {
  label: string;
  ratio: number;
  color: string;
}) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const angleDeg = -120 + clamped * 240;
  return (
    <div className="hcr-dial">
      <svg viewBox="0 0 80 80" className="dial-svg">
        <circle cx="40" cy="40" r="35" fill="#0f172a" stroke="#64748b" strokeWidth="4" />
        <path
          d="M 16 56 A 28 28 0 1 1 64 56"
          fill="none"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M 52 15 A 28 28 0 0 1 64 56"
          fill="none"
          stroke={color}
          strokeOpacity="0.65"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <g transform={`rotate(${angleDeg} 40 40)`}>
          <line x1="40" y1="42" x2="40" y2="14" stroke={color} strokeWidth="3.8" strokeLinecap="round" />
        </g>
        <circle cx="40" cy="40" r="5" fill="#f8fafc" />
      </svg>
      <span className="dial-label">{label}</span>
    </div>
  );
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
      <div className="hud-top-stack">
        <div className="hud-top">
          <div className="hud-left-meters">
            <div className={`meter-pill ${lowFuel ? 'danger-pulse' : ''}`}>
              <Fuel size={15} />
              <div className="meter-track">
                <div
                  className="meter-fill fuel-fill"
                  style={{ width: `${Math.max(0, Math.min(100, hud.fuel))}%` }}
                />
              </div>
            </div>

            <div className="hud-currencies">
              <span className="hud-chip coin">
                <Coins size={13} /> {hud.coinsCollected}
              </span>
              <span className="hud-chip gem">
                <Gem size={13} /> {hud.gemsCollected}
              </span>
            </div>
          </div>

          <div className="hud-top-actions">
            <div className="speed-badge">
              <strong>{hud.speedKmh}</strong>
              <span>KM/H</span>
            </div>
            <button type="button" className="hud-icon-btn" onClick={onToggleMute}>
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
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
              {paused ? <Play size={17} /> : <Pause size={17} />}
            </button>
          </div>
        </div>

        {/* Always-Visible Race Distance & Rival Progress */}
        <div className="hud-progress-box">
          <div className="progress-labels">
            <span>{hud.distance}m / {hud.raceLength}m</span>
            <span className={gap >= 0 ? 'lead-pos' : 'behind-pos'}>
              {gap >= 0 ? `+${gap}m LEAD` : `${gap}m RIVAL`}
            </span>
          </div>
          <div className="progress-rail-wrap">
            <div className="progress-rail">
              <div className="progress-fill" style={{ width: `${playerPct}%` }} />
              <div className="rival-marker" style={{ left: `${rivalPct}%` }} title="AI Rival" />
              <div className="player-marker" style={{ left: `${playerPct}%` }} title="You" />
            </div>
            <Flag size={13} className="finish-flag-icon" />
          </div>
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

      {/* Bottom Controls: Realistic HCR Pedals + Twin Dials */}
      {!summary && (
        <div className="pedals-overlay">
          <button
            type="button"
            className="hcr-pedal brake-pedal"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              engineRef.current?.setControls({ brake: true });
            }}
            onPointerUp={() => engineRef.current?.setControls({ brake: false })}
            onPointerCancel={() => engineRef.current?.setControls({ brake: false })}
          >
            <span className="pedal-tread" />
            <span className="pedal-tread" />
            <span className="pedal-tread" />
            <span className="pedal-cap">BRAKE</span>
          </button>

          <div className="hud-dials-center">
            <DialGauge label="RPM" ratio={hud.rpmRatio} color="#ef4444" />
            <DialGauge label="BOOST" ratio={hud.nitro / 100} color="#38bdf8" />
          </div>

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
              <Flame size={20} />
              <span>NITRO</span>
            </button>

            <button
              type="button"
              className="hcr-pedal gas-pedal"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                engineRef.current?.setControls({ gas: true });
              }}
              onPointerUp={() => engineRef.current?.setControls({ gas: false })}
              onPointerCancel={() => engineRef.current?.setControls({ gas: false })}
            >
              <span className="pedal-tread" />
              <span className="pedal-tread" />
              <span className="pedal-tread" />
              <span className="pedal-cap">GAS</span>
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
            <div
              className={`result-banner ${
                summary.wonCup ? 'win' : summary.reason === 'finished' ? 'finish' : 'crash'
              }`}
            >
              {summary.wonCup ? (
                <>
                  <Trophy size={24} /> 1ST PLACE CUP VICTORY!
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
                <strong>
                  {summary.flips} ({summary.stuntScore} pts)
                </strong>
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
