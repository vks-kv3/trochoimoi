import { useEffect, useRef } from 'react';
import { MinimapEntity } from '../game/types';

interface MiniMapProps {
  drawSnowMap: (ctx: CanvasRenderingContext2D, size: number) => void;
  snowMapVersion: number;
  truckX: number;
  truckZ: number;
  truckHeading: number;
  entities: MinimapEntity[];
}

export function MiniMap({
  drawSnowMap,
  snowMapVersion,
  truckX,
  truckZ,
  truckHeading,
  entities,
}: MiniMapProps) {
  const baseCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const size = 96;

  // Redraw road snow base only when snow changes
  useEffect(() => {
    const c = baseCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    drawSnowMap(ctx, size);
  }, [drawSnowMap, snowMapVersion]);

  const tx = truckX * size;
  const tz = truckZ * size;
  const deg = (truckHeading * 180) / Math.PI;

  return (
    <div
      className="relative rounded-lg overflow-hidden border border-white/20 shadow-lg"
      style={{ width: size, height: size, backgroundColor: 'rgba(20, 30, 44, 0.92)' }}
      aria-label="Town snow map"
    >
      <canvas ref={baseCanvasRef} width={size} height={size} className="block w-full h-full" />
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="absolute inset-0 pointer-events-none"
      >
        {entities.map((e, i) => {
          const ex = e.x * size;
          const ez = e.z * size;
          if (e.kind === 'garage') {
            return (
              <rect
                key={`g-${i}`}
                x={ex - 4}
                y={ez - 4}
                width={8}
                height={8}
                rx={1.5}
                fill="#f5b83a"
                stroke="#1c2736"
                strokeWidth={1}
              />
            );
          }
          if (e.kind === 'golden') {
            return <circle key={`d-${i}`} cx={ex} cy={ez} r={3.2} fill="#ffd452" stroke="#573900" strokeWidth={0.9} />;
          }
          return <circle key={`c-${i}`} cx={ex} cy={ez} r={2.9} fill="#ef6249" stroke="#ffffff" strokeWidth={0.9} />;
        })}

        {/* Truck arrow rotated to match world heading (+Z forward) */}
        <g transform={`translate(${tx.toFixed(1)}, ${tz.toFixed(1)}) rotate(${(-deg + 180).toFixed(1)})`}>
          <polygon points="0,-5.5 4,4.2 0,2.2 -4,4.2" fill="#e64539" stroke="#ffffff" strokeWidth={1.2} />
        </g>
      </svg>
    </div>
  );
}
