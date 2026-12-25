import { BOARD, playerOf } from '@fp/game-engine';
import { colorHex, euros } from '@fp/shared';
import { Avatar, Buildings, Icon, tileColor, tileIcon, tileName } from '@fp/ui';
import { type CSSProperties, useState } from 'react';
import { TileSheet } from './Estate.tsx';
import { useMyGame } from './useGame.ts';

/** Casilla → celda de una cuadrícula 11×11, con la Salida abajo a la derecha como en la tele. */
function cell(id: number): { gridRow: number; gridColumn: number; side: string } {
  if (id <= 10) return { gridRow: 11, gridColumn: 11 - id, side: id % 10 ? 'south' : 'corner' };
  if (id <= 20) return { gridRow: 21 - id, gridColumn: 1, side: id % 10 ? 'west' : 'corner' };
  if (id <= 30) return { gridRow: 1, gridColumn: id - 19, side: id % 10 ? 'north' : 'corner' };
  return { gridRow: id - 29, gridColumn: 11, side: 'east' };
}

const ALL = BOARD.map((t) => t.id);

export function MapTab({ built, onBuilt }: { built: number | null; onBuilt: (tile: number) => void }) {
  const { game, me } = useMyGame();
  const [open, setOpen] = useState<number | null>(null);
  const alive = game.players.filter((p) => !p.bankrupt);
  return (
    <div className="page map-page">
      <h1 className="sr-only">Mapa</h1>
      <div className="map">
        {BOARD.map((t) => {
          const { side, ...place } = cell(t.id);
          const deed = game.deeds[t.id];
          const owner = deed?.owner ? playerOf(game, deed.owner) : null;
          const here = alive.filter((p) => p.position === t.id);
          return (
            <button
              type="button"
              key={t.id}
              className={`cell ${side} ${t.kind} ${here.some((p) => p.id === me.id) ? 'me' : ''} ${deed?.mortgaged ? 'mortgaged' : ''} ${built === t.id ? 'built' : ''}`}
              style={
                {
                  ...place,
                  '--gc': deed ? tileColor(t.id) : 'transparent',
                  '--pc': owner ? colorHex(owner.color) : 'transparent',
                } as CSSProperties
              }
              aria-label={`${tileName(game, t.id)}${owner ? `, de ${owner.name}` : ''}${here.length ? `. Aquí: ${here.map((p) => p.name).join(', ')}` : ''}`}
              onClick={() => setOpen(t.id)}
            >
              {t.kind !== 'street' && <Icon name={tileIcon(t.id)} size="62%" />}
              {deed && deed.level > 0 && <Buildings level={deed.level} />}
              {here.length > 0 && (
                <span className={`dots n${here.length}`}>
                  {here.map((p) => (
                    <i key={p.id} style={{ '--pc': colorHex(p.color) } as CSSProperties} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
        <div className="map-center">
          <ul>
            {alive.map((p) => (
              <li key={p.id}>
                <Avatar player={p} size={30} />
                <span>
                  <b>{p.id === me.id ? 'Tú' : p.name}</b>
                  <small>{p.inJail ? 'En el Calabozo' : tileName(game, p.position)}</small>
                </span>
              </li>
            ))}
          </ul>
          {game.config.rules.bote && <p className="pot">Bote: {euros(game.pot)}</p>}
        </div>
      </div>
      <p className="quiet">
        Toca una casilla para ver su ficha y desliza para pasar a la siguiente. El borde indica de quién es.
      </p>
      {open !== null && (
        <TileSheet
          tile={open}
          tiles={ALL}
          onTile={setOpen}
          onClose={() => setOpen(null)}
          onBuilt={(tile) => {
            setOpen(null);
            onBuilt(tile);
          }}
        />
      )}
    </div>
  );
}
