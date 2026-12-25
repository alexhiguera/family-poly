import {
  cardText,
  type GameEvent,
  MAPS,
  type MoneyReason,
  type PublicState,
  type Purse,
  placeAt,
} from '@fp/game-engine';
import { euros } from '@fp/shared';

export const purseName = (game: Pick<PublicState, 'players'>, id: Purse): string =>
  id === 'banco'
    ? 'la Banca'
    : id === 'bote'
      ? 'el bote'
      : (game.players.find((p) => p.id === id)?.name ?? '¿?');

/** Nombre de una casilla en la ciudad de esta partida. */
export const tileName = (game: Pick<PublicState, 'config'>, tile: number): string =>
  placeAt(game.config.map, tile).name;

export const REASONS: Record<MoneyReason, string> = {
  inicio: 'Dinero inicial',
  salida: 'Paga de la Salida',
  compra: 'Compra',
  subasta: 'Subasta',
  alquiler: 'Alquiler',
  impuesto: 'Impuesto',
  multa: 'Multa del Calabozo',
  carta: 'Carta',
  construccion: 'Construcción',
  venta: 'Venta de edificios',
  hipoteca: 'Hipoteca',
  deshipoteca: 'Levantar hipoteca',
  interes: 'Interés de hipoteca',
  trato: 'Trato',
  bote: 'Bote del Aparcamiento',
  bancarrota: 'Liquidación',
};

const levelName = (level: number) =>
  level === 5 ? 'un hotel' : level === 1 ? 'la primera casa' : `la casa ${level}`;

/** Frase para el historial; null si el evento no merece una línea propia. */
export function describe(e: GameEvent, game: Pick<PublicState, 'players' | 'config'>): string | null {
  const who = (id: string) => purseName(game, id);
  switch (e.type) {
    case 'gameStarted':
      return `¡Empieza la partida! Sale ${who(e.order[0]!)}.`;
    case 'dealt':
      return `${who(e.player)} recibe ${e.tiles.map((t) => tileName(game, t)).join(', ')}.`;
    case 'diceRolled':
      return `${who(e.player)} saca ${e.dice[0]} y ${e.dice[1]}${e.double ? ': ¡dobles!' : '.'}`;
    case 'landed':
      return `${who(e.player)} llega a ${tileName(game, e.tile)}.`;
    case 'money':
      if (e.reason === 'alquiler')
        return `${who(e.from)} paga ${euros(e.amount)} de alquiler a ${who(e.to)}.`;
      if (e.reason === 'salida') return `${who(e.to)} cobra su paga de ${euros(e.amount)}.`;
      if (e.reason === 'impuesto' || e.reason === 'multa' || e.reason === 'interes')
        return `${who(e.from)} paga ${euros(e.amount)} (${REASONS[e.reason].toLowerCase()}).`;
      if (e.reason === 'carta')
        return e.to === 'banco' || e.to === 'bote'
          ? `${who(e.from)} paga ${euros(e.amount)}.`
          : `${who(e.to)} recibe ${euros(e.amount)} de ${who(e.from)}.`;
      return null;
    case 'bought':
      return `${who(e.player)} compra ${tileName(game, e.tile)} por ${euros(e.price)}.`;
    case 'declined':
      return `${who(e.player)} no compra ${tileName(game, e.tile)}.`;
    case 'cardDrawn':
      return `${MAPS[game.config.map].decks[e.deck].name}: ${cardText(game.config.map, e.deck, e.card).title}.`;
    case 'jailed':
      return e.reason === 'dobles'
        ? `Tres dobles seguidos: ${who(e.player)} va al Calabozo.`
        : `${who(e.player)} va al Calabozo.`;
    case 'freed':
      return `${who(e.player)} sale del Calabozo.`;
    case 'jailStay':
      return `${who(e.player)} sigue en el Calabozo.`;
    case 'built':
      return `${who(e.player)} construye ${levelName(e.level)} en ${tileName(game, e.tile)}.`;
    case 'buildingSold':
      return `${who(e.player)} vende edificios en ${tileName(game, e.tile)}.`;
    case 'mortgaged':
      return `${who(e.player)} hipoteca ${tileName(game, e.tile)}.`;
    case 'unmortgaged':
      return `${who(e.player)} levanta la hipoteca de ${tileName(game, e.tile)}.`;
    case 'auctionStarted':
      return `Sale a subasta ${tileName(game, e.tile)}.`;
    case 'auctionEnded':
      return e.winner
        ? `${who(e.winner)} gana la subasta de ${tileName(game, e.tile)} por ${euros(e.amount)}.`
        : `Nadie puja por ${tileName(game, e.tile)}.`;
    case 'tradeProposed':
      return `${who(e.trade.from)} propone un trato a ${who(e.trade.to)}.`;
    case 'tradeClosed':
      return e.how === 'aceptado' ? `${who(e.from)} y ${who(e.to)} cierran un trato.` : null;
    case 'debt':
      return `${who(e.player)} debe ${euros(e.amount)} a ${who(e.creditor)}.`;
    case 'potCollected':
      return `¡${who(e.player)} se lleva el bote de ${euros(e.amount)}!`;
    case 'bankrupt':
      return e.resigned ? `${who(e.player)} abandona la partida.` : `${who(e.player)} está en bancarrota.`;
    case 'timeUp':
      return 'Se acabó el tiempo. Se juega el último turno.';
    case 'gameOver':
      return `¡${who(e.winner)} gana la partida!`;
    case 'turnStarted':
    case 'moved':
    case 'bid':
    case 'auctionPassed':
      return null;
  }
}
