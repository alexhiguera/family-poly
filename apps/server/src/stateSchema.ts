import type { GameState } from '@fp/game-engine';
import { configSchema } from '@fp/shared';
import { z } from 'zod';

/** Validación estricta de partidas guardadas o importadas. La coherencia económica la comprueba después el motor. */
const int = z.int().min(-1_000_000_000).max(1_000_000_000);
const nat = z.int().min(0).max(1_000_000_000);
const pid = z.string().min(1).max(64);
const purse = pid;
const deck = z.enum(['suerte', 'cuadrilla']);
const tile = z.int().min(0).max(39);
const die = z.int().min(1).max(6);
const dice = z.tuple([die, die]).readonly();
const reason = z.enum([
  'inicio',
  'salida',
  'compra',
  'subasta',
  'alquiler',
  'impuesto',
  'multa',
  'carta',
  'construccion',
  'venta',
  'hipoteca',
  'deshipoteca',
  'interes',
  'trato',
  'bote',
  'bancarrota',
]);
const side = z.object({ cash: nat, tiles: z.array(tile).max(28), jailCards: z.int().min(0).max(2) });
const trade = z.object({ id: nat, from: pid, to: pid, give: side, want: side });
const cardOrder = z.array(z.int().min(0).max(15)).max(16);

export const gameStateSchema = z.object({
  schema: z.literal(1),
  id: pid,
  config: configSchema,
  version: nat,
  phaseSeq: nat,
  phaseKey: z.string().max(200),
  eventSeq: nat,
  players: z
    .array(
      z.object({
        id: pid,
        name: z.string().min(1).max(40),
        token: z.string().max(40),
        color: z.string().max(40),
        cash: nat,
        position: tile,
        inJail: z.boolean(),
        jailTurns: z.int().min(0).max(3),
        jailCards: z.array(deck).max(2),
        bankrupt: z.boolean(),
        place: z.int().min(1).max(6).nullable(),
        stats: z.object({
          laps: nat,
          rentPaid: nat,
          rentReceived: nat,
          biggestRent: nat,
          jailVisits: nat,
          doubles: nat,
          auctionsWon: nat,
          trades: nat,
        }),
      }),
    )
    .min(2)
    .max(6),
  turn: z.object({
    number: nat,
    round: nat,
    playerId: pid,
    mustRoll: z.boolean(),
    rolls: nat,
    doubles: nat,
    lastDice: dice.nullable(),
    pendingBuy: tile.nullable(),
    pendingMove: z.int().min(2).max(12).nullable(),
    over: z.boolean(),
  }),
  phase: z.object({
    name: z.enum(['roll', 'buy', 'auction', 'debt', 'manage', 'over']),
    actor: pid.nullable(),
  }),
  deeds: z.record(
    z.string().regex(/^\d{1,2}$/),
    z.object({
      owner: pid.nullable(),
      level: z.int().min(0).max(5),
      mortgaged: z.boolean(),
      interestPaidTurn: nat.nullable(),
    }),
  ),
  bank: z.object({ houses: nat, hotels: nat, net: int }),
  pot: nat,
  decks: z.object({ suerte: cardOrder, cuadrilla: cardOrder }),
  debts: z
    .array(z.object({ id: nat, debtor: pid, creditor: purse, amount: nat, reason, tile: tile.nullable() }))
    .max(60),
  auction: z
    .object({
      tile,
      highBid: nat,
      highBidder: pid.nullable(),
      passed: z.array(pid).max(6),
      bids: z.array(z.object({ player: pid, amount: nat })).max(20),
    })
    .nullable(),
  auctionQueue: z.array(tile).max(28),
  trades: z.array(trade).max(30),
  nextId: nat,
  timeUp: z.boolean(),
  result: z
    .object({
      winner: pid,
      reason: z.enum(['ultimo', 'primera-bancarrota', 'tiempo']),
      ranking: z.array(z.object({ player: pid, place: z.int().min(1).max(6), worth: nat })).max(6),
    })
    .nullable(),
  ledger: z
    .array(
      z.object({ n: nat, turn: nat, from: purse, to: purse, amount: nat, reason, tile: tile.nullable() }),
    )
    .max(500),
  history: z.array(z.object({ round: nat, worth: z.record(pid, nat) })).max(300),
  // Solo se usa para mostrar el historial reciente; no influye en las reglas.
  log: z.array(z.looseObject({ type: z.string().max(40), n: nat })).max(300),
}) as unknown as z.ZodType<GameState>;
