import {
  cardText,
  type GameEvent,
  MAPS,
  netWorth,
  type Player,
  type PublicState,
  placeAt,
  playerOf,
  type Trade,
  type TradeSide,
  tileAt,
  tilesOf,
} from '@fp/game-engine';
import { ANIMATION_SPEEDS, colorHex, duration, euros, type RoomView } from '@fp/shared';
import {
  Avatar,
  Buildings,
  Button,
  CardBack,
  DeedCard,
  DicePair,
  describe,
  GroupPips,
  groupVars,
  Icon,
  type IconName,
  Modal,
  Money,
  purseName,
  REASONS,
  request,
  TimerRing,
  tileIcon,
  tileName,
  useElapsed,
  useNet,
  useStage,
} from '@fp/ui';
import { type CSSProperties, useEffect, useState } from 'react';
import { toggleFullscreen } from './App.tsx';
import { useInspect } from './Backdrop.tsx';
import { HowTo } from './Help.tsx';
import { JoinCard } from './JoinCard.tsx';
import { attempt, closeRoom, useNav } from './nav.ts';
import { SettingsForm } from './SettingsForm.tsx';
import { change, useSettings } from './settings.ts';
import { Victory } from './Victory.tsx';

const tint = (p: { color: string }) => ({ '--pc': colorHex(p.color) }) as CSSProperties;
type Panel = 'cuentas' | 'moviles' | 'ajustes' | 'ayuda' | 'salir' | null;

export function Game({ room }: { room: RoomView }) {
  const game = useStage((s) => s.game);
  const busy = useStage((s) => s.busy);
  const spectator = useNav((s) => s.spectator);
  const [panel, setPanel] = useState<Panel>(null);
  const [hideResult, setHideResult] = useState(false);
  const inspected = useInspect((s) => s.tile);

  useEffect(() => {
    if (spectator) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'p' && !(e.target instanceof HTMLInputElement)) void pause(true);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [spectator]);

  if (!game) return null;
  const finished = game.result !== null && !busy;
  return (
    <main className="game">
      {!(finished && !hideResult) && <Players game={game} room={room} />}
      <aside className="side">
        <Toolbar room={room} open={setPanel} spectator={Boolean(spectator)} />
        <TurnPanel game={game} room={room} />
        <Context game={game} busy={busy} />
        <Log game={game} />
      </aside>
      <Moment game={game} />
      {inspected !== null && (
        <Modal title={tileName(game, inspected)} onClose={() => useInspect.setState({ tile: null })}>
          <TileInfo tile={inspected} game={game} />
        </Modal>
      )}
      {finished && !hideResult && (
        <Victory game={game} elapsedMs={room.elapsedMs} onBoard={() => setHideResult(true)} />
      )}
      {finished && hideResult && (
        <Button
          className="show-result"
          tone="gold"
          size="lg"
          icon="trophy"
          onClick={() => setHideResult(false)}
        >
          Ver resultado
        </Button>
      )}
      {room.paused && room.status === 'playing' && <Paused room={room} />}
      {panel === 'cuentas' && (
        <Modal title="Clasificación y movimientos" wide onClose={() => setPanel(null)}>
          <Accounts game={game} />
        </Modal>
      )}
      {panel === 'moviles' && (
        <Modal title="Conectar móviles" wide onClose={() => setPanel(null)}>
          <Phones room={room} />
        </Modal>
      )}
      {panel === 'ajustes' && (
        <Modal title="Ajustes" wide onClose={() => setPanel(null)}>
          <SettingsForm />
        </Modal>
      )}
      {panel === 'ayuda' && (
        <Modal title="Cómo jugar" wide onClose={() => setPanel(null)}>
          <HowTo />
        </Modal>
      )}
      {panel === 'salir' && (
        <Modal title="¿Volver al menú?" onClose={() => setPanel(null)}>
          <p>La partida queda guardada y en pausa. La encontrarás en «Continuar partida».</p>
          <div className="row end">
            <Button onClick={() => setPanel(null)}>Seguir jugando</Button>
            <Button tone="gold" icon="save" onClick={() => void closeRoom()}>
              Guardar y salir
            </Button>
          </div>
        </Modal>
      )}
    </main>
  );
}

const pause = (paused: boolean) => attempt(() => request('game:pause', { paused }));

