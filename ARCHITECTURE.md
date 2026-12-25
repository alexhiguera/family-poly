# Arquitectura

```
 Televisor (apps/host) ─┐                          ┌─ packages/game-engine  reglas puras
 Móviles (apps/mobile) ─┼─ Socket.IO ─ apps/server ┤
 Otra tele (/pantalla)  ┘                          └─ SQLite (node:sqlite)
```

| Paquete | Responsabilidad |
| --- | --- |
| `packages/game-engine` | Reglas. TypeScript sin dependencias, reloj ni azar propios. `applyAction(estado, quién, acción, azar)` devuelve estado nuevo y eventos. |
| `packages/shared` | Contratos de red (Zod), duración de cada animación, formato de euros, fichas y colores. |
| `apps/server` | Fastify + Socket.IO. Salas, sesiones, temporizadores, permisos y guardado. Única autoridad. |
| `packages/ui` | Conexión, director de escena, componentes, iconos y tema comunes. |
| `packages/renderer-2d` · `renderer-3d` | Dos dibujos del mismo estado: SVG/DOM y Three.js. |
| `packages/audio` | Música, ambiente y efectos sintetizados con Web Audio. |
| `apps/host` · `apps/mobile` | Pantalla del televisor y mando. |

## Una jugada

1. El móvil envía `game:action` con un identificador único y el número de fase que está viendo.
2. El servidor valida formato, identidad, turno y fase. Un identificador repetido se confirma sin aplicarlo otra vez.
3. El motor calcula sobre una copia y ejecuta `checkInvariants` (dinero, edificios, dueños). Si algo falla, no cambia nada.
4. Se guarda en SQLite y **después** se envía a todos `{ estado, eventos }`.
5. Cada cliente reproduce los eventos en orden. El **director de escena** (`packages/ui/src/stage.ts`) aplica el efecto
   visible de cada uno y acaba siempre en el estado recibido. Si se acumulan más de 25 s, salta al presente.

Las animaciones nunca bloquean el motor ni deciden nada: los dados 3D simulan una tirada física y después se orientan para
que quede arriba el número del servidor.

La tele y el móvil comparten esa física (`packages/renderer-3d/src/dicePhysics.ts`). En el móvil, `DiceTray.ts` la ejecuta en
vivo mientras se arrastran los dados; al soltarlos pide la tirada y, cuando llega el resultado, reetiqueta las caras en pleno
vuelo. Se carga aparte y, sin WebGL, se usan dados dibujados con CSS.

## Bots

`apps/server/src/bot.ts` es una función pura: estado público → acción. La sala la consulta en su reloj, espera a que acaben las
animaciones más 0,9 s y aplica la jugada con `applyAction`, como la de un móvil. Los bots compran, pujan, construyen,
deshipotecan, responden a tratos y ofrecen dinero por la calle que les falta (esperan 20 s la respuesta). Su asiento no tiene
PIN ni se puede reclamar.

## Ciudades

El tablero, los precios y el efecto de cada carta son únicos (`board.ts`, `cards.ts`). La ciudad es `config.map` y solo cambia
nombres, textos y dibujo:

- `packages/game-engine/src/maps.ts`: lugares y textos de las cartas.
- `packages/renderer-2d/src/landscapes.ts` y `art.ts`: paisaje e ilustración de cada casilla.
- `packages/renderer-3d/src/sites.ts`: río, edificios y tráfico.

Las partidas guardadas antes de que hubiera ciudades se abren en Bilbao. Para añadir otra: un identificador en `MAP_IDS`, sus
datos en esos archivos (TypeScript avisa de lo que falte) y su miniatura con `scripts/lib/mapas.mjs`.

## Conexión y sesiones

- Cada asiento tiene un secreto en su móvil y un PIN de 4 cifras visible en la tele, con límite de 8 intentos por minuto.
- Al reconectar se envía el estado completo; no se reconstruyen mensajes perdidos.
- El control de la partida (crear, pausar, expulsar, borrar) solo se acepta desde el propio equipo o con su clave.
- Se rechazan conexiones de otras webs y se limita la frecuencia de mensajes.
- 12 segundos sin ningún móvil conectado pausan la partida. Si en juego solo quedan bots, basta con una pantalla abierta. Al cargarla del disco también queda en pausa.

## Guardado

Una transacción por jugada en `family-poly.sqlite`: estado, registro de acciones y copias periódicas de cada partida, más
cinco copias diarias del archivo. Si los datos principales se dañan se usa la copia válida más reciente. Las
exportaciones no contienen secretos ni PIN.

## 3D

- Modelos GLB de Bob con meshopt (4,5 MB en total, de tres ciudades), instanciados. El tablero es una textura dibujada en un lienzo.
- Todo el movimiento usa tiempo real, no fotogramas.
- Cuatro calidades (`quality.ts`); un monitor baja la resolución y, si no basta, la calidad.
- Si WebGL falla, la partida sigue en 2D.
- La nieve de Navidad es un sombreador sobre los modelos existentes; no hay modelos duplicados.

## Decisiones

- **`node:sqlite`** en lugar de un módulo nativo: el paquete se copia y funciona sin compilar nada.
- **Servidor en un solo archivo** (esbuild): la versión para jugar no necesita `npm install`.
- **`three` fijado a 0.187**: `postprocessing` exige una versión anterior a la 0.188.
- **Sin Draco**: su decodificador se descarga de Internet por defecto.
