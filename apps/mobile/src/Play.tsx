import {
  activePlayers,
  canDeclareBankruptcy,
  cardAt,
  DECKS,
  debtOf,
  type GameEvent,
  JAIL_FINE,
  liquidationValue,
  minBid,
  netWorth,
  ownableAt,
  type Player,
  type PublicState,
  playerOf,
  rentOf,
  tileAt,
  tilesOf,
  whyNotBid,
  whyNotBuild,
} from '@fp/game-engine';
import { colorHex, euros } from '@fp/shared';
import {
  Avatar,
  Button,
  DeedCard,
  DicePair,
  describe,
  groupVars,
  Icon,
  Modal,
  Money,
  purseName,
  REASONS,
  useNet,
  useStage,
} from '@fp/ui';
import { type CSSProperties, type ReactNode, useState } from 'react';
import { play } from './feedback.ts';
import type { Tab } from './Game.tsx';
import { type MyGame, useMyGame } from './useGame.ts';

export function PlayTab({ go }: { go: (tab: Tab) => void }) {
  const my = useMyGame();
  return (
    <div className="play">
      <Scene {...my} />
      <Decision {...my} go={go} />
    </div>
  );
}

// ─── Lo que está pasando ───────────────────────────────────────────────────

function caption(e: GameEvent, game: PublicState, me: Player): string | null {
  if (e.type === 'turnStarted')
    return e.player === me.id ? '¡Te toca!' : `Turno de ${playerOf(game, e.player).name}`;
  if (e.type === 'moved') {
    const n = Math.abs(e.steps);
    const who = e.player === me.id ? 'Avanzas' : `${playerOf(game, e.player).name} avanza`;
    const back = e.player === me.id ? 'Retrocedes' : `${playerOf(game, e.player).name} retrocede`;
    return `${e.steps > 0 ? who : back} ${n} ${n === 1 ? 'casilla' : 'casillas'}`;
  }
  if (e.type === 'diceRolled')
    return e.player === me.id ? 'Lanzas los dados…' : `${playerOf(game, e.player).name} lanza los dados…`;
  if (e.type === 'bankrupt' && e.player === me.id) return 'Estás en bancarrota.';
  return describe(e, game);
}

/** Dados, carta y pagos al ritmo de la tele; en reposo, dónde está cada cual. */
function Scene({ game, me }: MyGame) {
  const current = useStage((s) => s.current);
  const e = current?.event;
  const dice = game.turn.lastDice;
  const text = e ? caption(e, game, me) : null;
  const amount =
    e?.type === 'money' && e.reason !== 'inicio' && (e.to === me.id || e.from === me.id)
      ? { value: e.to === me.id ? e.amount : -e.amount, reason: e.reason }
      : null;

  if (e?.type === 'cardDrawn') {
    const card = cardAt(e.deck, e.card);
    return (
      <section className="scene" aria-live="polite">
        <article className={`drawn ${e.deck}`} key={e.n}>
          <small>
            <Icon name="card" /> {DECKS[e.deck].name} · {playerOf(game, e.player).name}
          </small>
          <h2>{card.title}</h2>
          <p>{card.text}</p>
        </article>
      </section>
    );
  }
  const rolling = e?.type === 'diceRolled';
  if (!e) return <Rest game={game} me={me} />;
  const shownDice = rolling ? e.dice : dice;
  return (
    <section className="scene" aria-live="polite">
      {amount ? (
        <div className={`cash-pop ${amount.value > 0 ? 'in' : 'out'}`} key={e!.n}>
          <strong>
            {amount.value > 0 ? '+' : '−'}
            {euros(Math.abs(amount.value))}
          </strong>
          <span>{REASONS[amount.reason]}</span>
        </div>
      ) : (
        shownDice && (
          <div className="dice-spot">
            <DicePair
              dice={shownDice}
              rollMs={rolling ? current!.duration : undefined}
              rollKey={rolling ? e.n : 0}
            />
          </div>
        )
      )}
      {text && <p className="caption">{text}</p>}
    </section>
  );
}

/** En reposo: dónde está mi ficha y la última tirada. */
function Rest({ game, me }: { game: PublicState; me: Player }) {
  const dice = game.turn.lastDice;
  return (
    <section className="scene resting">
      <div className="spot" style={groupVars(me.position)}>
        <Avatar player={me} size="var(--spot)" />
        <p>
          <small>{me.bankrupt ? 'Fuera de la partida' : game.timeUp ? 'Último turno' : 'Estás en'}</small>
          {!me.bankrupt && <b>{tileAt(me.position).name}</b>}
        </p>
        {dice && <DicePair dice={dice} />}
      </div>
    </section>
  );
}