// ─── Jugadores ─────────────────────────────────────────────────────────────

function Players({ game, room }: { game: PublicState; room: RoomView }) {
  return (
    <section className={`players n${game.players.length}`} aria-label="Jugadores">
      {game.players.map((p) => {
        const active = p.id === game.turn.playerId && !game.result;
        const online = room.seats.find((s) => s.id === p.id)?.connected ?? false;
        return (
          <article
            key={p.id}
            className={`player ${active ? 'active' : ''} ${p.bankrupt ? 'out' : ''}`}
            style={tint(p)}
            aria-current={active}
          >
            <Avatar player={p} size="var(--face)" />
            <div>
              <header>
                <h2>{p.name}</h2>
                {p.inJail && <Icon name="lock" title="En el Calabozo" />}
                {p.jailCards.length > 0 && <Icon name="card" title="Tiene carta para salir del Calabozo" />}
                {!online && !p.bankrupt && !game.result && <em>sin conexión</em>}
              </header>
              {p.bankrupt ? <strong className="broke">Bancarrota</strong> : <Money value={p.cash} />}
              {!p.bankrupt && <GroupPips game={game} player={p} />}
            </div>
          </article>
        );
      })}
    </section>
  );
}

// ─── Barra de herramientas ─────────────────────────────────────────────────

function Toolbar({
  room,
  open,
  spectator,
}: {
  room: RoomView;
  open: (p: Panel) => void;
  spectator: boolean;
}) {
  const { view, muted } = useSettings();
  const speed = ANIMATION_SPEEDS.indexOf(room.speed as (typeof ANIMATION_SPEEDS)[number]);
  const items: ([IconName, string, () => void] | false)[] = [
    !spectator && ['pause', 'Pausa', () => void pause(true)],
    [
      view === '3d' ? 'square' : 'cube',
      view === '3d' ? 'Ver en 2D' : 'Ver en 3D',
      () => change({ view: view === '3d' ? '2d' : '3d' }),
    ],
    [muted ? 'mute' : 'volume', muted ? 'Activar sonido' : 'Silenciar', () => change({ muted: !muted })],
    ['expand', 'Pantalla completa', toggleFullscreen],
    ['list', 'Clasificación y movimientos', () => open('cuentas')],
    !spectator && ['phone', 'Conectar móviles', () => open('moviles')],
    ['book', 'Cómo jugar', () => open('ayuda')],
    ['settings', 'Ajustes', () => open('ajustes')],
    !spectator && ['home', 'Menú principal', () => open('salir')],
  ];
  return (
    <nav className="toolbar" aria-label="Herramientas">
      {items.map(
        (item) =>
          item && (
            <Button
              key={item[0]}
              tone="ghost"
              icon={item[0]}
              aria-label={item[1]}
              title={item[1]}
              onClick={item[2]}
            />
          ),
      )}
      {!spectator && (
        <Button
          tone="ghost"
          title="Velocidad de las animaciones"
          aria-label={`Velocidad de las animaciones: ${room.speed}`}
          onClick={() =>
            void attempt(() =>
              request('host:speed', { speed: ANIMATION_SPEEDS[(speed + 1) % ANIMATION_SPEEDS.length]! }),
            )
          }
        >
          ×{String(room.speed).replace('.', ',')}
        </Button>
      )}
    </nav>
  );
}

// ─── Turno ─────────────────────────────────────────────────────────────────

function prompt(game: PublicState, bot: boolean): string {
  const p = game.phase.actor ? playerOf(game, game.phase.actor) : null;
  if (p && bot)
    return game.trades.some((t) => t.from === p.id) ? 'Espera respuesta a su oferta' : 'Está pensando…';
  switch (game.phase.name) {
    case 'roll':
      if (p?.inJail) return 'Paga, usa una carta o busca dobles';
      return game.turn.doubles > 0 ? '¡Dobles! Tira otra vez' : 'Tira los dados desde tu móvil';
    case 'buy':
      return '¿La compras?';
    case 'auction':
      return 'Subasta abierta: pujad desde el móvil';
    case 'debt':
      return 'Tiene que reunir dinero';
    case 'manage':
      return 'Construye, negocia o termina el turno';
    case 'over':
      return 'Partida terminada';
  }
}

