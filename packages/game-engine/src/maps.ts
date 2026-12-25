import type { DeckId } from './board.ts';

/**
 * Los mapas solo cambian nombres y textos: precios, grupos y efectos son los de board.ts y cards.ts,
 * así que las tres ciudades se juegan igual. Las posiciones de cada lista son las de BOARD y DECKS.
 */
export const MAP_IDS = ['bilbao', 'nuevayork', 'londres'] as const;
export type MapId = (typeof MAP_IDS)[number];

type Text = readonly [title: string, text: string];
export interface GameMap {
  readonly name: string;
  readonly places: readonly Text[];
  readonly decks: Readonly<Record<DeckId, { readonly name: string; readonly cards: readonly Text[] }>>;
}

const BILBAO: GameMap = {
  name: 'Bilbao',
  places: [
    ['Salida', 'Al pasar, cobras tu paga de 200 €.'],
    ['Zorrotza', 'Barrio marinero donde el Cadagua se une a la ría.'],
    ['La Cuadrilla', 'Coge una carta de La Cuadrilla.'],
    ['Otxarkoaga', 'Vida de barrio y las mejores vistas al Pagasarri.'],
    ['Impuesto de la Villa', 'Paga 200 €.'],
    ['Estación de Abando', 'La gran vidriera que recibe a los viajeros.'],
    ['Santutxu', 'El barrio con más ambiente por metro cuadrado.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Txurdinaga', 'Parques amplios y tardes de bicicleta.'],
    ['Begoña', 'La basílica que vigila la villa desde lo alto.'],
    ['El Calabozo', 'Si solo pasas por aquí, estás de visita.'],
    ['San Ignacio', 'Calles tranquilas y soportales junto al metro.'],
    ['Luz del Botxo', 'La compañía que enciende cada farola.'],
    ['Sarriko', 'Jardines, universidad y una gran boca de metro.'],
    ['Deusto', 'Estudiantes, tomates con fama y un puente que se abre.'],
    ['Tranvía de la Ría', 'Sobre hierba verde, de punta a punta.'],
    ['Bilbao La Vieja', 'Arte, talleres y noches con mucha música.'],
    ['La Cuadrilla', 'Coge una carta de La Cuadrilla.'],
    ['Casco Viejo', 'Siete calles y un pintxo en cada esquina.'],
    ['Mercado de la Ribera', 'Pescado fresco, vidrieras y vistas al agua.'],
    ['Aparcamiento', 'Un sitio libre en el centro. ¡Milagro!'],
    ['Zorrotzaurre', 'La isla industrial que se reinventa.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Olabeaga', 'Casitas junto al muelle y aire de puerto.'],
    ['San Mamés', 'Donde la ciudad entera canta los goles.'],
    ['Funicular de Artxanda', 'Tres minutos y Bilbao a tus pies.'],
    ['Campo Volantín', 'Paseo señorial a la orilla de la ría.'],
    ['Parque Etxebarria', 'Una chimenea, césped y la feria de agosto.'],
    ['Aguas de la Ría', 'De los montes al grifo de casa.'],
    ['Artxanda', 'El mirador preferido de toda la villa.'],
    ['Al Calabozo', 'Vas directo, sin cobrar la paga.'],
    ['Indautxu', 'Plaza redonda, tiendas y terrazas.'],
    ['Plaza Moyúa', 'Flores en el centro y palacios alrededor.'],
    ['La Cuadrilla', 'Coge una carta de La Cuadrilla.'],
    ['Abando', 'El corazón de los negocios de la villa.'],
    ['Estación La Concordia', 'Fachada de colores frente al teatro.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Abandoibarra', 'Titanio, jardines y paseos junto al agua.'],
    ['Ronda de Pintxos', 'Invitas tú: paga 100 €.'],
    ['Gran Vía', 'La avenida más elegante de Bilbao.'],
  ],
  decks: {
    suerte: {
      name: 'Suerte',
      cards: [
        ['¡Aúpa!', 'El viento sur te empuja. Avanza hasta la Salida y cobra 200 €.'],
        ['De escaparates', 'Has quedado en la Gran Vía. Ve hasta allí.'],
        ['Día de partido', 'Tienes entradas. Avanza hasta San Mamés. Si pasas por la Salida, cobra 200 €.'],
        ['Tarde de estudio', 'Te esperan en la biblioteca de Deusto. Si pasas por la Salida, cobra 200 €.'],
        [
          'Llegan los primos',
          'Ve a recogerlos a la Estación de Abando. Si pasas por la Salida, cobra 200 €.',
        ],
        ['¡Que se escapa!', 'Corre al transporte más cercano. Si tiene dueño, paga el doble del alquiler.'],
        [
          'Última salida',
          'Avanza hasta el transporte más cercano. Si tiene dueño, paga el doble del alquiler.',
        ],
        [
          'Se ha ido la luz',
          'Avanza hasta el servicio más cercano. Si tiene dueño, paga 10 veces lo que marcaron tus dados.',
        ],
        ['Te dejaste el paraguas', 'Con este sirimiri no hay quien siga. Retrocede 3 casillas.'],
        [
          'Demasiado ruido',
          'Ensayabas con la txalaparta a las tres de la mañana. Ve al Calabozo sin cobrar la paga.',
        ],
        ['Conoces a alguien', 'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.'],
        ['Buenas inversiones', 'Tus ahorros dan fruto. Cobra 50 €.'],
        ['Obra terminada', 'Acabas la reforma antes de tiempo. Cobra 150 €.'],
        ['Zona de carga', 'Aparcaste donde no debías. Paga 15 € de multa.'],
        ['Humedades', 'Llueve sobre mojado. Paga 25 € por cada casa y 100 € por cada hotel.'],
        ['Te toca presidir', 'Eres la nueva presidencia de la comunidad. Da 50 € a cada jugador.'],
      ],
    },
    cuadrilla: {
      name: 'La Cuadrilla',
      cards: [
        ['Quedada', 'La cuadrilla te espera en la Salida. Avanza y cobra 200 €.'],
        ['Error a tu favor', 'El banco se ha liado con las cuentas. Cobra 200 €.'],
        ['Fuegos artificiales', 'Alguien los tiró desde tu balcón. Ve al Calabozo sin cobrar la paga.'],
        ['Tu tía abogada', 'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.'],
        ['¡Zorionak!', 'Es tu cumpleaños. Cada jugador te regala 10 €.'],
        ['Bote común', 'Organizas la cena del txoko. Cada jugador te da 50 €.'],
        ['Campeonato de mus', '¡Órdago ganado! Cobra 100 €.'],
        ['Concurso de bacalao', 'Tu pil-pil queda segundo. Cobra 10 €.'],
        ['Rastro del domingo', 'Vendes los cómics repetidos en la Plaza Nueva. Cobra 45 €.'],
        ['Paga extra', 'Este mes hay alegría. Cobra 100 €.'],
        ['Hacienda devuelve', 'La declaración sale a devolver. Cobra 20 €.'],
        ['Herencia de la amama', 'Te deja sus ahorros y su receta secreta. Cobra 100 €.'],
        ['Matrícula', 'Empieza el curso en la academia. Paga 50 €.'],
        ['Visita al dentista', 'Demasiadas carolinas. Paga 50 €.'],
        ['Gafas nuevas', 'Confundías el tranvía con el autobús. Paga 100 €.'],
        ['Fachadas al día', 'Toca inspección. Paga 40 € por cada casa y 115 € por cada hotel.'],
      ],
    },
  },
};

