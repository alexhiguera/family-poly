import { CardBack } from '@fp/ui';
import { memo } from 'react';
import { cityThumb } from './art.ts';
import { DECK_SPOTS, PLAZA, type Point, ribbon, SIZE, toPath } from './geometry.ts';
import type { Landscape } from './landscapes.ts';

/** Paisaje bajo la ciudad: cielo, montes, suelo, calles y cauce. No cambia nunca. */
export const Ground = memo(function Ground({ land }: { land: Landscape }) {
  const { river, riverWidth, avenue } = land;
  const water = (margin: number) =>
    toPath(
      ribbon(river, (t) => riverWidth(t) + margin),
      true,
    );
  return (
    <svg className="b2-layer" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      <defs>
        <linearGradient id="b2-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={land.sky[0]} />
          <stop offset="1" stopColor={land.sky[1]} />
        </linearGradient>
        {land.relief.map(({ shades }, i) => (
          <linearGradient key={i} id={`b2-relief-${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={shades[0]} />
            <stop offset="1" stopColor={shades[1]} />
          </linearGradient>
        ))}
        <radialGradient id="b2-sun">
          <stop offset="0" stopColor="#fffbe0" />
          <stop offset="0.35" stopColor="#fff0b5" stopOpacity="0.8" />
          <stop offset="1" stopColor="#fff0b5" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="b2-plaza">
          <stop offset="0" stopColor="#efd3a0" />
          <stop offset="1" stopColor="#e2bd80" />
        </radialGradient>
        <linearGradient id="b2-water" x1="1" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#58b7c9" />
          <stop offset="1" stopColor="#1f8aa6" />
        </linearGradient>
        <linearGradient id="b2-frame" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe08a" />
          <stop offset="0.5" stopColor="#e59d1f" />
          <stop offset="1" stopColor="#ffd566" />
        </linearGradient>
        <clipPath id="b2-inner">
          <rect x="166" y="166" width="888" height="888" rx="26" />
        </clipPath>
      </defs>
      <rect width={SIZE} height={SIZE} rx="26" fill={land.base} />
      <g clipPath="url(#b2-inner)">
        <rect x="160" y="160" width="900" height="230" fill="url(#b2-sky)" />
        <circle cx="905" cy="222" r="120" fill="url(#b2-sun)" />
        {land.relief.map(({ d }, i) => (
          <path key={i} d={d} fill={`url(#b2-relief-${i})`} />
        ))}
        <g fill="#79b95f" opacity="0.65">
          {land.parks.map(([cx, cy, rx, ry]) => (
            <ellipse key={`${cx},${cy}`} cx={cx} cy={cy} rx={rx} ry={ry} />
          ))}
        </g>
        <g opacity="0.85">
          {land.blocks.map(({ d, fill }) => (
            <path key={d} d={d} fill={fill} />
          ))}
        </g>
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {(land.tram ? land.streets : [...land.streets, avenue]).map((points, i) => {
            const d = toPath(points);
            return (
              <g key={i}>
                <path d={d} stroke="#c9b68c" strokeWidth="21" />
                <path d={d} stroke="#8d989b" strokeWidth="16" />
                <path d={d} stroke="#fff7e4" strokeWidth="1.8" strokeDasharray="8 9" />
              </g>
            );
          })}
        </g>
        {/* Cauce */}
        <path d={water(20)} fill="#cdb98c" />
        <path d={water(9)} fill="#f3e6c5" />
        <path d={water(0)} fill="url(#b2-water)" />
        {/* Vía del tranvía sobre hierba */}
        {land.tram && (
          <g fill="none">
            <path d={toPath(avenue)} stroke="#e9dcb8" strokeWidth="24" />
            <path d={toPath(avenue)} stroke="#6fb557" strokeWidth="18" />
            <path
              d={toPath(
                ribbon(avenue, () => 8),
                true,
              )}
              stroke="#6c7478"
              strokeWidth="1.8"
            />
          </g>
        )}
        {/* Plaza de los dados */}
        <g transform={`translate(${PLAZA.x} ${PLAZA.y})`}>
          <ellipse rx="142" ry="100" fill="#b8935a" />
          <ellipse cy="-4" rx="140" ry="97" fill="url(#b2-plaza)" />
          <g fill="none" stroke="#cda566" strokeWidth="3">
            <ellipse cy="-4" rx="122" ry="83" />
            <ellipse cy="-4" rx="84" ry="56" />
          </g>
          <g stroke="#cda566" strokeWidth="2.500">
            {Array.from({ length: 16 }, (_, i) => {
              const a = (i / 16) * Math.PI * 2;
              return (
                <path
                  key={i}
                  d={`M${Math.cos(a) * 84} ${Math.sin(a) * 56 - 4}L${Math.cos(a) * 122} ${Math.sin(a) * 83 - 4}`}
                />
              );
            })}
          </g>
        </g>
        {Object.entries(DECK_SPOTS).map(([deck, p]) => (
          <DeckPile key={deck} deck={deck as keyof typeof DECK_SPOTS} x={p.x} y={p.y} />
        ))}
      </g>
      <rect
        x="164"
        y="164"
        width="892"
        height="892"
        rx="28"
        fill="none"
        stroke="url(#b2-frame)"
        strokeWidth="6"
      />
    </svg>
  );
});

function DeckPile({ deck, x, y }: { deck: 'suerte' | 'cuadrilla'; x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="38" rx="50" ry="12" fill="#17323b" opacity="0.25" />
      <g transform="rotate(-9)">
        {[8, 5, 2].map((o) => (
          <rect
            key={o}
            x={-31 + o * 0.6}
            y={-42 + o}
            width="62"
            height="84"
            rx="8"
            fill="#fff7e4"
            stroke="#b99c62"
          />
        ))}
        <CardBack deck={deck} />
      </g>
    </g>
  );
}

/** Los vehículos de la avenida pasan entre las dos mitades de la ciudad. */
const depthAt = (avenue: readonly Point[], x: number) =>
  avenue.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).y;

/** Los puentes no dan sombra en el suelo y la de las torres es estrecha. */
const BRIDGE = /^p|puente|bridge/;
const TOWER = /empire|chrysler|rasca|rockefeller|prisma|times|onu|libertad|shard|columna|pepino/;

export const City = memo(function City({ land, front }: { land: Landscape; front: boolean }) {
  const sprites = land.sprites
    .filter((sprite) => sprite.y > depthAt(land.avenue, sprite.x) + 6 === front)
    .sort((a, b) => a.y - b.y);
  return (
    <svg className="b2-layer" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      {sprites.map(({ name, x, y, size }, i) => (
        <g key={i}>
          {!BRIDGE.test(name) && (
            <ellipse
              cx={x + size * 0.1}
              cy={y - size * (TOWER.test(name) ? 0.07 : 0.13)}
              rx={size * (TOWER.test(name) ? 0.2 : 0.42)}
              ry={size * (TOWER.test(name) ? 0.07 : 0.14)}
              fill="#17323b"
              opacity="0.2"
            />
          )}
          <image href={cityThumb(name)} x={x - size / 2} y={y - size} width={size} height={size} />
        </g>
      ))}
    </svg>
  );
});