function TurnPanel({ game, room }: { game: PublicState; room: RoomView }) {
  const busy = useStage((s) => s.busy);
  const current = useStage((s) => s.current);
  const spectator = useNav((s) => s.spectator);
  const elapsed = useElapsed();
  const view = useSettings((s) => s.view);
  const actorId = !busy && game.phase.actor ? game.phase.actor : game.turn.playerId;
  const p = playerOf(game, actorId);
  const dice = game.turn.lastDice;
  const rolling = current?.event.type === 'diceRolled' ? current : null;
  const limit = room.config.timeLimitMin;
  const left = limit ? limit * 60_000 - elapsed : null;
  const seat = room.seats.find((s) => s.id === p.id);
  const online = seat?.connected;
  return (
    <section className="turn" style={tint(p)}>
      <p className="clock">
        <span>Ronda {game.turn.round}</span>
        <span className={left !== null && left < 300_000 ? 'hurry' : ''}>
          <Icon name="clock" />{' '}
          {left === null ? duration(elapsed) : left > 0 ? `Quedan ${duration(left)}` : 'Último turno'}
        </span>
        {game.config.rules.bote && (
          <span>
            <Icon name="parking" /> Bote {euros(game.pot)}
          </span>
        )}
      </p>
      <div className="who">
        <Avatar player={p} size="4rem" />
        <div>
          <h1>{p.name}</h1>
          <p aria-live="polite">{busy ? ' ' : prompt(game, seat?.bot ?? false)}</p>
        </div>
        {!busy && !game.auction && game.config.turnSeconds && (
          <TimerRing total={game.config.turnSeconds} size={64} />
        )}
      </div>
      {/* En 2D los dados ya ruedan en el centro del tablero. */}
      {dice && view === '3d' && (
        <DicePair
          dice={dice}
          rollKey={rolling?.event.n ?? 0}
          rollMs={rolling ? rolling.duration : undefined}
        />
      )}
      {!online && !busy && !spectator && game.phase.actor && !room.paused && !game.result && (
        <div className="absent">
          <span>{p.name} no está conectado.</span>
          <Button size="sm" icon="skip" onClick={() => void attempt(() => request('host:skip', {}))}>
            Jugar por {p.name}
          </Button>
        </div>
      )}
    </section>
  );
}

// ─── Lo que se está decidiendo ─────────────────────────────────────────────

function Context({ game, busy }: { game: PublicState; busy: boolean }) {
  if (game.auction) return <AuctionPanel game={game} />;
  if (busy) return null;
  if (game.phase.name === 'buy' && game.turn.pendingBuy !== null)
    return <DeedCard key={game.turn.pendingBuy} tile={game.turn.pendingBuy} game={game} compact />;
  if (game.phase.name === 'debt') {
    const debts = game.debts.filter((d) => d.debtor === game.phase.actor);
    const total = debts.reduce((n, d) => n + d.amount, 0);
    const first = debts[0];
    if (!first) return null;
    return (
      <section className="ticket debt">
        <h2>
          <Icon name="alert" /> Debe {euros(total)}
        </h2>
        <p>
          A {purseName(game, first.creditor)} por {REASONS[first.reason].toLowerCase()}. Puede vender
          edificios, hipotecar o negociar.
        </p>
      </section>
    );
  }
  const trade = game.trades.at(-1);
  if (trade) return <TradeCard trade={trade} game={game} />;
  return null;
}

function AuctionPanel({ game }: { game: PublicState }) {
  const a = game.auction!;
  const tile = tileAt(a.tile);
  const leader = a.highBidder ? playerOf(game, a.highBidder) : null;
  return (
    <section className="ticket auction" style={groupVars(a.tile)}>
      <header>
        <Icon name="gavel" size="1.8rem" />
        <div>
          <small>Subasta</small>
          <h2>{tileName(game, a.tile)}</h2>
        </div>
        <TimerRing total={game.config.auctionSeconds} size={64} />
      </header>
      <div className="high-bid" style={leader ? tint(leader) : undefined}>
        {leader ? (
          <>
            <Avatar player={leader} size="3.4rem" />
            <span>
              <small>{leader.name} va ganando</small>
              <strong>{euros(a.highBid)}</strong>
            </span>
          </>
        ) : (
          <span>
            <small>Nadie ha pujado aún</small>
            <strong>Desde {euros(10)}</strong>
          </span>
        )}
      </div>
      <ul className="bidders">
        {game.players
          .filter((p) => !p.bankrupt)
          .map((p) => (
            <li key={p.id} className={a.passed.includes(p.id) ? 'passed' : ''} title={p.name}>
              <Avatar player={p} size="2.3rem" />
              <small>
                {a.passed.includes(p.id)
                  ? 'Se planta'
                  : ((bid) => (bid ? euros(bid.amount) : '…'))(
                      [...a.bids].reverse().find((b) => b.player === p.id),
                    )}
              </small>
            </li>
          ))}
      </ul>
      {'price' in tile && <p className="muted">Precio de catálogo: {euros(tile.price)}</p>}
    </section>
  );
}

