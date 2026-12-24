import { type GameOverReason, playerOf } from '@fp/game-engine';
import { colorHex, euros, PLAYER_COLORS } from '@fp/shared';
import { Avatar, Button } from '@fp/ui';
import type { CSSProperties } from 'react';
import { exit } from './session.ts';
import { useMyGame } from './useGame.ts';

const WHY: Record<GameOverReason, string> = {
  ultimo: 'No queda nadie más en pie.',
  'primera-bancarrota': 'La primera bancarrota cierra la partida.',
  tiempo: 'Se acabó el tiempo: decide el patrimonio.',
};

export function Over() {
  const { game, me } = useMyGame();
  const result = game.result!;
  const won = result.winner === me.id;
  const { stats } = me;
  const facts: [string, string][] = [
    ['Alquileres cobrados', euros(stats.rentReceived)],
    ['Alquileres pagados', euros(stats.rentPaid)],
    ['Tu mejor alquiler', euros(stats.biggestRent)],
    ['Vueltas al tablero', String(stats.laps)],
    ['Dobles', String(stats.doubles)],
    ['Subastas ganadas', String(stats.auctionsWon)],
    ['Tratos cerrados', String(stats.trades)],
    ['Visitas al Calabozo', String(stats.jailVisits)],
  ];
  return (
    <main className={`over ${won ? 'won' : ''}`} style={{ '--pc': colorHex(me.color) } as CSSProperties}>
      {won && (
        <div className="confetti" aria-hidden>
          {Array.from({ length: 36 }, (_, i) => (
            <i
              key={i}
              style={
                {
                  '--c': PLAYER_COLORS[i % PLAYER_COLORS.length]!.hex,
                  left: `${(i * 37) % 100}%`,
                  animationDelay: `${(i * 0.17) % 2.6}s`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
      <header>
        <Avatar player={me} size={132} />
        <h1>{won ? '¡Has ganado!' : `Has quedado en el puesto ${me.place}`}</h1>
        <p>
          {won ? WHY[result.reason] : `Gana ${playerOf(game, result.winner).name}. ${WHY[result.reason]}`}
        </p>
      </header>
      <ol className="podium">
        {result.ranking.map((r) => {
          const p = playerOf(game, r.player);
          return (
            <li key={p.id} className={p.id === me.id ? 'mine' : ''}>
              <b>{r.place}</b>
              <Avatar player={p} size={42} />
              <span>{p.name}</span>
              <strong>{euros(r.worth)}</strong>
            </li>
          );
        })}
      </ol>
      <section className="panel">
        <h2>Tu partida en cifras</h2>
        <dl className="figures">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Button size="lg" icon="home" onClick={() => exit()}>
        Salir
      </Button>
    </main>
  );
}
