import { Play, Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  bestScore: number;
  coins: number;
  muted: boolean;
  onStart: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({ bestScore, coins, muted, onStart, onToggleMute }: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
      {/* Soft top sky scrim for high-contrast title readability while keeping village center wide open */}
      <div
        className="absolute inset-x-0 top-0 h-56 pointer-events-none"
        style={{
          background: 'linear-gradient(180deg, rgba(16, 28, 44, 0.52) 0%, rgba(16, 28, 44, 0.18) 55%, rgba(16, 28, 44, 0) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-40 pointer-events-none"
        style={{
          background: 'linear-gradient(0deg, rgba(16, 28, 44, 0.58) 0%, rgba(16, 28, 44, 0.2) 55%, rgba(16, 28, 44, 0) 100%)',
        }}
      />

      {/* Top row: Bespoke SVG crest lockup + subtle audio toggle */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="max-w-lg">
          <svg
            viewBox="0 0 430 98"
            className="w-[300px] sm:w-[390px] h-auto drop-shadow-[0_3px_12px_rgba(12,22,36,0.45)]"
            role="img"
            aria-label="Timberline Plow"
          >
            {/* Alpine peaks & snowplow crest icon */}
            <g transform="translate(4, 10)">
              <rect x="0" y="6" width="64" height="64" rx="14" fill="#182738" stroke="#f4b63f" strokeWidth="2.5" />
              <polygon points="10,54 27,22 44,54" fill="#6f90b0" />
              <polygon points="27,22 33,33 27,31 21,33" fill="#f7fbff" />
              <polygon points="28,54 43,29 56,54" fill="#4f6d8c" />
              <polygon points="43,29 48,37 43,36 38,37" fill="#f7fbff" />
              {/* Stylized curved yellow plow blade arc */}
              <path d="M12 52 Q32 45 52 52 L54 60 Q32 54 10 60 Z" fill="#f4b63f" />
              <path d="M15 54 L20 58 M28 51 L33 56 M41 51 L46 56" stroke="#182738" strokeWidth="2.5" strokeLinecap="round" />
            </g>

            {/* Wordmark */}
            <text
              x="82"
              y="47"
              fill="#f9f5ee"
              style={{
                fontFamily: "'Bricolage Grotesque', sans-serif",
                fontWeight: 800,
                fontSize: '40px',
                letterSpacing: '-0.025em',
              }}
            >
              Timberline
            </text>
            <text
              x="84"
              y="76"
              fill="#f4b63f"
              style={{
                fontFamily: "'Bricolage Grotesque', sans-serif",
                fontWeight: 700,
                fontSize: '26px',
                letterSpacing: '0.16em',
              }}
            >
              PLOW
            </text>
          </svg>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          className="pointer-events-auto h-10 w-10 rounded-lg border border-white/25 text-[#f9f5ee] flex items-center justify-center hover:bg-white/15 transition-colors cursor-pointer"
          style={{ backgroundColor: 'rgba(18, 30, 44, 0.78)' }}
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        >
          {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
        </button>
      </div>

      {/* Bottom row: Primary Start CTA + single flat control-hint line + unboxed best/coins */}
      <div className="relative z-10 flex flex-col items-center gap-3 pb-1">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onStart}
            className="pointer-events-auto flex items-center gap-2.5 px-8 py-3.5 rounded-xl font-display font-bold text-lg text-[#17212e] bg-[#f4b63f] hover:bg-[#ffca5c] active:scale-[0.98] transition-all shadow-[0_8px_24px_rgba(12,20,32,0.38)] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-5 h-5 fill-current" />
            Start Shift
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#eef3f8] font-medium tracking-wide drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
          <span>WASD Drive</span>
          <span className="opacity-50" aria-hidden="true">·</span>
          <span>Space Drift</span>
          <span className="opacity-50" aria-hidden="true">·</span>
          <span>H Horn</span>
          <span className="opacity-50" aria-hidden="true">·</span>
          <span>B Shop</span>
          <span className="opacity-50" aria-hidden="true">·</span>
          <span>Esc Pause</span>
          {(bestScore > 0 || coins > 0) && (
            <>
              <span className="opacity-50" aria-hidden="true">·</span>
              <span className="font-mono-num text-[#ffd46b]">
                {coins > 0 ? `$${coins}` : ''}{coins > 0 && bestScore > 0 ? ' · ' : ''}{bestScore > 0 ? `Best ${bestScore}` : ''}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
