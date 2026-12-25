import {
  activePlayers,
  deedOf,
  mortgagedTransferFee,
  type PlayerId,
  type PublicState,
  playerOf,
  type Trade,
  type TradeSide,
  tilesOf,
  whyNotTrade,
  whyNotTradeTile,
} from '@fp/game-engine';
import { colorHex, euros } from '@fp/shared';
import { Avatar, Button, Icon, tileColor, tileName } from '@fp/ui';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';
import { play } from './feedback.ts';
import { type MyGame, useMyGame } from './useGame.ts';

const EMPTY: TradeSide = { cash: 0, tiles: [], jailCards: 0 };
interface Draft {
  to: PlayerId;
  give: TradeSide;
  want: TradeSide;
}

export function TradesTab() {
  const my = useMyGame();
  const { game, me, free } = my;
  const [draft, setDraft] = useState<Draft | null>(null);
  const building = draft !== null;
  useEffect(() => {
    document.querySelector('.content')?.scrollTo(0, 0);
  }, [building]);
  const partners = activePlayers(game).filter((p) => p.id !== me.id);
  const incoming = game.trades.filter((t) => t.to === me.id);
  const outgoing = game.trades.filter((t) => t.from === me.id);

  if (me.bankrupt) return <div className="page empty">Ya no puedes negociar en esta partida.</div>;
  if (draft && partners.some((p) => p.id === draft.to))
    return <Builder {...my} draft={draft} change={setDraft} close={() => setDraft(null)} />;

  return (
    <div className="page">
      <h1>Tratos</h1>
      {incoming.map((t) => (
        <Offer key={t.id} game={game} trade={t} mine={false}>
          <Button
            tone="green"
            size="lg"
            icon="check"
            disabled={!free || whyNotTrade(game, t.from, t.to, t.give, t.want, 'both') !== null}
            onClick={() => play({ type: 'acceptTrade', id: t.id }, '¡Trato hecho!')}
          >
            Aceptar
          </Button>
          <Button
            size="lg"
            icon="close"
            disabled={!free}
            onClick={() => play({ type: 'rejectTrade', id: t.id })}
          >
            Rechazar
          </Button>
          <Button
            size="lg"
            icon="swap"
            className="full"
            disabled={!free}
            onClick={async () => {
              if (await play({ type: 'rejectTrade', id: t.id }))
                setDraft({ to: t.from, give: t.want, want: t.give });
            }}
          >
            Proponer otra cosa
          </Button>
        </Offer>
      ))}
      {outgoing.map((t) => (
        <Offer key={t.id} game={game} trade={t} mine>
          <Button
            size="lg"
            className="full"
            icon="close"
            disabled={!free}
            onClick={() => play({ type: 'cancelTrade', id: t.id })}
          >
            Retirar oferta
          </Button>
        </Offer>
      ))}
      <section className="new-trade">
        <h2>Proponer un trato a…</h2>
        <ul className="partners">
          {partners.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => setDraft({ to: p.id, give: EMPTY, want: EMPTY })}>
                <Avatar player={p} size={58} />
                <b>{p.name}</b>
                <small>{euros(p.cash)}</small>
              </button>
            </li>
          ))}
        </ul>
        <p className="quiet">Puedes negociar en cualquier momento, aunque no sea tu turno.</p>
      </section>
    </div>
  );
}

function SideList({ game, side }: { game: PublicState; side: TradeSide }) {
  const empty = side.cash === 0 && side.tiles.length === 0 && side.jailCards === 0;
  return (
    <ul className="side-list">
      {side.cash > 0 && (
        <li>
          <Icon name="coin" /> {euros(side.cash)}
        </li>
      )}
      {side.tiles.map((n) => (
        <li key={n} style={{ '--gc': tileColor(n) } as CSSProperties} className="prop">
          {tileName(game, n)}
          {deedOf(game, n).mortgaged && <em>hipotecada</em>}
        </li>
      ))}
      {side.jailCards > 0 && (
        <li>
          <Icon name="card" /> {side.jailCards === 1 ? 'Carta del Calabozo' : '2 cartas del Calabozo'}
        </li>
      )}
      {empty && <li>Nada</li>}
    </ul>
  );
}

function Offer({
  game,
  trade,
  mine,
  children,
}: {
  game: PublicState;
  trade: Trade;
  mine: boolean;
  children: ReactNode;
}) {
  const other = playerOf(game, mine ? trade.to : trade.from);
  const gets = mine ? trade.want : trade.give;
  const gives = mine ? trade.give : trade.want;
  const fee = mortgagedTransferFee(game, gets.tiles);
  const why = whyNotTrade(game, trade.from, trade.to, trade.give, trade.want, 'both');
  return (
    <article className="offer" style={{ '--pc': colorHex(other.color) } as CSSProperties}>
      <header>
        <Avatar player={other} size={44} />
        <h2>{mine ? `Esperando a ${other.name}` : `${other.name} te propone`}</h2>
      </header>
      <div className="sides">
        <div>
          <h3>Tú recibes</h3>
          <SideList game={game} side={gets} />
        </div>
        <div>
          <h3>Tú das</h3>
          <SideList game={game} side={gives} />
        </div>
      </div>
      {fee > 0 && <p className="hint">Pagarás además {euros(fee)} a la Banca por lo hipotecado.</p>}
      {why && !mine && <p className="hint">{why}</p>}
      <div className="offer-actions">{children}</div>
    </article>
  );
}

