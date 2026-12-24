import { type GameOverReason, type PublicState, playerOf } from '@fp/game-engine';
import { colorHex, duration, euros } from '@fp/shared';
import { Avatar, Button, Icon, type IconName } from '@fp/ui';
import type { CSSProperties } from 'react';
import { closeRoom, go, useNav } from './nav.ts';

const WHY: Record<GameOverReason, string> = {
  ultimo: 'No queda nadie más en pie.',
  'primera-bancarrota': 'La primera bancarrota cierra la partida.',
  tiempo: 'Se acabó el tiempo y nadie tiene más patrimonio.',
};

export function Victory({
  game,
  elapsedMs,
  onBoard,
}: {
  game: PublicState;
  elapsedMs: number;
  onBoard: () => void;
}) {
  const spectator = useNav((s) => s.spectator);
  const { winner, reason, ranking } = game.result!;
  const champion = playerOf(game, winner);
  const best = <K extends keyof typeof champion.stats>(key: K) =>
    [...game.players].sort((a, b) => b.stats[key] - a.stats[key])[0]!;
  const awards: { icon: IconName; title: string; who: string; value: string; amount: number }[] = (
    [
      ['coin', 'Rentista del año', 'rentReceived', euros],
      ['alert', 'Mejor inquilino', 'rentPaid', euros],
      ['gavel', 'Mazo de oro', 'auctionsWon', (n: number) => `${n} subastas`],
      ['swap', 'Alma del regateo', 'trades', (n: number) => `${n} tratos`],
      ['lock', 'Cliente del Calabozo', 'jailVisits', (n: number) => `${n} visitas`],
      ['dice', 'Mano de santo', 'doubles', (n: number) => `${n} dobles`],
    ] as const
  )
    .map(([icon, title, key, format]) => {
      const p = best(key);
      return { icon, title, who: p.name, value: format(p.stats[key]), amount: p.stats[key] };
    })
    .filter((a) => a.amount > 0)
    .slice(0, 4);

  return (
    <section className="victory" style={{ '--pc': colorHex(champion.color) } as CSSProperties}>
      <header>
        <Avatar player={champion} size="7rem" />
        <div>
          <h1>¡Gana {champion.name}!</h1>
          <p>
            {WHY[reason]}
            <br />
            {duration(elapsedMs)} de juego · {game.turn.round} rondas
          </p>
        </div>
      </header>
      <div className="victory-body">
        <ol className="final">
          {ranking.map((r) => {
            const p = playerOf(game, r.player);
            return (
              <li key={p.id} style={{ '--pc': colorHex(p.color) } as CSSProperties}>
                <b>{r.place}</b>
                <Avatar player={p} size="2.8rem" />
                <span>{p.name}</span>
                <strong>{r.worth > 0 ? euros(r.worth) : 'Bancarrota'}</strong>
              </li>
            );
          })}
        </ol>
        <Wealth game={game} />
        <ul className="awards">
          {awards.map((a) => (
            <li key={a.title}>
              <Icon name={a.icon} size="1.7rem" />
              <span>
                <small>{a.title}</small>
                <b>{a.who}</b>
              </span>
              <em>{a.value}</em>
            </li>
          ))}
        </ul>
      </div>
      <footer className="row">
        <Button icon="cube" onClick={onBoard}>
          Ver el tablero
        </Button>
        {!spectator && (
          <>
            <Button icon="home" onClick={() => void closeRoom()}>
              Menú principal
            </Button>
            <Button
              tone="gold"
              size="lg"
              icon="play"
              onClick={() => void closeRoom().then(() => go('nueva'))}
            >
              Otra partida
            </Button>
          </>
        )}
      </footer>
    </section>
  );
}

/** Evolución del patrimonio ronda a ronda. */
function Wealth({ game }: { game: PublicState }) {
  const rounds = game.history;
  if (rounds.length < 2) return null;
  const [W, H, L, B] = [640, 300, 58, 26];
  const top = Math.max(...rounds.flatMap((r) => Object.values(r.worth)), 1);
  const nice = [500, 1000, 2000, 2500, 5000, 10_000, 20_000].find((s) => top / s <= 5) ?? 50_000;
  const x = (i: number) => L + (i / (rounds.length - 1)) * (W - L - 12);
  const y = (v: number) => 10 + (1 - v / top) * (H - B - 10);
  const ticks = Array.from({ length: Math.floor(top / nice) + 1 }, (_, i) => i * nice);
  return (
    <figure className="wealth">
      <figcaption>Patrimonio por ronda</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Evolución del patrimonio de cada jugador">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - 12} y1={y(t)} y2={y(t)} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end">
              {euros(t)}
            </text>
          </g>
        ))}
        <text x={L} y={H - 6}>
          Ronda {rounds[0]!.round}
        </text>
        <text x={W - 12} y={H - 6} textAnchor="end">
          Ronda {rounds.at(-1)!.round}
        </text>
        {game.players.map((p) => (
          <polyline
            key={p.id}
            stroke={colorHex(p.color)}
            points={rounds
              .map((r, i) => `${x(i).toFixed(1)},${y(Math.max(0, r.worth[p.id] ?? 0)).toFixed(1)}`)
              .join(' ')}
          />
        ))}
      </svg>
    </figure>
  );
}