// ─── Lo que hay que decidir ────────────────────────────────────────────────

function Panel({ title, tone = '', children }: { title: ReactNode; tone?: string; children: ReactNode }) {
  return (
    <section className={`decision ${tone}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function Decision(props: MyGame & { go: (tab: Tab) => void }) {
  const { game, me, settled } = props;
  if (me.bankrupt)
    return (
      <Panel title="Has quedado fuera">
        <p>
          {me.place && `Terminas en el puesto ${me.place}. `}Puedes seguir la partida desde aquí hasta que se
          decida quién gana.
        </p>
        <Standings game={game} me={me} />
      </Panel>
    );
  const { phase } = game;
  if (!settled) return <Waiting {...props} />;
  if (phase.name === 'auction') return <AuctionPanel {...props} />;
  if (debtOf(game, me.id) > 0) return <DebtPanel {...props} />;
  if (phase.actor !== me.id) return <Waiting {...props} />;
  if (phase.name === 'roll') return me.inJail ? <JailPanel {...props} /> : <RollPanel {...props} />;
  if (phase.name === 'buy') return <BuyPanel {...props} />;
  return <EndPanel {...props} />;
}

function RollPanel({ game, free }: MyGame) {
  const again = game.turn.doubles > 0;
  return (
    <Panel title={again ? '¡Dobles! Tiras otra vez' : '¡Te toca!'}>
      {game.turn.doubles === 2 && <p>Cuidado: con otros dobles irás al Calabozo.</p>}
      <Button
        tone="gold"
        size="xl"
        icon="dice"
        className="hero"
        disabled={!free}
        onClick={() => play({ type: 'roll' })}
      >
        Lanzar los dados
      </Button>
    </Panel>
  );
}

function JailPanel({ game, me, free }: MyGame) {
  const max = game.config.jailMaxTurns;
  const last = me.jailTurns + 1 >= max;
  return (
    <Panel title="Estás en el Calabozo">
      <p>
        {last
          ? `Es tu último intento: si no sacas dobles, pagas ${euros(JAIL_FINE)} y avanzas.`
          : `Intento ${me.jailTurns + 1} de ${max}. Con dobles sales gratis.`}
      </p>
      <Button tone="gold" size="xl" icon="dice" disabled={!free} onClick={() => play({ type: 'roll' })}>
        Probar con dobles
      </Button>
      <div className="pair">
        <Button
          size="lg"
          icon="coin"
          disabled={!free || me.cash < JAIL_FINE}
          onClick={() => play({ type: 'payJail' })}
        >
          Pagar {euros(JAIL_FINE)}
        </Button>
        <Button
          size="lg"
          icon="card"
          disabled={!free || me.jailCards.length === 0}
          onClick={() => play({ type: 'useJailCard' })}
        >
          {me.jailCards.length > 0 ? 'Usar carta' : 'Sin cartas'}
        </Button>
      </div>
    </Panel>
  );
}

function BuyPanel({ game, me, free, go }: MyGame & { go: (tab: Tab) => void }) {
  const tile = game.turn.pendingBuy;
  if (tile === null) return null;
  const { price } = ownableAt(tile);
  const short = price - me.cash;
  return (
    <Panel title={<span className="sr-only">Decide si compras</span>} tone="bare tight buy">
      <DeedCard tile={tile} compact />
      <div className="actions">
        {short > 0 && (
          <p className="warn">
            Te faltan {euros(short)}. Puedes hipotecar o hacer un trato antes de decidir.
            <Button size="sm" icon="house" onClick={() => go('bienes')}>
              Mis propiedades
            </Button>
          </p>
        )}
        <div className="pair wide-first">
          <Button tone="green" size="xl" disabled={!free || short > 0} onClick={() => play({ type: 'buy' })}>
            Comprar por <span className="nowrap">{euros(price)}</span>
          </Button>
          <Button size="xl" disabled={!free} onClick={() => play({ type: 'decline' })}>
            {game.config.rules.subastas ? 'A subasta' : 'No comprar'}
          </Button>
        </div>
      </div>
    </Panel>
  );
}

function AuctionPanel({ game, me, free }: MyGame) {
  const [custom, setCustom] = useState('');
  const [deed, setDeed] = useState(false);
  const auction = game.auction;
  if (!auction) return null;
  const { tile, highBid, highBidder, passed } = auction;
  const t = ownableAt(tile);
  const min = minBid(game);
  const out = passed.includes(me.id);
  const leading = highBidder === me.id;
  const quick = highBid ? [highBid + 10, highBid + 50, highBid + 100] : [min, 50, 100];
  const bid = async (amount: number) => {
    if (await play({ type: 'bid', amount })) setCustom('');
  };
  const typed = Number(custom);
  const why = custom ? whyNotBid(game, me.id, typed) : null;
  const inside = activePlayers(game).filter((p) => !passed.includes(p.id));
  return (
    <Panel title="Subasta" tone="tight auction">
      <div className="stack">
        <button type="button" className="lot" style={groupVars(tile)} onClick={() => setDeed(true)}>
          <b>{t.name}</b>
          <span>
            Vale {euros(t.price)} · Ver escritura <Icon name="info" />
          </span>
        </button>
        <div className={`high-bid ${leading ? 'mine' : ''}`} aria-live="polite">
          {highBidder ? (
            <>
              <Avatar player={playerOf(game, highBidder)} size={46} />
              <span>{leading ? 'Vas ganando' : `Gana ${playerOf(game, highBidder).name}`}</span>
              <strong>{euros(highBid)}</strong>
            </>
          ) : (
            <span>
              Nadie ha pujado todavía. Se empieza en <span className="nowrap">{euros(min)}</span>.
            </span>
          )}
        </div>
      </div>
      <div className="stack">
        {out ? (
          <p className="quiet">Te has retirado de esta subasta.</p>
        ) : leading ? (
          <p className="quiet">
            Tu puja es la más alta. {inside.length > 1 ? 'Veamos si alguien la mejora.' : ''}
          </p>
        ) : (
          <>
            <div className="bids">
              {quick.map((n) => (
                <Button key={n} tone="gold" size="lg" disabled={!free || n > me.cash} onClick={() => bid(n)}>
                  {euros(n)}
                </Button>
              ))}
            </div>
            <form
              className="free-bid"
              onSubmit={(e) => {
                e.preventDefault();
                if (custom && !why) void bid(typed);
              }}
            >
              <input
                aria-label="Otra cantidad"
                inputMode="numeric"
                placeholder="Otra cantidad"
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              <Button type="submit" tone="gold" size="lg" disabled={!free || !custom || why !== null}>
                Pujar
              </Button>
            </form>
            {why && <p className="hint">{why}</p>}
            <Button size="lg" disabled={!free} onClick={() => play({ type: 'pass' })}>
              Retirarme
            </Button>
          </>
        )}
      </div>
      {deed && (
        <Modal title="En subasta" onClose={() => setDeed(false)}>
          <DeedCard tile={tile} />
        </Modal>
      )}
    </Panel>
  );
}

function DebtPanel({ game, me, free, go }: MyGame & { go: (tab: Tab) => void }) {
  const debts = game.debts.filter((d) => d.debtor === me.id);
  const total = debtOf(game, me.id);
  const lost = canDeclareBankruptcy(game, me.id);
  const [confirm, setConfirm] = useState(false);
  return (
    <Panel title="No te llega el dinero" tone="alarm">
      <ul className="debts">
        {debts.map((d) => (
          <li key={d.id}>
            <span>
              {REASONS[d.reason]} · {purseName(game, d.creditor)}
            </span>
            <b>{euros(d.amount)}</b>
          </li>
        ))}
        <li className="missing">
          <span>Te faltan</span>
          <b>{euros(Math.max(0, total - me.cash))}</b>
        </li>
      </ul>
      {lost ? (
        <p>
          Aunque lo vendas todo solo reunirías {euros(liquidationValue(game, me.id))}. Aún puedes salvarte con
          un trato.
        </p>
      ) : (
        <p>Vende edificios, hipoteca o negocia. La deuda se paga sola en cuanto tengas suficiente.</p>
      )}
      {lost ? (
        <Button tone="red" size="lg" disabled={!free} onClick={() => setConfirm(true)}>
          Declararme en bancarrota
        </Button>
      ) : (
        <Button
          tone="gold"
          size="xl"
          icon="coin"
          disabled={!free}
          onClick={() => play({ type: 'autoLiquidate' })}
        >
          Reunir automáticamente
        </Button>
      )}
      <div className="pair">
        <Button size="lg" icon="house" onClick={() => go('bienes')}>
          Elegir yo
        </Button>
        <Button size="lg" icon="swap" onClick={() => go('tratos')}>
          Negociar
        </Button>
      </div>
      {confirm && (
        <Modal title="¿Bancarrota?" onClose={() => setConfirm(false)}>
          <div className="stack">
            <p>
              Entregarás todo lo que tienes a {purseName(game, debts[0]!.creditor)} y quedarás fuera de la
              partida.
            </p>
            <Button
              tone="red"
              size="lg"
              disabled={!free}
              onClick={async () => {
                if (await play({ type: 'bankrupt' })) setConfirm(false);
              }}
            >
              Sí, estoy en bancarrota
            </Button>
            <Button size="lg" onClick={() => setConfirm(false)}>
              Seguir intentándolo
            </Button>
          </div>
        </Modal>
      )}
    </Panel>
  );
}

function EndPanel({ game, me, free, go }: MyGame & { go: (tab: Tab) => void }) {
  const site = tilesOf(game, me.id).some((t) => whyNotBuild(game, me.id, t) === null);
  return (
    <Panel title="¿Algo más antes de pasar?">
      {site && (
        <Button size="lg" icon="house" onClick={() => go('bienes')}>
          Puedes construir
        </Button>
      )}
      <Button
        tone="green"
        size="xl"
        icon="check"
        className="hero"
        disabled={!free}
        onClick={() => play({ type: 'endTurn' })}
      >
        Terminar turno
      </Button>
    </Panel>
  );
}

const DOING: Record<PublicState['phase']['name'], string> = {
  roll: 'va a lanzar los dados',
  buy: 'está decidiendo si compra',
  debt: 'está reuniendo dinero',
  manage: 'está terminando su turno',
  auction: 'participa en la subasta',
  over: '',
};

function Waiting({ game, me, settled }: MyGame) {
  const actor = game.phase.actor ? playerOf(game, game.phase.actor) : null;
  const online = useNet((s) => s.room?.seats.find((x) => x.id === actor?.id)?.connected ?? true);
  // Durante las animaciones la fase mostrada aún es la anterior: solo se enseña la tabla.
  return (
    <section className="decision waiting">
      {settled && actor && actor.id !== me.id && (
        <h2 className="now" style={{ '--pc': colorHex(actor.color) } as CSSProperties}>
          <Avatar player={actor} size={44} />
          <span>
            {actor.name} {online ? DOING[game.phase.name] : 'ha perdido la conexión'}
          </span>
        </h2>
      )}
      <Standings game={game} me={me} />
    </section>
  );
}

export function Standings({ game, me, worth }: { game: PublicState; me: Player; worth?: boolean }) {
  const seats = useNet((s) => s.room?.seats);
  const list = worth ? [...game.players].sort((a, b) => value(b) - value(a)) : game.players;
  function value(p: Player) {
    return p.bankrupt ? -(p.place ?? 9) : netWorth(game, p.id);
  }
  return (
    <ul className="standings">
      {list.map((p) => (
        <li
          key={p.id}
          className={`${p.bankrupt ? 'gone' : ''} ${p.id === game.turn.playerId ? 'turn' : ''}`}
          style={{ '--pc': colorHex(p.color) } as CSSProperties}
        >
          <Avatar player={p} size={40} />
          <span>
            <b>{p.id === me.id ? `${p.name} (tú)` : p.name}</b>
            <small>
              {p.bankrupt
                ? 'Fuera de la partida'
                : !(seats?.find((s) => s.id === p.id)?.connected ?? true)
                  ? 'Sin conexión'
                  : p.inJail
                    ? 'En el Calabozo'
                    : tileAt(p.position).name}
            </small>
          </span>
          {!p.bankrupt && <Money value={worth ? netWorth(game, p.id) : p.cash} />}
        </li>
      ))}
    </ul>
  );
}

/** Alquiler que se cobraría ahora mismo, en palabras. */
export function currentRent(game: PublicState, tile: number): string {
  const deed = game.deeds[tile]!;
  if (deed.mortgaged) return 'No cobra: hipotecada';
  if (tileAt(tile).kind === 'utility') return `Cobra ${rentOf(game, tile, 1)} × dados`;
  return `Cobra ${euros(rentOf(game, tile, 0))}`;
}
