import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Flag,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { MiniMap } from './components/MiniMap';
import { ShopModal } from './components/ShopModal';
import { TitleOverlay } from './components/TitleOverlay';
import { SnowPlowEngine } from './game/engine';
import { FloatingPopup, HudSnapshot, UpgradeKey } from './game/types';

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SnowPlowEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    setIsTouch(window.matchMedia('(pointer: coarse)').matches);
  }, []);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new SnowPlowEngine(
      el,
      (snap) => setHud(snap),
      (popup) => {
        setPopups((prev) => [...prev.slice(-6), popup]);
        window.setTimeout(() => {
          setPopups((prev) => prev.filter((p) => p.id !== popup.id));
        }, 900);
      },
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const drawSnowMap = useCallback((ctx: CanvasRenderingContext2D, size: number) => {
    engineRef.current?.drawSnowMap(ctx, size);
  }, []);

  const handleBuyUpgrade = useCallback((key: UpgradeKey) => {
    engineRef.current?.buyUpgrade(key);
  }, []);

  const handleSelectSkin = useCallback((id: string) => {
    engineRef.current?.selectOrBuySkin(id);
  }, []);

  const mode = hud?.mode ?? 'title';
  const lowTime = hud !== null && hud.timeLeft <= 20;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#cce0f3]">
      {/* Isolated WebGL canvas mount — React UI updates never re-render or tear down the 3D scene */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Floating world-projected popups */}
      <div className="fixed inset-0 z-15 pointer-events-none overflow-hidden">
        {popups.map((p) => (
          <div
            key={p.id}
            className="absolute animate-float-pop text-center"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            <div
              className="font-display font-extrabold text-xl drop-shadow-[0_2px_6px_rgba(10,18,28,0.8)]"
              style={{ color: p.color }}
            >
              {p.text}
            </div>
            {p.subText && (
              <div className="text-[11px] font-semibold text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                {p.subText}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Title Screen over live orbiting alpine town */}
      {mode === 'title' && hud && (
        <TitleOverlay
          bestScore={hud.bestScore}
          coins={hud.coins}
          muted={hud.muted}
          onStart={() => engineRef.current?.startGame()}
          onToggleMute={() => engineRef.current?.toggleMute()}
        />
      )}

      {/* Active Playing HUD (zero backdrop-filter over WebGL; >88% unobstructed center) */}
      {mode === 'playing' && hud && (
        <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-5">
          {/* Top bar clusters */}
          <div className="flex items-start justify-between gap-4">
            {/* Top-left: Shift progress & timer */}
            <div
              className="rounded-xl border border-white/15 px-4 py-2.5 shadow-lg min-w-[205px]"
              style={{ backgroundColor: 'rgba(18, 29, 43, 0.86)' }}
            >
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-xs font-medium text-[#b9cde0] truncate">
                  Shift {hud.shift} · {hud.shiftName}
                </div>
                <div
                  className={`font-mono-num text-lg font-bold leading-none ${
                    lowTime ? 'text-[#ff7d61]' : 'text-[#f8f5ef]'
                  }`}
                >
                  {formatTime(hud.timeLeft)}
                </div>
              </div>

              <div className="mt-2 relative h-2.5 rounded-sm overflow-hidden bg-white/14">
                <div
                  className="absolute inset-y-0 left-0 transition-transform duration-150 origin-left"
                  style={{
                    width: '100%',
                    transform: `scaleX(${Math.min(1, hud.clearedPct / 100)})`,
                    backgroundColor: hud.targetReached ? '#67e0a3' : '#7ac8f5',
                  }}
                />
                {/* Target tick marker */}
                <div
                  className="absolute inset-y-0 w-0.5 bg-[#f4b63f]"
                  style={{ left: `${hud.targetPct}%` }}
                  aria-hidden="true"
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono-num text-[#c6d7e8]">
                <span>{Math.floor(hud.clearedPct)}% cleared</span>
                <span className={hud.targetReached ? 'text-[#67e0a3] font-semibold' : 'text-[#f4b63f]'}>
                  {hud.targetReached ? 'Goal met!' : `Goal ${hud.targetPct}%`}
                </span>
              </div>
            </div>

            {/* Top-right: Coins + compact icon controls */}
            <div className="flex items-center gap-2 pointer-events-auto">
              <div
                className="rounded-xl border border-white/15 px-3.5 py-2 shadow-lg flex items-center gap-3"
                style={{ backgroundColor: 'rgba(18, 29, 43, 0.86)' }}
              >
                <div className="text-right">
                  <div className="text-[10px] text-[#9fb5cb] leading-none">Cash</div>
                  <div className="font-mono-num text-lg font-bold text-[#f4b63f] leading-tight">
                    ${hud.coins}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleShop()}
                className="h-11 px-3 rounded-xl border border-white/15 text-[#f8f5ef] hover:bg-[#243952] transition-colors flex items-center gap-1.5 text-sm font-medium cursor-pointer shadow-lg"
                style={{ backgroundColor: 'rgba(18, 29, 43, 0.86)' }}
                title="Open Garage (B)"
              >
                <Wrench className="w-4 h-4 text-[#f4b63f]" />
                <span className="hidden sm:inline">Shop</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                className="h-11 w-11 rounded-xl border border-white/15 text-[#f8f5ef] hover:bg-[#243952] transition-colors flex items-center justify-center cursor-pointer shadow-lg"
                style={{ backgroundColor: 'rgba(18, 29, 43, 0.86)' }}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              >
                {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.setMode('paused')}
                className="h-11 w-11 rounded-xl border border-white/15 text-[#f8f5ef] hover:bg-[#243952] transition-colors flex items-center justify-center cursor-pointer shadow-lg"
                style={{ backgroundColor: 'rgba(18, 29, 43, 0.86)' }}
                aria-label="Pause game"
              >
                <Pause className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Center-bottom subtle contextual prompts & active combo meter */}
          <div className="flex items-end justify-between gap-4">
            {/* Bottom-left: subtle control strip or touch pad */}
            <div className="flex flex-col items-start gap-2">
              {hud.nearGarage && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleShop()}
                  className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#f4b63f]/70 text-[#f8f5ef] text-xs font-semibold shadow-lg cursor-pointer"
                  style={{ backgroundColor: 'rgba(20, 32, 46, 0.92)' }}
                >
                  <Wrench className="w-3.5 h-3.5 text-[#f4b63f]" />
                  Press B · Open Garage
                </button>
              )}
              {hud.targetReached && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.finishShiftEarly()}
                  className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#67e0a3]/70 text-[#10261b] bg-[#67e0a3] hover:bg-[#82edb6] text-xs font-bold shadow-lg cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Finish Shift (Enter)
                </button>
              )}

              {isTouch ? (
                <div className="pointer-events-auto flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onPointerDown={() => engineRef.current?.setTouchControl({ steer: 1 })}
                    onPointerUp={() => engineRef.current?.setTouchControl({ steer: 0 })}
                    onPointerLeave={() => engineRef.current?.setTouchControl({ steer: 0 })}
                    className="h-12 w-12 rounded-xl border border-white/25 text-white font-bold text-lg active:bg-white/20"
                    style={{ backgroundColor: 'rgba(18, 29, 43, 0.78)' }}
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => engineRef.current?.setTouchControl({ steer: -1 })}
                    onPointerUp={() => engineRef.current?.setTouchControl({ steer: 0 })}
                    onPointerLeave={() => engineRef.current?.setTouchControl({ steer: 0 })}
                    className="h-12 w-12 rounded-xl border border-white/25 text-white font-bold text-lg active:bg-white/20"
                    style={{ backgroundColor: 'rgba(18, 29, 43, 0.78)' }}
                  >
                    ›
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => engineRef.current?.setTouchControl({ throttle: 1 })}
                    onPointerUp={() => engineRef.current?.setTouchControl({ throttle: 0 })}
                    onPointerLeave={() => engineRef.current?.setTouchControl({ throttle: 0 })}
                    className="h-12 px-4 rounded-xl border border-white/25 text-white font-bold text-xs active:bg-white/20"
                    style={{ backgroundColor: 'rgba(18, 29, 43, 0.78)' }}
                  >
                    Gas
                  </button>
                  <button
                    type="button"
                    onPointerDown={() => engineRef.current?.setTouchControl({ drift: true })}
                    onPointerUp={() => engineRef.current?.setTouchControl({ drift: false })}
                    onPointerLeave={() => engineRef.current?.setTouchControl({ drift: false })}
                    className="h-12 px-4 rounded-xl border border-[#f4b63f]/50 text-[#f4b63f] font-bold text-xs active:bg-[#f4b63f]/25"
                    style={{ backgroundColor: 'rgba(18, 29, 43, 0.78)' }}
                  >
                    Drift
                  </button>
                </div>
              ) : (
                <div className="text-[11px] text-white/85 font-medium drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)] hidden sm:block">
                  WASD Drive · Space Drift · H Horn · R Reset
                </div>
              )}
            </div>

            {/* Bottom-center: Active Drift Combo counter (only appears when plowing/drifting) */}
            {(hud.comboBank > 0 || hud.isDrifting) && (
              <div
                className="rounded-xl border border-[#f4b63f]/50 px-5 py-2 shadow-xl text-center min-w-[164px] transition-transform duration-150"
                style={{
                  backgroundColor: 'rgba(18, 29, 43, 0.9)',
                  transform: hud.isDrifting ? 'scale(1.06)' : 'scale(1)',
                }}
              >
                <div className="flex items-baseline justify-center gap-2">
                  <span className="font-display font-extrabold text-2xl text-[#f4b63f] leading-none">
                    ×{hud.comboMult}
                  </span>
                  <span className="font-mono-num text-base font-bold text-[#f8f5ef] leading-none">
                    +${hud.comboBank}
                  </span>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full origin-left"
                    style={{
                      width: '100%',
                      transform: `scaleX(${hud.comboTimer})`,
                      backgroundColor: hud.isDrifting ? '#7ac8f5' : '#f4b63f',
                    }}
                  />
                </div>
                {hud.isDrifting && (
                  <div className="text-[10px] font-bold text-[#8fd3ff] mt-0.5 tracking-wider">
                    Drift
                  </div>
                )}
              </div>
            )}

            {/* Bottom-right: MiniMap & compact speedometer */}
            <div className="flex items-end gap-2.5">
              <div
                className="rounded-lg border border-white/15 px-3 py-1.5 shadow-lg text-right hidden sm:block"
                style={{ backgroundColor: 'rgba(18, 29, 43, 0.86)' }}
              >
                <div className="font-mono-num text-xl font-bold text-[#f8f5ef] leading-none">
                  {hud.speedKmh}
                </div>
                <div className="text-[10px] text-[#9fb5cb] leading-tight">km/h</div>
                <div className="mt-1.5 w-12 h-1.5 rounded-sm bg-white/15 overflow-hidden">
                  <div
                    className="h-full origin-left"
                    style={{
                      width: '100%',
                      transform: `scaleX(${hud.boostActive ? 1 : hud.boostCharge})`,
                      backgroundColor: hud.boostActive ? '#ff9f43' : '#7ac8f5',
                    }}
                  />
                </div>
              </div>
              <MiniMap
                drawSnowMap={drawSnowMap}
                snowMapVersion={hud.snowMapVersion}
                truckX={hud.truckX}
                truckZ={hud.truckZ}
                truckHeading={hud.truckHeading}
                entities={hud.entities}
              />
            </div>
          </div>
        </div>
      )}

      {/* Alpine Garage Shop Modal */}
      {mode === 'shop' && hud && (
        <ShopModal
          coins={hud.coins}
          upgrades={hud.upgrades}
          unlockedSkins={hud.unlockedSkins}
          selectedSkin={hud.selectedSkin}
          onBuyUpgrade={handleBuyUpgrade}
          onSelectSkin={handleSelectSkin}
          onClose={() => engineRef.current?.closeShop()}
        />
      )}

      {/* Pause Modal */}
      {mode === 'paused' && hud && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 18, 28, 0.54)' }}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/15 p-6 shadow-2xl animate-modal-in text-center"
            style={{ backgroundColor: 'rgba(20, 31, 45, 0.96)' }}
          >
            <h2 className="font-display text-2xl font-bold text-[#f8f5ef]">Paused</h2>
            <p className="text-xs text-[#aabace] mt-1">
              Shift {hud.shift} · {Math.floor(hud.clearedPct)}% cleared · {formatTime(hud.timeLeft)} left
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setMode('playing')}
                className="w-full py-2.5 rounded-xl font-display font-bold bg-[#f4b63f] hover:bg-[#ffca5c] text-[#172230] flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.toggleShop()}
                className="w-full py-2.5 rounded-xl font-semibold border border-white/15 text-[#f8f5ef] hover:bg-white/10 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-[#f4b63f]" />
                Open Garage
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.retryShift()}
                className="w-full py-2.5 rounded-xl font-semibold border border-white/15 text-[#dce6f2] hover:bg-white/10 flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Restart Shift
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shift Complete / Time Up Modal */}
      {(mode === 'shiftComplete' || mode === 'timeUp') && hud?.lastSummary && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(10, 18, 28, 0.58)' }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/15 p-6 shadow-2xl animate-modal-in"
            style={{ backgroundColor: 'rgba(20, 31, 45, 0.96)' }}
          >
            <div className="text-center">
              <h2 className="font-display text-3xl font-extrabold text-[#f8f5ef]">
                {hud.lastSummary.passed ? 'Roads Clear!' : 'Storm Won'}
              </h2>
              <p className="text-sm text-[#b9cde0] mt-1">
                Shift {hud.shift} · {hud.shiftName}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 text-center">
              <div className="py-2.5 border-y border-white/10">
                <div className="text-[11px] text-[#9eb2c7]">Cleared</div>
                <div className="font-mono-num text-2xl font-bold text-[#7ac8f5]">
                  {hud.lastSummary.clearedPct}%
                </div>
              </div>
              <div className="py-2.5 border-y border-white/10">
                <div className="text-[11px] text-[#9eb2c7]">Earned</div>
                <div className="font-mono-num text-2xl font-bold text-[#f4b63f]">
                  +${hud.lastSummary.shiftCoins}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 text-sm font-mono-num text-[#d5e2ef]">
              {hud.lastSummary.targetBonus > 0 && (
                <div className="flex justify-between">
                  <span className="font-sans text-[#aabace]">Shift Bonus</span>
                  <span>+${hud.lastSummary.targetBonus}</span>
                </div>
              )}
              {hud.lastSummary.timeBonus > 0 && (
                <div className="flex justify-between">
                  <span className="font-sans text-[#aabace]">Time Bonus</span>
                  <span>+${hud.lastSummary.timeBonus}</span>
                </div>
              )}
              {hud.lastSummary.spotlessBonus > 0 && (
                <div className="flex justify-between text-[#67e0a3]">
                  <span className="font-sans">Spotless Town Bonus</span>
                  <span>+${hud.lastSummary.spotlessBonus}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-white/10">
                <span className="font-sans text-[#aabace]">Peak Drift Combo</span>
                <span>×{hud.lastSummary.bestCombo}</span>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.setMode('shop')}
                className="flex-1 py-2.5 px-4 rounded-xl font-semibold border border-white/15 text-[#f8f5ef] hover:bg-white/10 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Wrench className="w-4 h-4 text-[#f4b63f]" />
                Garage (${hud.coins})
              </button>
              <button
                type="button"
                onClick={() =>
                  hud.lastSummary?.passed
                    ? engineRef.current?.startNextShift()
                    : engineRef.current?.retryShift()
                }
                className="flex-1 py-2.5 px-4 rounded-xl font-display font-bold bg-[#f4b63f] hover:bg-[#ffca5c] text-[#172230] flex items-center justify-center gap-2 cursor-pointer"
              >
                {hud.lastSummary.passed ? (
                  <>
                    Next Shift
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4" />
                    Retry Shift
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
