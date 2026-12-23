import { Check, Flame, Gauge, Paintbrush, Sparkles, Wrench, X } from 'lucide-react';
import { SKINS, UpgradeKey, UPGRADES } from '../game/types';

interface ShopModalProps {
  coins: number;
  upgrades: Record<UpgradeKey, number>;
  unlockedSkins: string[];
  selectedSkin: string;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onSelectSkin: (id: string) => void;
  onClose: () => void;
}

const ICONS: Record<UpgradeKey, typeof Wrench> = {
  blade: Wrench,
  engine: Gauge,
  drift: Sparkles,
  salt: Sparkles,
  heated: Flame,
};

export function ShopModal({
  coins,
  upgrades,
  unlockedSkins,
  selectedSkin,
  onBuyUpgrade,
  onSelectSkin,
  onClose,
}: ShopModalProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(10, 18, 28, 0.56)' }}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-white/15 shadow-2xl overflow-hidden animate-modal-in max-h-[90vh] flex flex-col"
        style={{ backgroundColor: 'rgba(20, 31, 45, 0.96)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#f8f5ef] leading-tight">
              Alpine Garage
            </h2>
            <p className="text-xs text-[#b8c7d8] mt-0.5">
              Upgrades apply live to your snowplow · Timer is paused
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] text-[#9eb2c7]">Available</div>
              <div className="font-mono-num text-xl font-bold text-[#f4b63f]">${coins}</div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="h-9 w-9 rounded-lg border border-white/15 text-[#dce6f2] flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Close garage"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="overflow-y-auto p-6 space-y-6">
          {/* Upgrades list */}
          <div className="space-y-2.5">
            {UPGRADES.map((u) => {
              const lv = upgrades[u.key];
              const isMax = lv >= u.maxLevel;
              const cost = isMax ? 0 : u.costs[lv];
              const canAfford = !isMax && coins >= cost;
              const Icon = ICONS[u.key];

              return (
                <div
                  key={u.key}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 border-b border-white/8 last:border-b-0"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0 text-[#f4b63f] border border-white/10"
                      style={{ backgroundColor: 'rgba(244, 182, 63, 0.1)' }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span className="font-display font-bold text-base text-[#f8f5ef]">
                          {u.label}
                        </span>
                        <span className="font-mono-num text-xs text-[#9ec4e6]">
                          Lv {lv}/{u.maxLevel} · {u.statLabel(lv)}
                        </span>
                      </div>
                      <p className="text-xs text-[#aabace] mt-0.5 leading-snug">{u.shortDesc}</p>
                      <div className="flex items-center gap-1 mt-2">
                        {Array.from({ length: u.maxLevel }).map((_, i) => (
                          <div
                            key={i}
                            className="h-1.5 w-7 rounded-sm"
                            style={{
                              backgroundColor: i < lv ? '#f4b63f' : 'rgba(255, 255, 255, 0.14)',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyUpgrade(u.key)}
                    className={`shrink-0 px-4 py-2 rounded-lg text-sm font-semibold font-mono-num transition-colors whitespace-nowrap min-w-[104px] ${
                      isMax
                        ? 'text-[#7fd6a6] border border-[#7fd6a6]/25 cursor-default'
                        : canAfford
                          ? 'bg-[#f4b63f] hover:bg-[#ffc857] text-[#172230] cursor-pointer'
                          : 'text-[#8ea0b5] border border-white/12 cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'Maxed' : `$${cost}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Truck Paint Skins */}
          <div className="pt-2 border-t border-white/10">
            <div className="flex items-center gap-2 mb-3 text-sm font-display font-bold text-[#f8f5ef]">
              <Paintbrush className="w-4 h-4 text-[#f4b63f]" />
              Cab Paint
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {SKINS.map((s) => {
                const owned = unlockedSkins.includes(s.id);
                const active = selectedSkin === s.id;
                const affordable = coins >= s.cost;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!owned && !affordable}
                    onClick={() => onSelectSkin(s.id)}
                    className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      active
                        ? 'border-[#f4b63f] bg-white/10'
                        : 'border-white/12 hover:bg-white/6'
                    }`}
                  >
                    <div
                      className="h-8 w-8 rounded-lg border border-white/25 flex items-center justify-center shadow-inner"
                      style={{ backgroundColor: s.swatch }}
                    >
                      {active && <Check className="w-4 h-4 text-white drop-shadow" />}
                    </div>
                    <div className="text-xs font-medium text-[#f1f5f9] truncate max-w-full">{s.name}</div>
                    <div className="font-mono-num text-[11px] text-[#f4b63f]">
                      {owned ? (active ? 'Equipped' : 'Owned') : `$${s.cost}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg font-display font-bold text-sm bg-[#f4b63f] hover:bg-[#ffca5c] text-[#172230] transition-colors cursor-pointer"
          >
            Back to Plowing
          </button>
        </div>
      </div>
    </div>
  );
}
