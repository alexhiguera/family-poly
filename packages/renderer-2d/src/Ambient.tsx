import { Logo } from '@fp/ui';
import { memo, type RefObject, useEffect, useRef } from 'react';
import { cityThumb } from './art.ts';
import { along, ribbon, SIZE } from './geometry.ts';
import type { Landscape, Traveller } from './landscapes.ts';
import { startLoop } from './motion.ts';

/** Vehículos que recorren la ciudad. Dos capas: la ría pasa bajo los puentes. */
export const Fleet = memo(function Fleet({
  land,
  layer,
  unit,
  still,
}: {
  land: Landscape;
  layer: Traveller['layer'];
  unit: RefObject<number>;
  still: boolean;
}) {
  const refs = useRef<(HTMLImageElement | null)[]>([]);
  const fleet = land.fleet.filter((v) => v.layer === layer);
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
  }, [land, layer, still, unit]);
  return (
    <div className="b2-layer b2-window" aria-hidden>
      {fleet.map((v, i) => (
        <img
          key={i}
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

export const Water = memo(function Water({ land }: { land: Landscape }) {
  const clipPath = `polygon(${ribbon(land.river, land.riverWidth)
    .map((p) => `${((p.x / SIZE) * 100).toFixed(2)}% ${((p.y / SIZE) * 100).toFixed(2)}%`)
    .join(',')})`;
  return (
    <div className="b2-layer b2-window" aria-hidden>
      <div className="b2-layer" style={{ clipPath }}>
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