const NUEVA_YORK: GameMap = {
  name: 'Nueva York',
  places: [
    ['Salida', 'Al pasar, cobras tu paga de 200 €.'],
    ['Coney Island', 'Noria, montaña rusa y pies en la arena.'],
    ['La Pandilla', 'Coge una carta de La Pandilla.'],
    ['El Bronx', 'Donde los altavoces inventaron una música nueva.'],
    ['Impuesto Municipal', 'Paga 200 €.'],
    ['Grand Central', 'Un cielo de estrellas pintado sobre los andenes.'],
    ['Harlem', 'Jazz en el sótano y gospel los domingos.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Queens', 'Un globo de acero y cien idiomas en cada manzana.'],
    ['Williamsburg', 'Azoteas, bicicletas y café muy serio.'],
    ['El Calabozo', 'Si solo pasas por aquí, estás de visita.'],
    ['Chinatown', 'Farolillos rojos y empanadillas al vapor.'],
    ['Luz de Manhattan', 'La compañía que nunca deja dormir a la ciudad.'],
    ['Little Italy', 'Manteles de cuadros y toldos de tres colores.'],
    ['SoHo', 'Fachadas de hierro y escaleras en zigzag.'],
    ['Ferry de Staten Island', 'Naranja, enorme y con las mejores vistas.'],
    ['Greenwich Village', 'Un arco blanco y ajedrez en la plaza.'],
    ['La Pandilla', 'Coge una carta de La Pandilla.'],
    ['Broadway', 'Mil bombillas y una función cada noche.'],
    ['Times Square', 'Pantallas gigantes a cualquier hora.'],
    ['Aparcamiento', 'Un sitio libre en Manhattan. ¡Milagro!'],
    ['Brooklyn', 'Al otro lado del puente de los cables.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Flatiron', 'El edificio que parece una porción de tarta.'],
    ['Plaza Rockefeller', 'Patines, banderas y un abeto enorme.'],
    ['Teleférico de Roosevelt', 'Cuatro minutos volando sobre el río.'],
    ['Milla de los Museos', 'Una espiral blanca llena de arte.'],
    ['Central Park', 'Lagos, ardillas y meriendas entre rascacielos.'],
    ['Aguas del Croton', 'De las montañas al depósito de tu azotea.'],
    ['Avenida Lexington', 'La corona de acero que brilla al atardecer.'],
    ['Al Calabozo', 'Vas directo, sin cobrar la paga.'],
    ['Quinta Avenida', 'Escaparates de esquina a esquina.'],
    ['Naciones Unidas', 'Todas las banderas junto al río.'],
    ['La Pandilla', 'Coge una carta de La Pandilla.'],
    ['Wall Street', 'Columnas, campanas y nervios de infarto.'],
    ['Estación Oculus', 'Un pájaro blanco a punto de despegar.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Estatua de la Libertad', 'Una antorcha que saluda a los barcos.'],
    ['Ronda de Perritos', 'Invitas tú, con mostaza: paga 100 €.'],
    ['Empire State', 'Ciento dos pisos y la ciudad a tus pies.'],
  ],
  decks: {
    suerte: {
      name: 'Suerte',
      cards: [
        ['¡Luz verde!', 'Todos los semáforos a tu favor. Avanza hasta la Salida y cobra 200 €.'],
        ['Cita en las alturas', 'Has quedado en el mirador del Empire State. Ve hasta allí.'],
        [
          'Pista de hielo',
          'Tienes los patines puestos. Avanza hasta la Plaza Rockefeller. Si pasas por la Salida, cobra 200 €.',
        ],
        ['Tu primera exposición', 'Inauguras galería en el SoHo. Si pasas por la Salida, cobra 200 €.'],
        [
          'Llegan los primos',
          'Ve a recogerlos bajo el reloj de Grand Central. Si pasas por la Salida, cobra 200 €.',
        ],
        ['¡Siga a ese taxi!', 'Corre al transporte más cercano. Si tiene dueño, paga el doble del alquiler.'],
        [
          'El último tren',
          'Avanza hasta el transporte más cercano. Si tiene dueño, paga el doble del alquiler.',
        ],
        [
          'Gran apagón',
          'Avanza hasta el servicio más cercano. Si tiene dueño, paga 10 veces lo que marcaron tus dados.',
        ],
        ['Metro exprés', 'Te has pasado de parada. Retrocede 3 casillas.'],
        ['Saxofón de madrugada', 'Ensayabas en la escalera de incendios. Ve al Calabozo sin cobrar la paga.'],
        ['Conoces a alguien', 'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.'],
        ['Suena la campana', 'Tus acciones suben al cierre. Cobra 50 €.'],
        ['Rodaje en tu portal', 'Alquilan tu fachada para una película. Cobra 150 €.'],
        ['Boca de incendios', 'Aparcaste justo delante. Paga 15 € de multa.'],
        ['Goteras en la azotea', 'El depósito pierde agua. Paga 25 € por cada casa y 100 € por cada hotel.'],
        ['Discurso en la alfombra', 'Ganas un premio y te toca invitar. Da 50 € a cada jugador.'],
      ],
    },
    cuadrilla: {
      name: 'La Pandilla',
      cards: [
        ['Punto de encuentro', 'La pandilla te espera en la Salida. Avanza y cobra 200 €.'],
        ['Error a tu favor', 'El cajero automático se ha hecho un lío. Cobra 200 €.'],
        ['Guerra de globos de agua', 'Alguien mojó a un agente. Ve al Calabozo sin cobrar la paga.'],
        [
          'Abogada de película',
          'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.',
        ],
        ['¡Fiesta sorpresa!', 'Es tu cumpleaños. Cada jugador te regala 10 €.'],
        ['Cena en la azotea', 'Pones las vistas y la barbacoa. Cada jugador te da 50 €.'],
        ['Torneo de baloncesto', '¡Canasta en el último segundo! Cobra 100 €.'],
        ['Concurso de tartas', 'Tu tarta de queso queda segunda. Cobra 10 €.'],
        ['Mercadillo de Brooklyn', 'Vendes tus discos de vinilo repetidos. Cobra 45 €.'],
        ['Buenas propinas', 'Noche redonda en la cafetería. Cobra 100 €.'],
        ['Hacienda devuelve', 'La declaración sale a devolver. Cobra 20 €.'],
        ['El tío de América', 'Era verdad: existía. Cobra 100 €.'],
        ['Clases de claqué', 'Broadway no se conquista solo. Paga 50 €.'],
        ['Visita al dentista', 'Demasiados dónuts. Paga 50 €.'],
        ['Rescate del gato', 'Se subió al puente y no quería bajar. Paga 100 €.'],
        ['Escaleras de incendios', 'Toca pintarlas todas. Paga 40 € por cada casa y 115 € por cada hotel.'],
      ],
    },
  },
};

