/** Tablero de Family Poly: 40 casillas inspiradas en Bilbao. Importes en unidades enteras (€ de juego). */

export type GroupId = 'marron' | 'celeste' | 'rosa' | 'naranja' | 'rojo' | 'amarillo' | 'verde' | 'azul';

export type DeckId = 'suerte' | 'cuadrilla';

interface TileBase {
  readonly id: number;
  readonly name: string;
  /** Frase corta para tarjetas y descripciones. */
  readonly blurb: string;
}

export interface StreetTile extends TileBase {
  readonly kind: 'street';
  readonly group: GroupId;
  readonly price: number;
  /** Alquiler con 0, 1, 2, 3, 4 casas y hotel. */
  readonly rents: readonly [number, number, number, number, number, number];
  readonly houseCost: number;
}
export interface StationTile extends TileBase {
  readonly kind: 'station';
  readonly price: number;
}
export interface UtilityTile extends TileBase {
  readonly kind: 'utility';
  readonly price: number;
}
export interface TaxTile extends TileBase {
  readonly kind: 'tax';
  readonly amount: number;
}
export interface CardTile extends TileBase {
  readonly kind: 'card';
  readonly deck: DeckId;
}
export interface CornerTile extends TileBase {
  readonly kind: 'go' | 'jail' | 'parking' | 'gotojail';
}

export type OwnableTile = StreetTile | StationTile | UtilityTile;
export type Tile = OwnableTile | TaxTile | CardTile | CornerTile;

export const GO_SALARY = 200;
export const JAIL_FINE = 50;
export const JAIL_TILE = 10;
export const PARKING_TILE = 20;
export const BOARD_SIZE = 40;
export const BANK_HOUSES = 32;
export const BANK_HOTELS = 12;
export const HOTEL_LEVEL = 5;
export const STATION_RENTS = [25, 50, 100, 200] as const;
export const UTILITY_FACTORS = [4, 10] as const;

type StreetSpec = [string, string, number, StreetTile['rents']];

const street = (
  id: number,
  group: GroupId,
  houseCost: number,
  [name, blurb, price, rents]: StreetSpec,
): StreetTile => ({ id, kind: 'street', group, houseCost, name, blurb, price, rents });

