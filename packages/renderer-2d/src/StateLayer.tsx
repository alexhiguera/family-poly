import { BOARD, type Deed, type Player, type PublicState, tileAt } from '@fp/game-engine';
import { colorHex, number } from '@fp/shared';
import type { PlayingEvent } from '@fp/ui';
import { type CSSProperties, memo } from 'react';
import { center, SIZE, sideOf, tileBox, tileRect } from './geometry.ts';
import { bandRect } from './Tiles.tsx';

export const tokenThumb = (token: string): string => `/thumbs/tokens/${token}.webp`;

function House({ x, y, fresh }: { x: number; y: number; fresh: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={fresh ? 'b2-drop' : undefined}>
        <ellipse cy="10" rx="11" ry="2.600" opacity="0.35" />
        <path
          d="M-11 0 0-10.500 11 0H8V10H-8V0Z"
          fill="none"
          stroke="#fff"
          strokeWidth="4.500"
          strokeLinejoin="round"
        />
        <path d="M-8-1V10H8V-1Z" fill="#fff7e4" stroke="#17323b" strokeWidth="1" />
        <path
          d="M-11 0 0-10.500 11 0Z"
          fill="#25a060"
          stroke="#0f5733"
          strokeWidth="1.400"
          strokeLinejoin="round"
        />
        <path d="M-2.600 10V3.500H2.600V10Z" fill="#b5342c" />
      </g>
    </g>
  );
}
function Hotel({ x, y, fresh }: { x: number; y: number; fresh: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={fresh ? 'b2-drop' : undefined}>
        <ellipse cy="12" rx="22" ry="3" opacity="0.35" />
        <path d="M-19-4V12H19V-4Z" fill="#fff7e4" stroke="#17323b" strokeWidth="1.200" />
        <path
          d="M-23-3-15-13H15L23-3Z"
          fill="#d8293f"
          stroke="#7b1027"
          strokeWidth="1.400"
          strokeLinejoin="round"
        />
        <path d="M-4-13V-18H4V-13Z" fill="#ffc23c" stroke="#7b1027" />
        <g fill="#2f8597">
          {[-14, -7.5, 5, 11.5].map((wx) => (
            <rect key={wx} x={wx} y="1" width="4" height="5.500" />
          ))}
        </g>
        <path d="M-3 12V2.500H3V12Z" fill="#b5342c" />
      </g>
    </g>
  );
}

/** Banderín del dueño, colgado hacia el centro para no tapar la casilla. */
function Pennant({ tile, owner }: { tile: number; owner: Player }) {
  const r = tileRect(tile);
  const side = sideOf(tile);
  // Junto a las esquinas se apartan para no pisarse con los del lado vecino.
  const clear = (start: number) => Math.max(222, Math.min(SIZE - 222, start + 50));
  const [x, y, angle] =
    side === 'bottom'
      ? [clear(r.x), r.y - 1, 180]
      : side === 'top'
        ? [clear(r.x), r.y + r.h + 1, 0]
        : side === 'left'
          ? [r.x + r.w + 1, clear(r.y), -90]
          : [r.x - 1, clear(r.y), 90];
  const turn = (angle * Math.PI) / 180;
  const cx = x - Math.sin(turn) * 15.5;
  const cy = y + Math.cos(turn) * 15.5;
  return (
    <g className="b2-pennant">
      <g transform={`translate(${x} ${y}) rotate(${angle})`}>
        <path d="M-27 0H27V37L0 30-27 37Z" fill="#0b303b" opacity="0.3" transform="translate(1.500 3)" />
        <path
          d="M-27 0H27V35L0 28-27 35Z"
          fill={colorHex(owner.color)}
          stroke="#fff7e4"
          strokeWidth="2.500"
          strokeLinejoin="round"
        />
        <path d="M-27 0H27V5H-27Z" opacity="0.22" />
      </g>
      <image href={tokenThumb(owner.token)} x={cx - 16} y={cy - 16} width="32" height="32" />
    </g>
  );
}

const TileState = memo(function TileState({
  tile,
  deed,
  owner,
  builtLevel,
}: {
  tile: number;
  deed: Deed;
  owner: Player | undefined;
  /** Nivel recién construido, para animar solo ese edificio. */
  builtLevel: number | null;
}) {
  const r = tileRect(tile);
  const b = bandRect(tile);
  const vertical = b.h > b.w;
  const mid = center(b);
  // En los lados el hotel es más ancho que la franja: entra un poco en la casilla.
  const hotel = vertical ? { x: mid.x + (sideOf(tile) === 'left' ? -12 : 12), y: mid.y } : mid;
  const stampY = { bottom: 74, top: 88, left: 68, right: 68, corner: 80 }[sideOf(tile)];
  const isStreet = tileAt(tile).kind === 'street';
  const spot = (i: number, n: number) => {
    const d = (i - (n - 1) / 2) * 21.5;
    return vertical ? { x: mid.x, y: mid.y + d } : { x: mid.x + d, y: mid.y };
  };
  return (
    <g>
      {owner && (
        <>
          <rect
            className="b2-own"
            x={r.x + 3.5}
            y={r.y + 3.5}
            width={r.w - 7}
            height={r.h - 7}
            rx="8"
            fill="none"
            stroke={colorHex(owner.color)}
            strokeWidth="5"
          />
          <Pennant tile={tile} owner={owner} />
        </>
      )}
      {isStreet &&
        deed.level > 0 &&
        deed.level < 5 &&
        Array.from({ length: deed.level }, (_, i) => (
          <House key={i} {...spot(i, deed.level)} fresh={builtLevel === deed.level && i === deed.level - 1} />
        ))}
      {deed.level === 5 && <Hotel {...hotel} fresh={builtLevel === 5} />}
      {deed.mortgaged && (
        <g className="b2-mortgage">
          <rect
            x={r.x + 3}
            y={r.y + 3}
            width={r.w - 6}
            height={r.h - 6}
            rx="8"
            fill="#26414b"
            opacity="0.45"
          />
          <g transform={`translate(${center(r).x} ${r.y + stampY}) rotate(-12)`}>
            <rect
              x="-49"
              y="-13"
              width="98"
              height="26"
              rx="6"
              fill="#fff7e4"
              stroke="#d8293f"
              strokeWidth="3"
            />
            <text textAnchor="middle" y="6" fontSize="16.500" fontWeight={700} fill="#d8293f">
              Hipotecada
            </text>
          </g>
        </g>
      )}
    </g>
  );
});

