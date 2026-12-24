import {
  GROUPS,
  groupHasBuildings,
  HOTEL_LEVEL,
  mortgageValue,
  ownableAt,
  type PublicState,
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
import { euros } from '@fp/shared';
import { Buildings, Button, DeedCard, groupVars, Icon, type IconName, Modal, tileIcon } from '@fp/ui';
import { useState } from 'react';
import { play } from './feedback.ts';
import { currentRent } from './Play.tsx';
import { type MyGame, useMyGame } from './useGame.ts';

const SETS = [
  ...Object.values(GROUPS).map((g) => ({ name: g.name, tiles: g.tiles })),
  { name: 'Transportes', tiles: STATION_TILES },
  { name: 'Servicios', tiles: UTILITY_TILES },
];

export function EstateTab() {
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
        const owned = tiles.filter((t) => mine.includes(t));
        const full = owned.length === tiles.length;
        return (
          <section key={name} className="group" style={groupVars(tiles[0]!)}>
            <header>
              <h2>{name}</h2>
              <span>{full ? '¡Completo!' : `${owned.length} de ${tiles.length}`}</span>
            </header>
            <ul>
              {owned.map((t) => (
                <li key={t}>
                  <button type="button" onClick={() => setOpen(t)}>
                    <Icon name={tileIcon(t)} size={24} />
                    <span>
                      <b>{tileAt(t).name}</b>
                      <small>{currentRent(game, t)}</small>
                    </span>
                    <Buildings level={game.deeds[t]!.level} />
                    <Icon name="next" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {open !== null && <TileSheet tile={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Ficha de cualquier casilla; si es de este jugador, con sus operaciones. */
export function TileSheet({ tile, onClose }: { tile: number; onClose: () => void }) {
  const my = useMyGame();
  const t = tileAt(tile);
  const deed = my.game.deeds[tile];
  const here = my.game.players.filter((p) => !p.bankrupt && p.position === tile);
  return (
    <Modal title={t.name} onClose={onClose}>
      <div className="stack">
        {deed ? <DeedCard tile={tile} game={my.game} /> : <p className="blurb">{t.blurb}</p>}
        {t.kind === 'parking' && my.game.config.rules.bote && (
          <p className="notice">Ahora mismo hay {euros(my.game.pot)} en el bote.</p>
        )}
        {deed && !deed.owner && <p className="quiet">Está libre: la compra quien caiga aquí.</p>}
        {here.length > 0 && <p className="quiet">Aquí: {here.map((p) => p.name).join(', ')}.</p>}
        {deed?.owner === my.me.id && !my.me.bankrupt && <Operations {...my} tile={tile} />}
      </div>
    </Modal>
  );
}

function Operations({ game, me, free, tile }: MyGame & { tile: number }) {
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
          run={() => play({ type: 'build', tile }, 'Construido.')}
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