const LONDRES: GameMap = {
  name: 'Londres',
  places: [
    ['Salida', 'Al pasar, cobras tu paga de 200 €.'],
    ['Whitechapel', 'Ladrillo, mercadillos y curri de primera.'],
    ['El Club', 'Coge una carta de El Club.'],
    ['Brixton', 'Una cabina roja y música en cada esquina.'],
    ['Impuesto de la Corona', 'Paga 200 €. El guardia ni pestañea.'],
    ['King’s Cross', 'Dos arcos, un reloj y muchos andenes.'],
    ['Camden Town', 'Fachadas con botas gigantes y guitarras.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Greenwich', 'Aquí empieza la hora de todo el mundo.'],
    ['Notting Hill', 'Casitas de colores y antigüedades los sábados.'],
    ['El Calabozo', 'Si solo pasas por aquí, estás de visita.'],
    ['Chelsea', 'Porches blancos y jardines con mucha flor.'],
    ['Luz de Battersea', 'Cuatro chimeneas blancas junto al río.'],
    ['Hyde Park', 'Barcas, césped y discursos subidos a un cajón.'],
    ['Kensington', 'Museos y conciertos bajo una gran cúpula.'],
    ['Autobús Rojo', 'Arriba y delante: el mejor asiento.'],
    ['Covent Garden', 'Malabaristas, flores y techo de cristal.'],
    ['El Club', 'Coge una carta de El Club.'],
    ['Soho', 'Tabernas, neones y cenas a deshora.'],
    ['Teatro del Globo', 'Tragedias al aire libre, aunque llueva.'],
    ['Aparcamiento', 'Un sitio libre en el centro. ¡Milagro!'],
    ['Trafalgar Square', 'Un almirante muy alto y cuatro leones.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['San Pablo', 'La cúpula donde los susurros dan la vuelta.'],
    ['La City', 'Trajes, prisas y un pepinillo de cristal.'],
    ['Estación St Pancras', 'Un castillo de ladrillo lleno de trenes.'],
    ['Piccadilly Circus', 'Anuncios de luz y un arquero con alas.'],
    ['South Bank', 'La gran noria mirando al Támesis.'],
    ['Aguas del Támesis', 'Las compuertas que frenan la marea.'],
    ['London Bridge', 'Una esquirla de vidrio que pincha las nubes.'],
    ['Al Calabozo', 'Vas directo, sin cobrar la paga.'],
    ['Torre de Londres', 'Cuervos, coronas y mil años de historias.'],
    ['Puente de la Torre', 'Se abre en dos cuando pasa un barco.'],
    ['El Club', 'Coge una carta de El Club.'],
    ['Westminster', 'La campana más famosa da las horas.'],
    ['Metro de Baker Street', 'Azulejos granates y cuidado con el hueco.'],
    ['Suerte', 'Coge una carta de Suerte.'],
    ['Mayfair', 'Taxis negros, porteros con chistera y silencio de lujo.'],
    ['Té de las Cinco', 'Invitas tú, con pastas: paga 100 €.'],
    ['Palacio de Buckingham', 'Setecientas habitaciones y un balcón.'],
  ],
  decks: {
    suerte: {
      name: 'Suerte',
      cards: [
        ['¡Ha salido el sol!', 'Hay que aprovecharlo. Avanza hasta la Salida y cobra 200 €.'],
        ['Invitación real', 'Te esperan en el Palacio de Buckingham. Ve hasta allí.'],
        ['Reunión urgente', 'Bombín, paraguas y a La City. Si pasas por la Salida, cobra 200 €.'],
        ['Entradas para el concierto', 'Hoy tocan en Kensington. Si pasas por la Salida, cobra 200 €.'],
        ['Llegan los primos', 'Ve a recogerlos a King’s Cross. Si pasas por la Salida, cobra 200 €.'],
        [
          'Cuidado con el hueco',
          'Salta al transporte más cercano. Si tiene dueño, paga el doble del alquiler.',
        ],
        [
          'Autobús nocturno',
          'Avanza hasta el transporte más cercano. Si tiene dueño, paga el doble del alquiler.',
        ],
        [
          'Se enfría la tetera',
          'Avanza hasta el servicio más cercano. Si tiene dueño, paga 10 veces lo que marcaron tus dados.',
        ],
        ['Niebla cerrada', 'No ves ni tus zapatos. Retrocede 3 casillas.'],
        ['Cosquillas al guardia', 'Se ha reído. Ve al Calabozo sin cobrar la paga.'],
        ['Conoces a alguien', 'Quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.'],
        ['Buenas inversiones', 'Tus ahorros dan fruto. Cobra 50 €.'],
        ['Tesoro en el desván', 'La tetera vieja era de coleccionista. Cobra 150 €.'],
        ['Por el lado contrario', 'Aquí se conduce por la izquierda. Paga 15 € de multa.'],
        ['Llueve sobre mojado', 'Goteras otra vez. Paga 25 € por cada casa y 100 € por cada hotel.'],
        ['Ronda en la taberna', 'Te toca pagar. Da 50 € a cada jugador.'],
      ],
    },
    cuadrilla: {
      name: 'El Club',
      cards: [
        ['Puntualidad británica', 'El club te espera en la Salida. Avanza y cobra 200 €.'],
        ['Error a tu favor', 'El banco se ha liado con las cuentas. Cobra 200 €.'],
        ['Chapuzón en la fuente', 'Te bañaste en Trafalgar Square. Ve al Calabozo sin cobrar la paga.'],
        [
          'Detective aficionada',
          'Demuestra tu inocencia: quedas libre del Calabozo. Guarda esta carta hasta que la uses o la cambies.',
        ],
        ['¡Que cumplas muchos!', 'Es tu cumpleaños. Cada jugador te regala 10 €.'],
        ['Merienda en el jardín', 'Pones los bocadillos de pepino. Cada jugador te da 50 €.'],
        ['Final de críquet', 'Nadie entendió las reglas, pero ganaste. Cobra 100 €.'],
        ['Concurso de calabazas', 'La tuya queda segunda. Cobra 10 €.'],
        ['Puesto en Camden', 'Vendes tu colección de chapas. Cobra 45 €.'],
        ['Paga extra', 'Este mes hay alegría. Cobra 100 €.'],
        ['Hacienda devuelve', 'La declaración sale a devolver. Cobra 20 €.'],
        ['Herencia de la tía abuela', 'Te deja sus ahorros y once gatos. Cobra 100 €.'],
        ['Uniforme nuevo', 'Corbata, escudo y calcetines altos. Paga 50 €.'],
        ['Visita al dentista', 'Demasiado pudin. Paga 50 €.'],
        ['Paraguas perdido', 'Es el séptimo este año. Paga 100 €.'],
        ['Chimeneas al día', 'Toca deshollinar. Paga 40 € por cada casa y 115 € por cada hotel.'],
      ],
    },
  },
};

export const MAPS: Readonly<Record<MapId, GameMap>> = {
  bilbao: BILBAO,
  nuevayork: NUEVA_YORK,
  londres: LONDRES,
};

export function placeAt(map: MapId, tile: number): { name: string; blurb: string } {
  const place = MAPS[map].places[tile];
  if (!place) throw new Error(`Casilla inexistente: ${tile}`);
  return { name: place[0], blurb: place[1] };
}
export function cardText(map: MapId, deck: DeckId, index: number): { title: string; text: string } {
  const card = MAPS[map].decks[deck].cards[index];
  if (!card) throw new Error(`Carta inexistente: ${deck}/${index}`);
  return { title: card[0], text: card[1] };
}
