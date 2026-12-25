import type { LedgerEntry } from '@fp/game-engine';
import { euros } from '@fp/shared';
import { purseName, REASONS, tileName } from '@fp/ui';
import { useState } from 'react';
import { useMyGame } from './useGame.ts';

export function LedgerTab() {
  const { game, me } = useMyGame();
  const [all, setAll] = useState(false);
  const entries = game.ledger.filter((l) => all || l.from === me.id || l.to === me.id).reverse();
  const turns = new Map<number, LedgerEntry[]>();
  for (const l of entries) turns.set(l.turn, [...(turns.get(l.turn) ?? []), l]);
  return (
    <div className="page">
      <h1>Movimientos</h1>
      <div className="segmented">
        <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>
          Míos
        </button>
        <button type="button" aria-pressed={all} onClick={() => setAll(true)}>
          De todos
        </button>
      </div>
      {entries.length === 0 && <p className="empty">Aún no hay movimientos recientes.</p>}
      {[...turns].map(([turn, list]) => (
        <section key={turn} className="ledger">
          <h2>{turn === 0 ? 'Al empezar' : turn === game.turn.number ? 'Este turno' : `Turno ${turn}`}</h2>
          <ul>
            {list.map((l) => {
              const sign = l.to === me.id ? 1 : l.from === me.id ? -1 : 0;
              const other = sign > 0 ? l.from : l.to;
              return (
                <li key={l.n}>
                  <span>
                    <b>
                      {REASONS[l.reason]}
                      {l.tile !== null && l.reason !== 'salida' && l.reason !== 'bote'
                        ? ` · ${tileName(game, l.tile)}`
                        : ''}
                    </b>
                    <small>
                      {sign === 0
                        ? `De ${purseName(game, l.from)} a ${purseName(game, l.to)}`
                        : `${sign > 0 ? 'De' : 'A'} ${purseName(game, other)}`}
                    </small>
                  </span>
                  <strong className={sign > 0 ? 'in' : sign < 0 ? 'out' : ''}>
                    {sign > 0 ? '+' : sign < 0 ? '−' : ''}
                    {euros(l.amount)}
                  </strong>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
