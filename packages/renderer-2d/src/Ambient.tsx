import { Logo } from '@fp/ui';
import { memo, type RefObject, useEffect, useRef } from 'react';
import { cityThumb } from './art.ts';
import { along, type Point, RIVER, ribbon, riverWidth, SIZE, sampleCurve } from './geometry.ts';
import { startLoop } from './motion.ts';
import { TRAM_LINE } from './Scenery.tsx';

const RIVER_CLIP = `polygon(${ribbon(RIVER, riverWidth)
  .map((p) => `${((p.x / SIZE) * 100).toFixed(2)}% ${((p.y / SIZE) * 100).toFixed(2)}%`)
  .join(',')})`;

interface Traveller {
  name: string;
  line: readonly Point[];
  /** Segundos de recorrido y de descanso. */
  run: number;
  rest: number;
  offset: number;
  size: number;
  /** Corrección para que la miniatura pise la línea. */
  dy: number;
  layer: 'river' | 'street';
}
const STREET_A = sampleCurve(
  [
    [846, 912],
    [780, 980],
    [716, 1056],
  ],
  10,
);
const STREET_B = sampleCurve(
  [
    [600, 905],
    [540, 970],
    [470, 1052],
  ],
  10,
);
const STREET_C = sampleCurve(
  [
    [1062, 556],
    [990, 622],
    [926, 700],
  ],
  10,
);
const FLEET: readonly Traveller[] = [
  { name: 'barco_ria', line: RIVER, run: 64, rest: 4, offset: 20, size: 78, dy: -16, layer: 'river' },
  { name: 'trainera', line: RIVER, run: 46, rest: 16, offset: 52, size: 72, dy: -4, layer: 'river' },
  { name: 'gabarra', line: RIVER, run: 92, rest: 10, offset: 74, size: 84, dy: -14, layer: 'river' },
  {
    name: 'tranvia_urbano',
    line: TRAM_LINE,
    run: 24,
    rest: 7,
    offset: 9,
    size: 92,
    dy: -16,
    layer: 'street',
  },
  { name: 'coche_2', line: STREET_A, run: 7, rest: 9, offset: 3, size: 30, dy: -7, layer: 'street' },
  { name: 'taxi', line: STREET_B, run: 7, rest: 13, offset: 0, size: 30, dy: -7, layer: 'street' },
  { name: 'autobus', line: STREET_C, run: 9, rest: 16, offset: 11, size: 42, dy: -9, layer: 'street' },
];

/** Vehículos que recorren la ciudad. Dos capas: la ría pasa bajo los puentes. */
export const Fleet = memo(function Fleet({
  layer,
  unit,
  still,
}: {
  layer: Traveller['layer'];
  unit: RefObject<number>;
  still: boolean;
}) {
  const refs = useRef<(HTMLImageElement | null)[]>([]);
  const fleet = FLEET.filter((v) => v.layer === layer);
  useEffect(() => {
    const place = (now: number) => {
      fleet.forEach((v, i) => {
        const el = refs.current[i];
        if (!el) return;
        const seconds = still ? v.offset * 0.7 + v.run * 0.4 : now / 1000 + v.offset;
        const t = (seconds % (v.run + v.rest)) / v.run;
        if (t > 1) {
          el.style.opacity = '0';
          return;
        }
        const p = along(v.line, t);
        const bob = layer === 'river' && !still ? Math.sin(now / 700 + i) * 1.6 : 0;
        const k = unit.current;
        el.style.opacity = String(Math.min(1, t * 18, (1 - t) * 18));
        el.style.transform = `translate3d(${((p.x - v.size / 2) * k).toFixed(2)}px, ${((p.y - v.size / 2 + v.dy + bob) * k).toFixed(2)}px, 0)`;
      });
    };
    if (still) {
      place(0);
      return;
    }
    return startLoop(place);
  }, [layer, still, unit]);
  return (
    <div className="b2-layer b2-window" aria-hidden>
      {fleet.map((v, i) => (
        <img
          key={v.name}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="b2-traveller"
          src={cityThumb(v.name)}
          alt=""
          style={{ width: `calc(var(--u) * ${v.size})` }}
        />
      ))}
    </div>
  );
});

export const Water = memo(function Water() {
  return (
    <div className="b2-layer b2-window" aria-hidden>
      <div className="b2-layer" style={{ clipPath: RIVER_CLIP }}>
        <div className="b2-waves" />
        <div className="b2-waves b2-waves-2" />
      </div>
    </div>
  );
});

export const Sky = memo(function Sky() {
  return (
    <div className="b2-layer b2-window" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} className={`b2-cloud c${i}`} viewBox="0 0 120 50">
          <path
            d="M20 44C4 44 4 24 20 25 22 8 44 6 50 18 60 4 84 8 84 24 104 18 116 44 96 44Z"
            fill="#fff"
            opacity="0.9"
          />
        </svg>
      ))}
      <Logo className="b2-logo" />
    </div>
  );
});