function Builder({
  game,
  me,
  free,
  draft,
  change,
  close,
}: MyGame & { draft: Draft; change: (d: Draft) => void; close: () => void }) {
  const other = playerOf(game, draft.to);
  const { give, want } = draft;
  const why = whyNotTrade(game, me.id, other.id, give, want, 'from');
  // Que a la otra persona le falte dinero ahora no impide proponerlo.
  const later = why === null ? whyNotTrade(game, me.id, other.id, give, want, 'both') : null;
  const myFee = mortgagedTransferFee(game, want.tiles);
  const otherFee = mortgagedTransferFee(game, give.tiles);
  const blank = [give, want].every((s) => s.cash === 0 && s.tiles.length === 0 && s.jailCards === 0);
  return (
    <div className="page builder">
      <header className="builder-head">
        <Button tone="ghost" icon="back" aria-label="Volver a los tratos" onClick={close} />
        <Avatar player={other} size={44} />
        <h1>Trato con {other.name}</h1>
      </header>
      <SideEditor
        title="Tú das"
        mine
        game={game}
        owner={me.id}
        side={give}
        set={(s) => change({ ...draft, give: s })}
      />
      <SideEditor
        title={`${other.name} te da`}
        game={game}
        owner={other.id}
        side={want}
        set={(s) => change({ ...draft, want: s })}
      />
      <footer className="builder-foot">
        {myFee > 0 && (
          <p className="hint">Pagarás {euros(myFee)} de interés por lo que recibes hipotecado.</p>
        )}
        {otherFee > 0 && (
          <p className="hint">
            {other.name} pagará {euros(otherFee)} de interés por lo hipotecado.
          </p>
        )}
        {!blank && (why ?? later) && <p className="hint">{why ?? later}</p>}
        <Button
          tone="gold"
          size="xl"
          icon="swap"
          disabled={!free || blank || why !== null}
          onClick={async () => {
            if (
              await play(
                { type: 'proposeTrade', to: other.id, give, want },
                `Oferta enviada a ${other.name}.`,
              )
            )
              close();
          }}
        >
          Enviar oferta
        </Button>
      </footer>
    </div>
  );
}

function SideEditor({
  title,
  mine,
  game,
  owner,
  side,
  set,
}: {
  title: string;
  mine?: boolean;
  game: PublicState;
  owner: PlayerId;
  side: TradeSide;
  set: (s: TradeSide) => void;
}) {
  const player = playerOf(game, owner);
  const tiles = tilesOf(game, owner);
  const cash = (n: number) => set({ ...side, cash: Math.max(0, Math.min(player.cash, n)) });
  return (
    <section className="side-editor">
      <h2>{title}</h2>
      <div className="cash-row">
        <Button
          icon="minus"
          aria-label="Quitar 50 €"
          disabled={side.cash === 0}
          onClick={() => cash(side.cash - 50)}
        />
        <label>
          <input
            aria-label={`Dinero: ${title}`}
            inputMode="numeric"
            value={side.cash || ''}
            placeholder="0"
            onChange={(e) => cash(Number(e.target.value.replace(/\D/g, '').slice(0, 7)))}
          />
          <span>€</span>
        </label>
        <Button
          icon="plus"
          aria-label="Añadir 50 €"
          disabled={side.cash >= player.cash}
          onClick={() => cash(side.cash + 50)}
        />
      </div>
      <small className="quiet">
        {mine ? 'Tienes' : 'Tiene'} {euros(player.cash)}
      </small>
      {tiles.length > 0 ? (
        <ul className="chips">
          {tiles.map((n) => {
            const on = side.tiles.includes(n);
            const why = whyNotTradeTile(game, owner, n);
            return (
              <li key={n}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={why !== null && !on}
                  style={{ '--gc': tileColor(n) } as CSSProperties}
                  onClick={() =>
                    set({ ...side, tiles: on ? side.tiles.filter((x) => x !== n) : [...side.tiles, n] })
                  }
                >
                  {tileName(game, n)}
                  {why ? <em>con edificios</em> : deedOf(game, n).mortgaged && <em>hipotecada</em>}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="quiet">Sin propiedades.</p>
      )}
      {player.jailCards.length > 0 && (
        <button
          type="button"
          className="card-toggle"
          aria-pressed={side.jailCards > 0}
          onClick={() => set({ ...side, jailCards: (side.jailCards + 1) % (player.jailCards.length + 1) })}
        >
          <Icon name="card" /> Cartas del Calabozo: {side.jailCards} de {player.jailCards.length}
        </button>
      )}
    </section>
  );
}
