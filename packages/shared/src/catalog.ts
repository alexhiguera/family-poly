export const TOKENS = [
  { id: 'zorro', name: 'Zorro' },
  { id: 'pinguino', name: 'Pingüino' },
  { id: 'buho', name: 'Búho' },
  { id: 'ballena', name: 'Ballena' },
  { id: 'tortuga', name: 'Tortuga' },
  { id: 'erizo', name: 'Erizo' },
  { id: 'elefante', name: 'Elefante' },
  { id: 'pulpo', name: 'Pulpo' },
  { id: 'astronauta', name: 'Astronauta' },
  { id: 'tranvia', name: 'Tranvía' },
  { id: 'explorador', name: 'Gorro de explorador' },
  { id: 'casco', name: 'Casco medieval' },
  { id: 'cohete', name: 'Cohete' },
  { id: 'barco', name: 'Barco' },
  { id: 'faro', name: 'Faro' },
  { id: 'avion', name: 'Avión de papel' },
] as const;
export type TokenId = (typeof TOKENS)[number]['id'];
export const TOKEN_IDS = TOKENS.map((t) => t.id) as [TokenId, ...TokenId[]];

/** Colores de jugador: distinguibles entre sí y también por su inicial y su ficha. */
export const PLAYER_COLORS = [
  { id: 'coral', name: 'Coral', hex: '#f2545b' },
  { id: 'cielo', name: 'Cielo', hex: '#2d9cdb' },
  { id: 'lima', name: 'Lima', hex: '#6fbf3f' },
  { id: 'sol', name: 'Sol', hex: '#f5b81c' },
  { id: 'uva', name: 'Uva', hex: '#9b5de5' },
  { id: 'menta', name: 'Menta', hex: '#17b8a6' },
  { id: 'chicle', name: 'Chicle', hex: '#f472b6' },
  { id: 'naranja', name: 'Naranja', hex: '#f57c22' },
] as const;
export type ColorId = (typeof PLAYER_COLORS)[number]['id'];
export const COLOR_IDS = PLAYER_COLORS.map((c) => c.id) as [ColorId, ...ColorId[]];

export const tokenName = (id: string): string => TOKENS.find((t) => t.id === id)?.name ?? id;
export const colorHex = (id: string): string => PLAYER_COLORS.find((c) => c.id === id)?.hex ?? '#888888';
export const BOT_NAMES = [
  'Bot Patxi',
  'Bot Miren',
  'Bot Josu',
  'Bot Nerea',
  'Bot Iker',
  'Bot Amaia',
] as const;
export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;
