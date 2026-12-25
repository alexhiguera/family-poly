import { cardText, type Dice, MAPS, type MapId } from '@fp/game-engine';
import { CardBack, Clover, Crew, DicePair, type PlayingEvent, useStage } from '@fp/ui';
import { type CSSProperties, useRef } from 'react';
import { DECK_SPOTS } from './geometry.ts';

/** Dados en la plaza. Ruedan una sola vez por tirada y se quedan a la vista hasta el turno siguiente. */
export function DicePlaza() {
  const current = useStage((s) => s.current);
  const dice = useStage((s) => s.game?.turn.lastDice ?? null);
  const roll = useRef<{ n: number; ms: number; dice: Dice; double: boolean } | null>(null);
  const event = current?.event;
  if (event?.type === 'diceRolled')
    roll.current = { n: event.n, ms: current!.duration, dice: event.dice, double: event.double };
  if (!dice) {
    roll.current = null;
    return null;
  }
  const rolling = event?.type === 'diceRolled';
  const { n, ms, double } = roll.current ?? { n: 0, ms: 0, double: dice[0] === dice[1] };
  return (
    <div className="b2-dice" key={n} data-live={n > 0} style={{ '--ms': `${ms}ms` } as CSSProperties}>
      <div className="b2-dice-throw">
        <DicePair dice={dice} rollMs={rolling ? ms : undefined} rollKey={n} />
      </div>
      <strong className={`b2-sum ${double ? 'double' : ''}`}>
        {double ? '¡Dobles! ' : ''}
        {dice[0] + dice[1]}
      </strong>
    </div>
  );
}

/** Carta que sale de su mazo, gira y se lee en el centro. */
export function CardShow({ map, current }: { map: MapId; current: PlayingEvent | null }) {
  const event = current?.event;
  if (event?.type !== 'cardDrawn') return null;
  const card = cardText(map, event.deck, event.card);
  const spot = DECK_SPOTS[event.deck];
  const style = {
    '--ms': `${current!.duration}ms`,
    '--fx': spot.x - 610,
    '--fy': spot.y - 610,
    '--deck': event.deck === 'suerte' ? '#e0741a' : '#1f6fa8',
  } as CSSProperties;
  return (
    <div className="b2-card" key={event.n} style={style} role="status">
      <div className="b2-card-flip">
        <div className="b2-card-face">
          <header>
            <svg viewBox="-34 -34 68 68" aria-hidden>
              {event.deck === 'suerte' ? <Clover /> : <Crew />}
            </svg>
            {MAPS[map].decks[event.deck].name}
          </header>
          <h3>{card.title}</h3>
          <p>{card.text}</p>
        </div>
        <div className="b2-card-back">
          <svg viewBox="-32 -43 64 86" aria-hidden>
            <CardBack deck={event.deck} />
          </svg>
        </div>
      </div>
    </div>
  );
}