/** Marco luminoso. Es HTML y no SVG para que su latido no obligue a repintar toda la capa. */
function Highlight({ tile, color, kind }: { tile: number; color: string; kind: 'here' | 'goal' | 'sale' }) {
  return (
    <div className={`b2-hl b2-hl-${kind}`} style={{ ...tileBox(tile), '--c': color } as CSSProperties} />
  );
}

/** Cartel que sale de la casilla en venta o a subasta hacia el centro. */
function SaleTag({
  tile,
  title,
  detail,
  color,
}: {
  tile: number;
  title: string;
  detail: string;
  color: string;
}) {
  const r = tileRect(tile);
  const c = center(r);
  const side = sideOf(tile);
  const reach = 46;
  const x =
    side === 'left' ? r.x + r.w + 92 : side === 'right' ? r.x - 92 : Math.max(262, Math.min(958, c.x));
  const y = side === 'bottom' ? r.y - reach - 30 : side === 'top' ? r.y + r.h + reach + 30 : c.y;
  const tip =
    side === 'bottom'
      ? `M${c.x - 13} ${y + 26}L${c.x} ${r.y - 4}L${c.x + 13} ${y + 26}Z`
      : side === 'top'
        ? `M${c.x - 13} ${y - 26}L${c.x} ${r.y + r.h + 4}L${c.x + 13} ${y - 26}Z`
        : side === 'left'
          ? `M${x - 66} ${y - 12}L${r.x + r.w + 4} ${y}L${x - 66} ${y + 12}Z`
          : `M${x + 66} ${y - 12}L${r.x - 4} ${y}L${x + 66} ${y + 12}Z`;
  return (
    <g className="b2-tag">
      <path d={tip} fill={color} />
      <rect
        x={x - 76}
        y={y - 31}
        width="152"
        height="62"
        rx="16"
        fill={color}
        stroke="#fff7e4"
        strokeWidth="4"
      />
      <text x={x} y={y - 7} textAnchor="middle" fontSize="16" fontWeight={600} fill="#fff7e4">
        {title}
      </text>
      <text x={x} y={y + 20} textAnchor="middle" fontSize="27" fontWeight={700} fill="#ffe08a">
        {detail}
      </text>
    </g>
  );
}

function Pot({ amount }: { amount: number }) {
  return (
    <g transform="translate(80 137)">
      <rect x="-62" y="-17" width="124" height="34" rx="17" fill="#17323b" stroke="#ffc23c" strokeWidth="3" />
      <circle cx="-44" r="10.500" fill="#ffc23c" stroke="#b9780d" strokeWidth="2" />
      <text x="-44" y="5" textAnchor="middle" fontSize="14" fontWeight={700} fill="#7a4c00">
        €
      </text>
      <text x="12" y="7.500" textAnchor="middle" fontSize="22" fontWeight={700} fill="#ffe08a">
        {number(amount)}
      </text>
    </g>
  );
}

/** Todo lo que depende de la partida y no se mueve de sitio. */
export function StateLayer({
  game,
  current,
  busy,
}: {
  game: PublicState;
  current: PlayingEvent | null;
  busy: boolean;
}) {
  const active = game.players.find((p) => p.id === game.turn.playerId);
  const event = current?.event;
  const moving = event?.type === 'moved' ? event : null;
  const color = active ? colorHex(active.color) : '#ffc23c';
  const buying = !busy && game.phase.name === 'buy' ? game.turn.pendingBuy : null;
  const sale = buying === null ? null : tileAt(buying);
  const { auction } = game;
  const bidder = auction && game.players.find((p) => p.id === auction.highBidder);
  const forSale = sale && 'price' in sale ? sale : null;
  return (
    <>
      <svg className="b2-layer b2-type" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
        {BOARD.map(({ id }) => {
          const deed = game.deeds[id];
          if (!deed) return null;
          return (
            <TileState
              key={id}
              tile={id}
              deed={deed}
              owner={game.players.find((p) => p.id === deed.owner)}
              builtLevel={event?.type === 'built' && event.tile === id ? event.level : null}
            />
          );
        })}
        {game.config.rules.bote && <Pot amount={game.pot} />}
        {forSale && (
          <SaleTag tile={forSale.id} title="En venta" detail={`${number(forSale.price)} €`} color="#1c7347" />
        )}
        {auction && (
          <SaleTag
            tile={auction.tile}
            title={bidder ? `Puja de ${bidder.name}` : 'A subasta'}
            detail={bidder ? `${number(auction.highBid)} €` : '¡Pujad!'}
            color="#9c1730"
          />
        )}
      </svg>
      <div className="b2-layer" aria-hidden>
        {active && !moving && !active.bankrupt && !game.result && (
          <Highlight tile={active.position} color={color} kind="here" />
        )}
        {moving && <Highlight tile={moving.to} color={color} kind="goal" />}
        {forSale && <Highlight tile={forSale.id} color="#2fa266" kind="sale" />}
        {auction && <Highlight tile={auction.tile} color="#ffc23c" kind="sale" />}
      </div>
    </>
  );
}