function Side({ game, side, player }: { game: PublicState; side: TradeSide; player: Player }) {
  const empty = side.cash === 0 && side.tiles.length === 0 && side.jailCards === 0;
  return (
    <div className="trade-side" style={tint(player)}>
      <Avatar player={player} size="2.6rem" />
      <b>{player.name} da</b>
      {side.cash > 0 && <strong>{euros(side.cash)}</strong>}
      {side.tiles.map((t) => (
        <span key={t} className="chip" style={groupVars(t)}>
          {tileName(game, t)}
        </span>
      ))}
      {side.jailCards > 0 && (
        <span className="chip dark">
          {side.jailCards === 1 ? 'Carta del Calabozo' : `${side.jailCards} cartas del Calabozo`}
        </span>
      )}
      {empty && <span className="muted">Nada</span>}
    </div>
  );
}

function TradeCard({ trade, game }: { trade: Trade; game: PublicState }) {
  const [from, to] = [playerOf(game, trade.from), playerOf(game, trade.to)];
  return (
    <section className="ticket trade">
      <h2>
        <Icon name="swap" /> Trato sobre la mesa
      </h2>
      <div>
        <Side game={game} side={trade.give} player={from} />
        <Side game={game} side={trade.want} player={to} />
      </div>
      <p className="muted">Decide {to.name}.</p>
    </section>
  );
}

function Log({ game }: { game: PublicState }) {
  const current = useStage((s) => s.current);
  const lines = game.log
    // Sin destripar lo que todavía no se ha visto.
    .filter((e) => !current || e.n <= current.event.n)
    .map((e) => ({ n: e.n, text: describe(e, game) }))
    .filter((l): l is { n: number; text: string } => l.text !== null)
    .slice(-6)
    .reverse();
  return (
    <ol className="log" aria-label="Últimas jugadas">
      {lines.map((l) => (
        <li key={l.n}>{l.text}</li>
      ))}
    </ol>
  );
}

// ─── Momentos: rótulos en el centro ────────────────────────────────────────

interface Headline {
  icon: IconName;
  title: string;
  text?: string;
  tone?: string;
  player?: Player;
}

