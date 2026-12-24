import type { GameEvent, PublicState, Purse } from '@fp/game-engine';

/**
 * Aplica a la partida mostrada el efecto visible de un evento, para que saldos, dueños y posiciones cambien
 * a la vez que su animación. El estado del servidor sustituye al resultado al terminar la cola.
 */
export function applyVisual(game: PublicState, e: GameEvent): PublicState {
  const player = (id: string, change: Partial<PublicState['players'][number]>): PublicState => ({
    ...game,
    players: game.players.map((p) => (p.id === id ? { ...p, ...change } : p)),
  });
  const deed = (tile: number, change: Partial<PublicState['deeds'][number]>): PublicState => ({
    ...game,
    deeds: { ...game.deeds, [tile]: { ...game.deeds[tile]!, ...change } },
  });
  switch (e.type) {
    case 'turnStarted':
      return { ...game, turn: { ...game.turn, playerId: e.player, number: e.turn, lastDice: null } };
    case 'diceRolled':
      return { ...game, turn: { ...game.turn, lastDice: e.dice } };
    case 'moved':
      return player(e.player, { position: e.to });
    case 'jailed':
      return player(e.player, { position: 10, inJail: true });
    case 'freed':
      return player(e.player, { inJail: false });
    case 'money': {
      const delta = (id: Purse) => (e.from === id ? -e.amount : 0) + (e.to === id ? e.amount : 0);
      return {
        ...game,
        pot: game.pot + delta('bote'),
        players: game.players.map((p) => {
          const change = delta(p.id);
          return change === 0 ? p : { ...p, cash: p.cash + change };
        }),
      };
    }
    case 'bought':
      return deed(e.tile, { owner: e.player });
    case 'dealt':
      return {
        ...game,
        deeds: {
          ...game.deeds,
          ...Object.fromEntries(e.tiles.map((t) => [t, { ...game.deeds[t]!, owner: e.player }])),
        },
      };
    case 'auctionStarted':
      return { ...game, auction: { tile: e.tile, highBid: 0, highBidder: null, passed: [], bids: [] } };
    case 'auctionEnded':
      return { ...(e.winner ? deed(e.tile, { owner: e.winner }) : game), auction: null };
    case 'built':
    case 'buildingSold':
      return deed(e.tile, { level: e.level });
    case 'mortgaged':
      return deed(e.tile, { mortgaged: true });
    case 'unmortgaged':
      return deed(e.tile, { mortgaged: false });
    case 'tradeClosed': {
      const trade = game.trades.find((t) => t.id === e.id);
      const trades = game.trades.filter((t) => t.id !== e.id);
      if (!trade || e.how !== 'aceptado') return { ...game, trades };
      const deeds = { ...game.deeds };
      for (const n of trade.give.tiles) deeds[n] = { ...deeds[n]!, owner: trade.to };
      for (const n of trade.want.tiles) deeds[n] = { ...deeds[n]!, owner: trade.from };
      return { ...game, trades, deeds };
    }
    case 'bankrupt': {
      const heir = e.creditor === 'banco' || e.creditor === 'bote' ? null : e.creditor;
      const deeds = Object.fromEntries(
        Object.entries(game.deeds).map(([n, d]) => [
          n,
          d.owner === e.player ? { ...d, owner: heir, level: 0, mortgaged: heir !== null && d.mortgaged } : d,
        ]),
      );
      return { ...player(e.player, { bankrupt: true }), deeds };
    }
    default:
      return game;
  }
}
