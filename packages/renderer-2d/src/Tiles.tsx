import { BOARD, GROUPS, isOwnable, type Tile, tileAt } from '@fp/game-engine';
import { number } from '@fp/shared';
import { memo, type ReactNode } from 'react';
import { cityThumb, fitName, TILE_ART } from './art.ts';
import { type Rect, SIZE, sideOf, tileRect } from './geometry.ts';
import { Clover, Crew } from './Scenery.tsx';

const GAP = 2;
export const BAND = 28;
const INK = '#17323b';

export function bandColor(t: Tile): string | null {
  if (t.kind === 'street') return GROUPS[t.group].color;
  if (t.kind === 'station') return '#3b4f58';
  if (t.kind === 'utility') return '#7e9aa5';
  return null;
}

/** Franja interior de la casilla: color del grupo y solar para las casas. */
export function bandRect(id: number): Rect {
  const r = tileRect(id);
  switch (sideOf(id)) {
    case 'bottom':
      return { x: r.x + 5, y: r.y + 5, w: r.w - 10, h: BAND };
    case 'top':
      return { x: r.x + 5, y: r.y + r.h - 5 - BAND, w: r.w - 10, h: BAND };
    case 'left':
      return { x: r.x + r.w - 5 - BAND, y: r.y + 5, w: BAND, h: r.h - 10 };
    default:
      return { x: r.x + 5, y: r.y + 5, w: BAND, h: r.h - 10 };
  }
}

function Art({ tile, x, y, size }: { tile: Tile; x: number; y: number; size: number }) {
  const thumb = TILE_ART[tile.id];
  if (thumb) return <image href={cityThumb(thumb)} x={x} y={y} width={size} height={size} />;
  const c = `translate(${x + size / 2} ${y + size / 2}) scale(${size / 62})`;
  if (tile.kind === 'card')
    return (
      <g transform={c}>
        <circle r="30" fill={tile.deck === 'suerte' ? '#f28b2c' : '#2d86c4'} />
        <circle r="26.500" fill="none" stroke="#fff7e4" strokeWidth="1.500" strokeDasharray="3 3.500" />
        <g transform={tile.deck === 'suerte' ? 'translate(0 -1)' : 'translate(0 -5) scale(.95)'}>
          {tile.deck === 'suerte' ? <Clover /> : <Crew />}
        </g>
      </g>
    );
  return (
    <g transform={c}>
      <Pintxos />
    </g>
  );
}

