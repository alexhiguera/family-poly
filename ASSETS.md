# Recursos y licencias

No se usan imágenes, modelos, sonidos ni textos de terceros. Todo se sirve desde el propio juego.

## Creados para este proyecto

| Recurso | Ubicación | Cómo se genera |
| --- | --- | --- |
| Fichas, ciudad, casas, hotel, dado, moneda, trofeo | `assets/bob/**/*.pipe` → `assets/models/**/*.glb` | Código para Bob: `npm run models` |
| Miniaturas de modelos | `assets/thumbs/{tokens,city}` | Fotografías de los modelos: `scripts/lib/models` |
| Miniaturas de tableros | `assets/thumbs/maps/*.webp` | Capturas del tablero 3D: `scripts/lib/mapas.mjs` |
| Reversos de cartas | `assets/thumbs/cartas/*.svg` | `scripts/lib/cartas.tsx` a partir de `packages/ui/src/Deck.tsx` |
| Tablero e ilustración 2D, iconos, logotipo | `packages/renderer-2d`, `packages/ui` | SVG y lienzo en el código |
| Texturas 3D (tablero, agua, asfalto, baldosa) | `packages/renderer-3d/src` | Dibujadas al arrancar |
| Música, ambiente y efectos | `packages/audio/src` | Síntesis en tiempo real; partituras propias |
| Reglamento y cartas | `RULEBOOK.md`, `packages/game-engine/src/maps.ts` | Redacción propia |

Los edificios se inspiran en lugares de Bilbao, Nueva York y Londres, simplificados como juguetes. La oficina de cristal con el rótulo R3ZON se
incluye por encargo. La carpeta `references/` está vacía: no se ha usado ninguna imagen de referencia.

## Tipografías

| Recurso | Autoría | Origen | Licencia | Cambios |
| --- | --- | --- | --- | --- |
| Fredoka | The Fredoka Project Authors | `@fontsource/fredoka` · https://github.com/hafontia/Fredoka-One | SIL OFL 1.1 | Ninguno |
| Nunito | The Nunito Project Authors | `@fontsource/nunito` · https://github.com/googlefonts/nunito | SIL OFL 1.1 | Ninguno |

## Herramientas y bibliotecas

| Biblioteca | Versión | Licencia |
| --- | --- | --- |
| React, React DOM | 19.3.1 | MIT |
| Three.js | 0.187.0 | MIT |
| React Three Fiber · Drei · Postprocessing | 9.8.2 · 10.7.9 · 3.2.2 | MIT |
| postprocessing | 6.39.6 | Zlib |
| n8ao | 2.1.2 | CC0 1.0 |
| cannon-es | 0.20.0 | MIT |
| Fastify · @fastify/static | 5.12.10 · 11.0.0 | MIT |
| Socket.IO (servidor y cliente) | 4.8.4 | MIT |
| Zustand · Zod · qrcode | 5.1.1 · 4.6.7 · 1.5.4 | MIT |

[Bob](https://github.com/Bndrwe/bob) 1.3 solo se usa para modelar; no se distribuye con el juego.

## Reglas

Para comprobar la mecánica clásica se consultó el [manual oficial en
español](https://instructions.hasbro.com/api/download/C1009_es-es_monopoly-game.pdf). No se reproduce su texto, sus
gráficos ni sus nombres. Monopoly es una marca de Hasbro, sin relación con este proyecto.