function headline(e: GameEvent, game: PublicState): Headline | null {
  switch (e.type) {
    case 'gameStarted':
      return {
        icon: 'flag',
        title: '¡A jugar!',
        text: `Orden de salida: ${e.order.map((id) => purseName(game, id)).join(', ')}`,
      };
    case 'dealt':
      return {
        icon: 'house',
        title: `Reparto para ${purseName(game, e.player)}`,
        text: e.tiles.map((t) => tileName(game, t)).join(' · '),
        player: playerOf(game, e.player),
      };
    case 'turnStarted':
      return {
        icon: 'dice',
        title: `Turno de ${purseName(game, e.player)}`,
        player: playerOf(game, e.player),
      };
    case 'bought':
      return {
        icon: tileIcon(e.tile),
        title: tileName(game, e.tile),
        text: `${purseName(game, e.player)} compra por ${euros(e.price)}`,
        player: playerOf(game, e.player),
      };
    case 'built':
      return {
        icon: e.level === 5 ? 'hotel' : 'house',
        title: e.level === 5 ? '¡Hotel!' : e.level === 1 ? 'Primera casa' : `${e.level} casas`,
        text: `${tileName(game, e.tile)}, de ${purseName(game, e.player)}`,
        player: playerOf(game, e.player),
      };
    case 'auctionStarted':
      return { icon: 'gavel', title: '¡A subasta!', text: tileName(game, e.tile) };
    case 'auctionEnded':
      return e.winner
        ? {
            icon: 'gavel',
            title: '¡Adjudicada!',
            text: `${tileName(game, e.tile)} para ${purseName(game, e.winner)} por ${euros(e.amount)}`,
            player: playerOf(game, e.winner),
          }
        : { icon: 'gavel', title: 'Desierta', text: `Nadie quiere ${tileName(game, e.tile)}` };
    case 'jailed':
      return {
        icon: 'lock',
        title: '¡Al Calabozo!',
        text: e.reason === 'dobles' ? 'Tres dobles seguidos' : purseName(game, e.player),
        tone: 'red',
        player: playerOf(game, e.player),
      };
    case 'freed':
      return {
        icon: 'lock',
        title: `${purseName(game, e.player)} queda libre`,
        player: playerOf(game, e.player),
      };
    case 'tradeClosed':
      return e.how === 'aceptado'
        ? {
            icon: 'swap',
            title: '¡Trato hecho!',
            text: `${purseName(game, e.from)} y ${purseName(game, e.to)}`,
          }
        : null;
    case 'potCollected':
      return {
        icon: 'coin',
        title: `¡Bote de ${euros(e.amount)}!`,
        text: `Para ${purseName(game, e.player)}`,
        tone: 'gold',
        player: playerOf(game, e.player),
      };
    case 'debt':
      return {
        icon: 'alert',
        title: `${purseName(game, e.player)} no llega`,
        text: `Debe ${euros(e.amount)} a ${purseName(game, e.creditor)}`,
        tone: 'red',
      };
    case 'bankrupt':
      return {
        icon: 'alert',
        title: e.resigned
          ? `${purseName(game, e.player)} abandona`
          : `Bancarrota de ${purseName(game, e.player)}`,
        text: 'Fuera de la partida',
        tone: 'red',
        player: playerOf(game, e.player),
      };
    case 'timeUp':
      return { icon: 'clock', title: '¡Tiempo!', text: 'Se juega el último turno', tone: 'gold' };
    default:
      return null;
  }
}

/** En 2D el propio tablero rotula casi todo; aquí solo queda lo que él no enseña. */
const IN_2D: ReadonlySet<string> = new Set(['gameStarted', 'turnStarted', 'debt']);

function Moment({ game }: { game: PublicState }) {
  const current = useStage((s) => s.current);
  const view = useSettings((s) => s.view);
  if (!current) return null;
  const { event: e, duration: ms } = current;
  const style = { '--ms': `${ms}ms` } as CSSProperties;
  if (view === '2d' && !IN_2D.has(e.type)) return null;
  if (e.type === 'cardDrawn') {
    const card = cardText(game.config.map, e.deck, e.card);
    return (
      <div key={e.n} className={`big-card ${e.deck}`} style={style}>
        <div>
          <span className="back" aria-hidden>
            <svg viewBox="-31 -42 62 84" aria-hidden>
              <CardBack deck={e.deck} />
            </svg>
          </span>
          <article>
            <small>{MAPS[game.config.map].decks[e.deck].name}</small>
            <h2>{card.title}</h2>
            <p>{card.text}</p>
          </article>
        </div>
      </div>
    );
  }
  const h = headline(e, game);
  if (!h) return null;
  return (
    <div
      key={e.n}
      className={`moment ${h.tone ?? ''} ${e.type === 'turnStarted' ? 'brief' : ''}`}
      style={{ ...style, ...(h.player ? tint(h.player) : {}) }}
    >
      {h.player ? <Avatar player={h.player} size="4.2rem" /> : <Icon name={h.icon} size="3rem" />}
      <span>
        <b>{h.title}</b>
        {h.text && <small>{h.text}</small>}
      </span>
    </div>
  );
}

// ─── Paneles ───────────────────────────────────────────────────────────────

function TileInfo({ tile, game }: { tile: number; game: PublicState }) {
  const t = tileAt(tile);
  const here = game.players.filter((p) => p.position === tile && !p.bankrupt);
  return (
    <div className="tile-info">
      {'price' in t ? <DeedCard tile={tile} game={game} /> : <p>{placeAt(game.config.map, tile).blurb}</p>}
      {here.length > 0 && (
        <p className="row">
          {here.map((p) => (
            <Avatar key={p.id} player={p} size="2.4rem" />
          ))}
          Aquí {here.length === 1 ? 'está' : 'están'} {here.map((p) => p.name).join(', ')}.
        </p>
      )}
    </div>
  );
}

