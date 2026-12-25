import {
  GROUPS,
  groupHasBuildings,
  HOTEL_LEVEL,
  mortgageValue,
  ownableAt,
  type PublicState,
  placeAt,
  STATION_TILES,
  siblings,
  tileAt,
  tilesOf,
  UTILITY_TILES,
  unmortgageCost,
  whyNotBuild,
  whyNotMortgage,
  whyNotSellBuilding,
  whyNotUnmortgage,
} from '@fp/game-engine';
import { cityThumb, TILE_ART } from '@fp/renderer-2d/art.ts';
import { euros } from '@fp/shared';
import {
  Buildings,
  Button,
  DeedCard,
  groupVars,
  Icon,
  type IconName,
  Modal,
  tileIcon,
  tileName,
} from '@fp/ui';
import { type PointerEvent, useRef, useState } from 'react';
import { play } from './feedback.ts';
import { currentRent } from './Play.tsx';
import { type MyGame, useMyGame } from './useGame.ts';

const SETS = [
  ...Object.values(GROUPS).map((g) => ({ name: g.name, tiles: g.tiles })),
  { name: 'Transportes', tiles: STATION_TILES },
  { name: 'Servicios', tiles: UTILITY_TILES },
];

export function EstateTab({ onBuilt }: { onBuilt: (tile: number) => void }) {
  const { game, me } = useMyGame();
  const [open, setOpen] = useState<number | null>(null);
  const mine = tilesOf(game, me.id);
  const sets = SETS.filter((s) => s.tiles.some((t) => mine.includes(t)));
  return (
    <div className="page">
      <h1>Tus propiedades</h1>
      {me.jailCards.length > 0 && (
        <p className="notice">
          Tienes {me.jailCards.length === 1 ? 'una carta' : 'dos cartas'} para salir del Calabozo.
        </p>
      )}
      {sets.length === 0 && (
        <p className="empty">Todavía no tienes ninguna. Cuando caigas en una libre podrás comprarla.</p>
      )}
      {sets.map(({ name, tiles }) => {
        const owned = tiles.filter((t) => mine.includes(t)).length;
        return (
          <section key={name} className="group" style={groupVars(tiles[0]!)}>
            <header>
              <h2>{name}</h2>
              <span>{owned === tiles.length ? '¡Completo!' : `${owned} de ${tiles.length}`}</span>
            </header>
            <ul className="title-cards">
              {tiles.map((t) => (
                <li key={t}>
                  <TitleCard tile={t} game={game} me={me} onOpen={() => setOpen(t)} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {open !== null && (
        <TileSheet
          tile={open}
          tiles={sets.flatMap((s) => s.tiles)}
          onTile={setOpen}
          onClose={() => setOpen(null)}
          onBuilt={onBuilt}
        />
      )}
    </div>
  );
}

/** Carta vertical de una propiedad. Las que faltan del grupo se ven apagadas, con su dueño. */
function TitleCard({
  tile,
  game,
  me,
  onOpen,
}: Pick<MyGame, 'game' | 'me'> & { tile: number; onOpen: () => void }) {
  const deed = game.deeds[tile]!;
  const mine = deed.owner === me.id;
  const owner = game.players.find((p) => p.id === deed.owner);
  return (
    <button
      type="button"
      className={`title-card ${mine ? '' : 'missing'} ${deed.mortgaged ? 'mortgaged' : ''}`}
      onClick={onOpen}
    >
      <b>{tileName(game, tile)}</b>
      <img src={cityThumb(TILE_ART[game.config.map][tile]!)} alt="" />
      {deed.level > 0 && <Buildings level={deed.level} />}
      <small>{mine ? currentRent(game, tile) : owner ? `De ${owner.name}` : 'Libre'}</small>
    </button>
  );
}

const SWIPE_PX = 48;

/**
 * Ficha de cualquier casilla; si es de este jugador, con sus operaciones. Deslizando a los lados se pasa
 * a la anterior o a la siguiente de `tiles`.
 */
export function TileSheet({
  tile,
  tiles,
  onTile,
  onClose,
  onBuilt,
}: {
  tile: number;
  tiles: readonly number[];
  onTile: (tile: number) => void;
  onClose: () => void;
  onBuilt: (tile: number) => void;
}) {
  const my = useMyGame();
  const t = tileAt(tile);
  const place = placeAt(my.game.config.map, tile);
  const deed = my.game.deeds[tile];
  const here = my.game.players.filter((p) => !p.bankrupt && p.position === tile);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; dx: number; active: boolean } | null>(null);
  const [side, setSide] = useState(0);
  const go = (step: 1 | -1) => {
    setSide(step);
    onTile(tiles[(tiles.indexOf(tile) + step + tiles.length) % tiles.length]!);
    box.current?.closest('.modal-body')?.scrollTo(0, 0);
  };
  const shift = (dx: number) => box.current?.style.setProperty('--dx', `${dx}px`);
  const end = (e: PointerEvent) => {
    const { current } = drag;
    drag.current = null;
    shift(0);
    if (current?.active && e.type === 'pointerup' && Math.abs(current.dx) > SWIPE_PX)
      go(current.dx < 0 ? 1 : -1);
  };
  return (
    <Modal title={place.name} onClose={onClose}>
      <div
        ref={box}
        className="swipe"
        onPointerDown={(e) => {
          if (e.isPrimary) drag.current = { x: e.clientX, y: e.clientY, dx: 0, active: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          d.dx = e.clientX - d.x;
          if (!d.active && Math.abs(d.dx) > 12 && Math.abs(d.dx) > Math.abs(e.clientY - d.y)) {
            d.active = true;
            // Con el puntero capturado, soltar encima de un botón ya no lo pulsa.
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          if (d.active) shift(d.dx);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <nav className="pager" aria-label="Otras casillas">
          <Button icon="back" aria-label="Casilla anterior" onClick={() => go(-1)} />
          <span>
            {tiles.indexOf(tile) + 1} de {tiles.length}
          </span>
          <Button icon="next" aria-label="Casilla siguiente" onClick={() => go(1)} />
        </nav>
        <div key={tile} className={`stack sheet ${side > 0 ? 'from-right' : side < 0 ? 'from-left' : ''}`}>
          {deed ? (
            <DeedCard tile={tile} game={my.game} />
          ) : (
            <article className="deed plain">
              <header>
                <h3>{place.name}</h3>
              </header>
              <Icon name={tileIcon(tile)} size="7rem" />
              <p>{place.blurb}</p>
            </article>
          )}
          {t.kind === 'parking' && my.game.config.rules.bote && (
            <p className="notice">Ahora mismo hay {euros(my.game.pot)} en el bote.</p>
          )}
          {deed && !deed.owner && <p className="quiet">Está libre: la compra quien caiga aquí.</p>}
          {here.length > 0 && <p className="quiet">Aquí: {here.map((p) => p.name).join(', ')}.</p>}
          {deed?.owner === my.me.id && !my.me.bankrupt && (
            <Operations {...my} tile={tile} onBuilt={() => onBuilt(tile)} />
          )}
        </div>
      </div>
    </Modal>
  );
}

function Operations({ game, me, free, tile, onBuilt }: MyGame & { tile: number; onBuilt: () => void }) {
  const t = ownableAt(tile);
  const deed = game.deeds[tile]!;
  const built = t.kind === 'street' && groupHasBuildings(game, tile);
  const groupRefund =
    t.kind === 'street'
      ? siblings(tile).reduce((sum, n) => sum + (levelOf(game, n) * t.houseCost) / 2, 0)
      : 0;
  return (
    <div className="ops">
      {t.kind === 'street' && !deed.mortgaged && deed.level < HOTEL_LEVEL && (
        <Op
          tone="green"
          icon={deed.level === 4 ? 'hotel' : 'house'}
          label={deed.level === 4 ? 'Construir hotel' : 'Construir casa'}
          amount={-t.houseCost}
          why={whyNotBuild(game, me.id, tile)}
          free={free}
          run={async () => {
            if (await play({ type: 'build', tile }, 'Construido.')) onBuilt();
          }}
        />
      )}
      {deed.level > 0 && t.kind === 'street' && (
        <Op
          icon="minus"
          label={deed.level === HOTEL_LEVEL ? 'Vender hotel' : 'Vender una casa'}
          amount={t.houseCost / 2}
          why={whyNotSellBuilding(game, me.id, tile)}
          free={free}
          run={() => play({ type: 'sellBuilding', tile }, 'Vendido.')}
        />
      )}
      {built && (
        <Op
          icon="trash"
          label="Vender todo el grupo"
          amount={groupRefund}
          why={null}
          free={free}
          run={() => play({ type: 'sellGroup', tile }, 'Edificios vendidos.')}
        />
      )}
      {!deed.mortgaged ? (
        <Op
          icon="lock"
          label="Hipotecar"
          amount={mortgageValue(t)}
          why={whyNotMortgage(game, me.id, tile)}
          free={free}
          run={() => play({ type: 'mortgage', tile }, 'Hipotecada.')}
        />
      ) : (
        <Op
          tone="green"
          icon="check"
          label="Levantar hipoteca"
          amount={-unmortgageCost(game, tile)}
          why={whyNotUnmortgage(game, me.id, tile)}
          free={free}
          run={() => play({ type: 'unmortgage', tile }, 'Hipoteca levantada.')}
        />
      )}
    </div>
  );
}

const levelOf = (game: PublicState, tile: number) => game.deeds[tile]?.level ?? 0;

function Op(props: {
  icon: IconName;
  label: string;
  amount: number;
  why: string | null;
  free: boolean;
  run: () => void;
  tone?: 'green';
}) {
  const { icon, label, amount, why, free, run, tone } = props;
  return (
    <div className="op">
      <Button tone={tone ?? 'plain'} size="lg" icon={icon} disabled={!free || why !== null} onClick={run}>
        {label}
        <b className="op-amount">
          {amount < 0 ? '−' : '+'}
          {euros(Math.abs(amount))}
        </b>
      </Button>
      {why && <p className="hint">{why}</p>}
    </div>
  );
}
