/** Banco de pruebas del tablero 3D: reproduce una partida real del motor. ?semilla=1&jugadores=4&saltar=200&velocidad=1&calidad=alto&hora=dia&camara=auto&portada&mapa=londres */
import '@fp/ui/theme.css';
import {
  activePlayers,
  applyAction,
  canDeclareBankruptcy,
  createGame,
  type GameState,
  LONG_GAME,
  MAP_IDS,
  minBid,
  ownableAt,
  type PlayerAction,
  playerOf,
  publicState,
  seededRng,
  tilesOf,
  whyNotBuild,
} from '@fp/game-engine';
import { COLOR_IDS, TOKEN_IDS } from '@fp/shared';
import { stage, useStage } from '@fp/ui';
import { createRoot } from 'react-dom/client';
import { Board3D, type Board3DProps, TokenShowcase } from '../src/index.ts';

const query = new URLSearchParams(location.search);
const param = (name: string, fallback: number) => Number(query.get(name) ?? fallback);
const map = MAP_IDS.find((m) => m === query.get('mapa')) ?? 'bilbao';
const seed = param('semilla', 3);
const speed = param('velocidad', 1);
const rng = seededRng(seed);
const luck = seededRng(seed + 1000);

function decide(s: GameState): [string, PlayerAction] {
  if (s.phase.name === 'auction') {
    const a = s.auction!;
    const p = activePlayers(s).find((x) => x.id !== a.highBidder && !a.passed.includes(x.id))!;
    const bid = minBid(s) + luck.int(30);
    const limit = Math.min(p.cash, ownableAt(a.tile).price * 0.9);
    return [p.id, bid <= limit ? { type: 'bid', amount: bid } : { type: 'pass' }];
  }
  const id = s.phase.actor!;
  const cash = playerOf(s, id).cash;
  if (s.phase.name === 'roll') return [id, { type: 'roll' }];
  if (s.phase.name === 'debt')
    return [id, { type: canDeclareBankruptcy(s, id) ? 'bankrupt' : 'autoLiquidate' }];
  if (s.phase.name === 'buy')
    return [id, { type: cash >= ownableAt(s.turn.pendingBuy!).price && luck.int(5) > 0 ? 'buy' : 'decline' }];
  // Junta grupos con tratos directos para ver pronto edificios.
  const site = tilesOf(s, id).find((t) => whyNotBuild(s, id, t) === null);
  if (site !== undefined && cash > 200) return [id, { type: 'build', tile: site }];
  return [id, { type: 'endTurn' }];
}

let state = createGame({
  id: 'demo',
  seats: Array.from({ length: param('jugadores', 4) }, (_, i) => ({
    id: `p${i}`,
    name: ['Ane', 'Beñat', 'Carla', 'Diego', 'Edurne', 'Fran'][i]!,
    token: TOKEN_IDS[(i * 5 + seed) % TOKEN_IDS.length]!,
    color: COLOR_IDS[i]!,
  })),
  config: {
    ...LONG_GAME,
    map,
    initialProperties: param('reparto', 0),
    rules: { ...LONG_GAME.rules, bote: true },
  },
  rng,
}).state;

const step = () => {
  const [actor, action] = decide(state);
  const out = applyAction(state, actor, action, rng);
  state = out.state;
  return out.events;
};
for (let i = 0; i < param('saltar', 0) && !state.result; i++) step();

const demo = {
  /** Fuerza eventos o situaciones concretas desde Playwright. */
  stage,
  useStage,
  get state() {
    return state;
  },
  edit(fn: (s: GameState) => void) {
    const next = structuredClone(state);
    fn(next);
    state = next;
    stage.reset();
    stage.push(publicState(state), [], speed);
  },
  next() {
    if (state.result) return;
    // `publicState` debe leerse tras aplicar la acción.
    const events = step();
    stage.push(publicState(state), events, speed);
  },
  auto: query.get('auto') !== '0',
};
Object.assign(window, { demo });

stage.push(publicState(state), [], speed);
setInterval(() => {
  if (demo.auto && !useStage.getState().busy) demo.next();
}, 350 / speed);

const text = <T extends string>(name: string, fallback: T) => (query.get(name) ?? fallback) as T;
createRoot(document.getElementById('root')!).render(
  query.has('ficha') ? (
    <TokenShowcase token={text('ficha', 'zorro')} />
  ) : (
    <Board3D
      map={map}
      quality={text<Board3DProps['quality']>('calidad', 'alto')}
      time={text<Board3DProps['time']>('hora', 'dia')}
      festive={query.has('navidad')}
      camera={text<NonNullable<Board3DProps['camera']>>('camara', 'auto')}
      menu={query.has('portada')}
      still={query.has('calma')}
      onReady={() => Object.assign(window, { ready: true })}
      onSlow={() => console.log('lento')}
      onTile={(id) => console.log('casilla', id)}
    />
  ),
);