/** Bandeja de pintxos para la casilla «Ronda de Pintxos». */
function Pintxos() {
  return (
    <g>
      <ellipse cy="19" rx="30" ry="9.500" fill="#cfd9dc" />
      <ellipse cy="16.500" rx="30" ry="9.500" fill="#fff" stroke="#b9c6ca" />
      {(
        [
          [-15, 12, '#d8293f'],
          [15, 12, '#2fa266'],
          [0, 17, '#f5b81c'],
        ] as const
      ).map(([x, y, color]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M-10-3H10L8.500 4H-8.500Z" fill="#d99a4e" />
          <ellipse cy="-3.500" rx="10.500" ry="4" fill="#f3cf8e" />
          <ellipse cy="-8" rx="8" ry="5" fill={color} />
          <circle cy="-14" r="4.200" fill="#6f8f2f" />
          <path d="M0-5V-29" stroke="#8a5a3b" strokeWidth="1.700" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

function Name({
  text,
  x,
  y,
  width,
  size = 17,
}: {
  text: string;
  x: number;
  y: number;
  width: number;
  size?: number;
}) {
  const { lines, size: fit } = fitName(text, width, 2, size);
  const gap = fit * 0.98;
  return (
    <text textAnchor="middle" fontSize={fit} fontWeight={600} fill={INK}>
      {lines.map((line, i) => (
        <tspan key={line} x={x} y={y + (i - (lines.length - 1) / 2) * gap + fit * 0.35}>
          {line}
        </tspan>
      ))}
    </text>
  );
}

function Price({ tile, x, y }: { tile: Tile; x: number; y: number }) {
  if (tile.kind === 'card') return null;
  const tax = tile.kind === 'tax';
  if (!tax && !isOwnable(tile)) return null;
  const text = `${number(tax ? tile.amount : tile.price)} €`;
  return (
    <g>
      {tax && <rect x={x - 32} y={y - 10.5} width="64" height="21" rx="10.500" fill="#d8293f" />}
      <text
        x={x}
        y={y + 5.8}
        textAnchor="middle"
        fontSize="17"
        fontWeight={600}
        fill={tax ? '#fff' : '#7a5410'}
      >
        {text}
      </text>
    </g>
  );
}

function Face({ tile }: { tile: Tile }) {
  const { id, name } = tile;
  const r = tileRect(id);
  const side = sideOf(id);
  const color = bandColor(tile);
  const b = bandRect(id);
  const cx = r.x + r.w / 2;
  const upright = side === 'bottom' || side === 'top';
  // Con dos líneas de nombre todo se separa un poco del borde.
  const two = fitName(name, upright ? 86 : color ? 112 : 142, 2, 17).lines.length > 1;
  let body: ReactNode;
  if (upright) {
    const up = side === 'bottom';
    const size = color ? 72 : 78;
    const artY = up ? r.y + (color ? 32 : 18) : r.y + (color ? 57 : 60);
    body = (
      <>
        <Art tile={tile} x={cx - size / 2} y={artY} size={size} />
        <Name
          text={name}
          x={cx}
          y={up ? r.y + (two ? 115 : 120) : r.y + (two ? 26 : 24)}
          width={86}
          size={16.5}
        />
        <Price tile={tile} x={cx} y={up ? r.y + 143 : r.y + (two ? 51 : 47)} />
      </>
    );
  } else {
    const x0 = side === 'left' ? r.x + 6 : r.x + (color ? 36 : 6);
    const w = color ? 118 : 148;
    const size = 62;
    const plain = tile.kind === 'card';
    body = (
      <>
        <Art tile={tile} x={plain ? x0 + w / 2 - size / 2 : x0 + w - size - 1} y={r.y + 36} size={size - 2} />
        <Name text={name} x={x0 + w / 2} y={r.y + (two ? 25 : 22)} width={w - 6} size={17} />
        <Price tile={tile} x={x0 + (w - size) / 2 + 1} y={r.y + 70} />
      </>
    );
  }
  return (
    <g>
      <rect
        x={r.x + GAP}
        y={r.y + GAP}
        width={r.w - GAP * 2}
        height={r.h - GAP * 2}
        rx="9"
        fill="url(#b2-paper)"
      />
      {color && (
        <>
          <rect
            x={r.x + 5}
            y={r.y + 5}
            width={r.w - 10}
            height={r.h - 10}
            rx="7"
            fill={color}
            opacity={tile.kind === 'street' ? 0.17 : 0.1}
          />
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="6" fill={color} />
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="6" fill="url(#b2-gloss)" />
        </>
      )}
      {body}
    </g>
  );
}

function Corners() {
  const c = 1060;
  return (
    <>
      {/* Salida */}
      <g transform={`translate(${c} ${c})`}>
        <rect x="2" y="2" width="156" height="156" rx="12" fill="url(#b2-go)" />
        <g stroke="#fff" strokeWidth="2" opacity="0.22">
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={`M80 88L${80 + Math.cos((i * Math.PI) / 6) * 72} ${88 + Math.sin((i * Math.PI) / 6) * 62}`}
            />
          ))}
        </g>
        <text
          x="80"
          y="40"
          textAnchor="middle"
          fontSize="35"
          fontWeight={700}
          fill="#fff7e4"
          stroke="#8a1229"
          strokeWidth="6"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          SALIDA
        </text>
        <path
          d="M14 96 52 62V82H146V110H52V130Z"
          fill="#fff7e4"
          stroke="#8a1229"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <text x="96" y="102.500" textAnchor="middle" fontSize="19" fontWeight={700} fill="#b91c36">
          +200 €
        </text>
        <text x="80" y="149" textAnchor="middle" fontSize="14.500" fontWeight={600} fill="#fff7e4">
          Cobras al pasar
        </text>
      </g>
      {/* Calabozo */}
      <g transform={`translate(0 ${c})`}>
        <rect x="2" y="2" width="156" height="156" rx="12" fill="url(#b2-paper)" />
        <rect x="46" y="34" width="106" height="88" rx="9" fill="#6f8790" />
        <rect x="46" y="34" width="106" height="88" rx="9" fill="url(#b2-bricks)" />
        <image href={cityThumb('calabozo')} x="57" y="35" width="84" height="84" opacity="0.9" />
        <text
          transform="translate(29 78) rotate(-90)"
          textAnchor="middle"
          fontSize="15"
          fontWeight={600}
          fill={INK}
        >
          De visita
        </text>
        <text x="80" y="26" textAnchor="middle" fontSize="20" fontWeight={700} fill={INK}>
          El Calabozo
        </text>
      </g>
      {/* Aparcamiento */}
      <g>
        <rect x="2" y="2" width="156" height="156" rx="12" fill="#56666d" />
        <g stroke="#fff7e4" strokeWidth="3.500" strokeLinecap="round" opacity="0.8">
          <path d="M52 50V112M108 50V112" />
        </g>
        <image href={cityThumb('cartel_parking')} x="-8" y="42" width="74" height="74" />
        <image href={cityThumb('coche_1')} x="102" y="52" width="56" height="56" />
        <text x="80" y="33" textAnchor="middle" fontSize="20.500" fontWeight={700} fill="#fff7e4">
          Aparcamiento
        </text>
      </g>
      {/* Al Calabozo */}
      <g transform={`translate(${c} 0)`}>
        <rect x="2" y="2" width="156" height="156" rx="12" fill="url(#b2-police)" />
        <circle cx="80" cy="84" r="52" fill="#fff" opacity="0.12" />
        <image href={cityThumb('calabozo')} x="33" y="28" width="94" height="94" />
        <g transform="translate(80 30)">
          <rect x="-15" y="-2" width="30" height="7" rx="3" fill="#0b303b" />
          <path d="M-11-2A11 11 0 0 1 11-2Z" fill="#ff5a57" />
        </g>
        <text
          x="80"
          y="146"
          textAnchor="middle"
          fontSize="21"
          fontWeight={700}
          fill="#fff7e4"
          stroke="#0e2c59"
          strokeWidth="5"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          ¡Al Calabozo!
        </text>
      </g>
    </>
  );
}

/** Caras de las 40 casillas. Es estática: el estado se pinta en otra capa. */
export const Tiles = memo(function Tiles() {
  return (
    <svg
      className="b2-layer b2-type"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      role="img"
      aria-label="Tablero de Family Poly"
    >
      <defs>
        <linearGradient id="b2-paper" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor="#f8e8c4" />
        </linearGradient>
        <linearGradient id="b2-gloss" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.4" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id="b2-go" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f4606a" />
          <stop offset="1" stopColor="#c01d37" />
        </linearGradient>
        <linearGradient id="b2-police" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4c8fd6" />
          <stop offset="1" stopColor="#1c4d93" />
        </linearGradient>
        <pattern id="b2-bricks" width="22" height="14" patternUnits="userSpaceOnUse">
          <path d="M0 0H22M0 7H22M5.500 0V7M16.500 7V14" stroke="#5a717a" strokeWidth="1.300" fill="none" />
        </pattern>
      </defs>
      {BOARD.filter((t) => sideOf(t.id) !== 'corner').map((t) => (
        <Face key={t.id} tile={tileAt(t.id)} />
      ))}
      <Corners />
    </svg>
  );
});