function Accounts({ game }: { game: PublicState }) {
  const order = [...game.players].sort((a, b) => netWorth(game, b.id) - netWorth(game, a.id));
  return (
    <div className="accounts">
      <table>
        <thead>
          <tr>
            <th>Jugador</th>
            <th>Dinero</th>
            <th>Propiedades</th>
            <th>Patrimonio</th>
          </tr>
        </thead>
        <tbody>
          {order.map((p) => (
            <tr key={p.id} className={p.bankrupt ? 'out' : ''}>
              <td>
                <Avatar player={p} size="2.2rem" /> {p.name}
              </td>
              <td>{euros(p.cash)}</td>
              <td>
                <span className="chips">
                  {tilesOf(game, p.id).map((t) => (
                    <span
                      key={t}
                      className={`chip ${game.deeds[t]!.mortgaged ? 'mortgaged' : ''}`}
                      style={groupVars(t)}
                    >
                      {tileName(game, t)}
                      <Buildings level={game.deeds[t]!.level} />
                    </span>
                  ))}
                </span>
              </td>
              <td>
                <b>{euros(p.bankrupt ? 0 : netWorth(game, p.id))}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Últimos movimientos</h3>
      <ol className="ledger">
        {game.ledger
          .filter((l) => l.reason !== 'inicio')
          .slice(-30)
          .reverse()
          .map((l) => (
            <li key={l.n}>
              <span>
                {purseName(game, l.from)} → {purseName(game, l.to)}
              </span>
              <small>
                {REASONS[l.reason]}
                {l.tile !== null && ` · ${tileName(game, l.tile)}`}
              </small>
              <b>{euros(l.amount)}</b>
            </li>
          ))}
      </ol>
      <p className="muted">
        El patrimonio suma el dinero, las propiedades a su precio (la mitad si están hipotecadas) y los
        edificios a su coste.
      </p>
    </div>
  );
}

function Phones({ room }: { room: RoomView }) {
  const pins = useNet((s) => s.pins);
  return (
    <div className="phones">
      <JoinCard code={room.code} />
      <div>
        <p>
          Si alguien cambia de móvil o borra el navegador, que escanee el código, toque su nombre y escriba su
          PIN.
        </p>
        <ul>
          {room.seats
            .filter((s) => !s.bot)
            .map((s) => (
              <li key={s.id}>
                <Avatar player={s} size="2.8rem" />
                <b>{s.name}</b>
                <small>{s.connected ? 'Conectado' : 'Sin conexión'}</small>
                <code>{pins[s.id] ?? '····'}</code>
              </li>
            ))}
        </ul>
      </div>
    </div>
  );
}

function Paused({ room }: { room: RoomView }) {
  const spectator = useNav((s) => s.spectator);
  const [phones, setPhones] = useState(false);
  const people = room.seats.filter((s) => !s.bot);
  const online = people.filter((s) => s.connected).length;
  return (
    <div className="pause-veil">
      <section>
        <Icon name="pause" size="4rem" />
        <h1>Partida en pausa</h1>
        <p>
          Todo está guardado.
          {people.length > 0 && ` ${online} de ${people.length} móviles conectados.`}
        </p>
        <span className="faces">
          {room.seats.map((s) => (
            <span key={s.id} className={s.connected ? '' : 'away'}>
              <Avatar player={s} size="3.6rem" />
              <small>{s.name}</small>
            </span>
          ))}
        </span>
        {!spectator && (
          <div className="row">
            <Button tone="gold" size="xl" icon="play" onClick={() => void pause(false)}>
              Continuar
            </Button>
            <Button size="lg" icon="phone" onClick={() => setPhones(true)}>
              Conectar móviles
            </Button>
            <Button size="lg" icon="home" onClick={() => void closeRoom()}>
              Guardar y salir
            </Button>
          </div>
        )}
      </section>
      {phones && (
        <Modal title="Conectar móviles" wide onClose={() => setPhones(false)}>
          <Phones room={room} />
        </Modal>
      )}
    </div>
  );
}