export const BOARD: readonly Tile[] = [
  { id: 0, kind: 'go', name: 'Salida', blurb: 'Al pasar, cobras tu paga de 200 €.' },
  street(1, 'marron', 50, [
    'Zorrotza',
    'Barrio marinero donde el Cadagua se une a la ría.',
    60,
    [2, 10, 30, 90, 160, 250],
  ]),
  { id: 2, kind: 'card', deck: 'cuadrilla', name: 'La Cuadrilla', blurb: 'Coge una carta de La Cuadrilla.' },
  street(3, 'marron', 50, [
    'Otxarkoaga',
    'Vida de barrio y las mejores vistas al Pagasarri.',
    60,
    [4, 20, 60, 180, 320, 450],
  ]),
  { id: 4, kind: 'tax', amount: 200, name: 'Impuesto de la Villa', blurb: 'Paga 200 €.' },
  {
    id: 5,
    kind: 'station',
    price: 200,
    name: 'Estación de Abando',
    blurb: 'La gran vidriera que recibe a los viajeros.',
  },
  street(6, 'celeste', 50, [
    'Santutxu',
    'El barrio con más ambiente por metro cuadrado.',
    100,
    [6, 30, 90, 270, 400, 550],
  ]),
  { id: 7, kind: 'card', deck: 'suerte', name: 'Suerte', blurb: 'Coge una carta de Suerte.' },
  street(8, 'celeste', 50, [
    'Txurdinaga',
    'Parques amplios y tardes de bicicleta.',
    100,
    [6, 30, 90, 270, 400, 550],
  ]),
  street(9, 'celeste', 50, [
    'Begoña',
    'La basílica que vigila la villa desde lo alto.',
    120,
    [8, 40, 100, 300, 450, 600],
  ]),
  { id: 10, kind: 'jail', name: 'El Calabozo', blurb: 'Si solo pasas por aquí, estás de visita.' },
  street(11, 'rosa', 100, [
    'San Ignacio',
    'Calles tranquilas y soportales junto al metro.',
    140,
    [10, 50, 150, 450, 625, 750],
  ]),
  {
    id: 12,
    kind: 'utility',
    price: 150,
    name: 'Luz del Botxo',
    blurb: 'La compañía que enciende cada farola.',
  },
  street(13, 'rosa', 100, [
    'Sarriko',
    'Jardines, universidad y una gran boca de metro.',
    140,
    [10, 50, 150, 450, 625, 750],
  ]),
  street(14, 'rosa', 100, [
    'Deusto',
    'Estudiantes, tomates con fama y un puente que se abre.',
    160,
    [12, 60, 180, 500, 700, 900],
  ]),
  {
    id: 15,
    kind: 'station',
    price: 200,
    name: 'Tranvía de la Ría',
    blurb: 'Sobre hierba verde, de punta a punta.',
  },
  street(16, 'naranja', 100, [
    'Bilbao La Vieja',
    'Arte, talleres y noches con mucha música.',
    180,
    [14, 70, 200, 550, 750, 950],
  ]),
  { id: 17, kind: 'card', deck: 'cuadrilla', name: 'La Cuadrilla', blurb: 'Coge una carta de La Cuadrilla.' },
  street(18, 'naranja', 100, [
    'Casco Viejo',
    'Siete calles y un pintxo en cada esquina.',
    180,
    [14, 70, 200, 550, 750, 950],
  ]),
  street(19, 'naranja', 100, [
    'Mercado de la Ribera',
    'Pescado fresco, vidrieras y vistas al agua.',
    200,
    [16, 80, 220, 600, 800, 1000],
  ]),
  { id: 20, kind: 'parking', name: 'Aparcamiento', blurb: 'Un sitio libre en el centro. ¡Milagro!' },
  street(21, 'rojo', 150, [
    'Zorrotzaurre',
    'La isla industrial que se reinventa.',
    220,
    [18, 90, 250, 700, 875, 1050],
  ]),
  { id: 22, kind: 'card', deck: 'suerte', name: 'Suerte', blurb: 'Coge una carta de Suerte.' },
  street(23, 'rojo', 150, [
    'Olabeaga',
    'Casitas junto al muelle y aire de puerto.',
    220,
    [18, 90, 250, 700, 875, 1050],
  ]),
  street(24, 'rojo', 150, [
    'San Mamés',
    'Donde la ciudad entera canta los goles.',
    240,
    [20, 100, 300, 750, 925, 1100],
  ]),
  {
    id: 25,
    kind: 'station',
    price: 200,
    name: 'Funicular de Artxanda',
    blurb: 'Tres minutos y Bilbao a tus pies.',
  },
  street(26, 'amarillo', 150, [
    'Campo Volantín',
    'Paseo señorial a la orilla de la ría.',
    260,
    [22, 110, 330, 800, 975, 1150],
  ]),
  street(27, 'amarillo', 150, [
    'Parque Etxebarria',
    'Una chimenea, césped y la feria de agosto.',
    260,
    [22, 110, 330, 800, 975, 1150],
  ]),
  { id: 28, kind: 'utility', price: 150, name: 'Aguas de la Ría', blurb: 'De los montes al grifo de casa.' },
  street(29, 'amarillo', 150, [
    'Artxanda',
    'El mirador preferido de toda la villa.',
    280,
    [24, 120, 360, 850, 1025, 1200],
  ]),
  { id: 30, kind: 'gotojail', name: 'Al Calabozo', blurb: 'Vas directo, sin cobrar la paga.' },
  street(31, 'verde', 200, [
    'Indautxu',
    'Plaza redonda, tiendas y terrazas.',
    300,
    [26, 130, 390, 900, 1100, 1275],
  ]),
  street(32, 'verde', 200, [
    'Plaza Moyúa',
    'Flores en el centro y palacios alrededor.',
    300,
    [26, 130, 390, 900, 1100, 1275],
  ]),
  { id: 33, kind: 'card', deck: 'cuadrilla', name: 'La Cuadrilla', blurb: 'Coge una carta de La Cuadrilla.' },
  street(34, 'verde', 200, [
    'Abando',
    'El corazón de los negocios de la villa.',
    320,
    [28, 150, 450, 1000, 1200, 1400],
  ]),
  {
    id: 35,
    kind: 'station',
    price: 200,
    name: 'Estación La Concordia',
    blurb: 'Fachada de colores frente al teatro.',
  },
  { id: 36, kind: 'card', deck: 'suerte', name: 'Suerte', blurb: 'Coge una carta de Suerte.' },
  street(37, 'azul', 200, [
    'Abandoibarra',
    'Titanio, jardines y paseos junto al agua.',
    350,
    [35, 175, 500, 1100, 1300, 1500],
  ]),
  { id: 38, kind: 'tax', amount: 100, name: 'Ronda de Pintxos', blurb: 'Invitas tú: paga 100 €.' },
  street(39, 'azul', 200, [
    'Gran Vía',
    'La avenida más elegante de Bilbao.',
    400,
    [50, 200, 600, 1400, 1700, 2000],
  ]),
];

export const GROUPS: Readonly<Record<GroupId, { name: string; color: string; tiles: readonly number[] }>> = {
  marron: { name: 'Marrón', color: '#8a5a3b', tiles: [1, 3] },
  celeste: { name: 'Celeste', color: '#7fd0ee', tiles: [6, 8, 9] },
  rosa: { name: 'Rosa', color: '#e0559b', tiles: [11, 13, 14] },
  naranja: { name: 'Naranja', color: '#f28b2c', tiles: [16, 18, 19] },
  rojo: { name: 'Rojo', color: '#dc3535', tiles: [21, 23, 24] },
  amarillo: { name: 'Amarillo', color: '#f7cf2e', tiles: [26, 27, 29] },
  verde: { name: 'Verde', color: '#2f9e5a', tiles: [31, 32, 34] },
  azul: { name: 'Azul', color: '#2a55c4', tiles: [37, 39] },
};

export const STATION_TILES: readonly number[] = [5, 15, 25, 35];
export const UTILITY_TILES: readonly number[] = [12, 28];
export const OWNABLE_TILES: readonly number[] = BOARD.filter(
  (t) => t.kind === 'street' || t.kind === 'station' || t.kind === 'utility',
).map((t) => t.id);

export function tileAt(id: number): Tile {
  const tile = BOARD[id];
  if (!tile) throw new Error(`Casilla inexistente: ${id}`);
  return tile;
}
export function isOwnable(tile: Tile): tile is OwnableTile {
  return tile.kind === 'street' || tile.kind === 'station' || tile.kind === 'utility';
}
export function ownableAt(id: number): OwnableTile {
  const tile = tileAt(id);
  if (!isOwnable(tile)) throw new Error(`La casilla ${id} no se puede comprar`);
  return tile;
}
export const mortgageValue = (tile: OwnableTile): number => tile.price / 2;
/** Interés del 10 % sobre el valor de la hipoteca, redondeado hacia arriba a unidades enteras. */
export const mortgageInterest = (tile: OwnableTile): number => Math.ceil(mortgageValue(tile) / 10);
