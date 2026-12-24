import type { DeckId } from './board.ts';

export type CardEffect =
  | { type: 'goto'; tile: number }
  | { type: 'gotoNearest'; kind: 'station' | 'utility' }
  | { type: 'back'; steps: number }
  | { type: 'jail' }
  | { type: 'jailCard' }
  | { type: 'receive'; amount: number }
  | { type: 'pay'; amount: number }
  | { type: 'payEach'; amount: number }
  | { type: 'collectEach'; amount: number }
  | { type: 'repairs'; house: number; hotel: number };

export interface Card {
  readonly title: string;
  readonly text: string;
  readonly effect: CardEffect;
}

const SUERTE: readonly Card[] = [
  {
    title: '¡Aúpa!',
    text: 'El viento sur te empuja. Avanza hasta la Salida y cobra 200 €.',
    effect: { type: 'goto', tile: 0 },
  },
  {
    title: 'De escaparates',
    text: 'Has quedado en la Gran Vía. Ve hasta allí.',
    effect: { type: 'goto', tile: 39 },
  },
  {
    title: 'Día de partido',
    text: 'Tienes entradas. Avanza hasta San Mamés. Si pasas por la Salida, cobra 200 €.',
    effect: { type: 'goto', tile: 24 },
  },
  {
    title: 'Tarde de estudio',
    text: 'Te esperan en la biblioteca de Deusto. Si pasas por la Salida, cobra 200 €.',
    effect: { type: 'goto', tile: 14 },
  },
  {
    title: 'Llegan los primos',
    text: 'Ve a recogerlos a la Estación de Abando. Si pasas por la Salida, cobra 200 €.',
    effect: { type: 'goto', tile: 5 },
  },
  {
    title: '¡Que se escapa!',
    text: 'Corre al transporte más cercano. Si tiene dueño, paga el doble del alquiler.',
    effect: { type: 'gotoNearest', kind: 'station' },
  },
  {
    title: 'Última salida',
    text: 'Avanza hasta el transporte más cercano. Si tiene dueño, paga el doble del alquiler.',
    effect: { type: 'gotoNearest', kind: 'station' },
  },
  {
    title: 'Se ha ido la luz',
    text: 'Avanza hasta el servicio más cercano. Si tiene dueño, paga 10 veces lo que marcaron tus dados.',
    effect: { type: 'gotoNearest', kind: 'utility' },
  },
  {
    title: 'Te dejaste el paraguas',
    text: 'Con este sirimiri no hay quien siga. Retrocede 3 casillas.',
    effect: { type: 'back', steps: 3 },
  },
  {
    title: 'Demasiado ruido',
    text: 'Ensayabas con la txalaparta a las tres de la mañana. Ve al Calabozo sin cobrar la paga.',
    effect: { type: 'jail' },
  },
  {
    title: 'Conoces a alguien',
    text: 'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.',
    effect: { type: 'jailCard' },
  },
  {
    title: 'Buenas inversiones',
    text: 'Tus ahorros dan fruto. Cobra 50 €.',
    effect: { type: 'receive', amount: 50 },
  },
  {
    title: 'Obra terminada',
    text: 'Acabas la reforma antes de tiempo. Cobra 150 €.',
    effect: { type: 'receive', amount: 150 },
  },
  {
    title: 'Zona de carga',
    text: 'Aparcaste donde no debías. Paga 15 € de multa.',
    effect: { type: 'pay', amount: 15 },
  },
  {
    title: 'Humedades',
    text: 'Llueve sobre mojado. Paga 25 € por cada casa y 100 € por cada hotel.',
    effect: { type: 'repairs', house: 25, hotel: 100 },
  },
  {
    title: 'Te toca presidir',
    text: 'Eres la nueva presidencia de la comunidad. Da 50 € a cada jugador.',
    effect: { type: 'payEach', amount: 50 },
  },
];

const CUADRILLA: readonly Card[] = [
  {
    title: 'Quedada',
    text: 'La cuadrilla te espera en la Salida. Avanza y cobra 200 €.',
    effect: { type: 'goto', tile: 0 },
  },
  {
    title: 'Error a tu favor',
    text: 'El banco se ha liado con las cuentas. Cobra 200 €.',
    effect: { type: 'receive', amount: 200 },
  },
  {
    title: 'Fuegos artificiales',
    text: 'Alguien los tiró desde tu balcón. Ve al Calabozo sin cobrar la paga.',
    effect: { type: 'jail' },
  },
  {
    title: 'Tu tía abogada',
    text: 'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.',
    effect: { type: 'jailCard' },
  },
  {
    title: '¡Zorionak!',
    text: 'Es tu cumpleaños. Cada jugador te regala 10 €.',
    effect: { type: 'collectEach', amount: 10 },
  },
  {
    title: 'Bote común',
    text: 'Organizas la cena del txoko. Cada jugador te da 50 €.',
    effect: { type: 'collectEach', amount: 50 },
  },
  {
    title: 'Campeonato de mus',
    text: '¡Órdago ganado! Cobra 100 €.',
    effect: { type: 'receive', amount: 100 },
  },
  {
    title: 'Concurso de bacalao',
    text: 'Tu pil-pil queda segundo. Cobra 10 €.',
    effect: { type: 'receive', amount: 10 },
  },
  {
    title: 'Rastro del domingo',
    text: 'Vendes los cómics repetidos en la Plaza Nueva. Cobra 45 €.',
    effect: { type: 'receive', amount: 45 },
  },
  {
    title: 'Paga extra',
    text: 'Este mes hay alegría. Cobra 100 €.',
    effect: { type: 'receive', amount: 100 },
  },
  {
    title: 'Hacienda devuelve',
    text: 'La declaración sale a devolver. Cobra 20 €.',
    effect: { type: 'receive', amount: 20 },
  },
  {
    title: 'Herencia de la amama',
    text: 'Te deja sus ahorros y su receta secreta. Cobra 100 €.',
    effect: { type: 'receive', amount: 100 },
  },
  {
    title: 'Matrícula',
    text: 'Empieza el curso en la academia. Paga 50 €.',
    effect: { type: 'pay', amount: 50 },
  },
  {
    title: 'Visita al dentista',
    text: 'Demasiadas carolinas. Paga 50 €.',
    effect: { type: 'pay', amount: 50 },
  },
  {
    title: 'Gafas nuevas',
    text: 'Confundías el tranvía con el autobús. Paga 100 €.',
    effect: { type: 'pay', amount: 100 },
  },
  {
    title: 'Fachadas al día',
    text: 'Toca inspección. Paga 40 € por cada casa y 115 € por cada hotel.',
    effect: { type: 'repairs', house: 40, hotel: 115 },
  },
];

export const DECKS: Readonly<Record<DeckId, { name: string; cards: readonly Card[] }>> = {
  suerte: { name: 'Suerte', cards: SUERTE },
  cuadrilla: { name: 'La Cuadrilla', cards: CUADRILLA },
};
export const DECK_SIZE = 16;

export function cardAt(deck: DeckId, index: number): Card {
  const card = DECKS[deck].cards[index];
  if (!card) throw new Error(`Carta inexistente: ${deck}/${index}`);
  return card;
}
