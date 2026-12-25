# Pruebas

Resultados del 25 de diciembre de 2026, versión 1.3.0. El recorrido del móvil es de la 1.2.0; la auditoría de dependencias y el rendimiento son de la 1.0.0.

| Conjunto | Orden | Resultado |
| --- | --- | --- |
| Tipos y estilo | `npm run typecheck && npm run lint` | Sin errores |
| Unitarias y simulaciones | `npm test` | 164 de 164 (unos 12 s) |
| Partidas con navegador | `npm run test:e2e` | 14 de 14 (1,8 min) |
| Recorrido completo del móvil | `npx tsx tests/movil-mando.ts` | Sin problemas (1 min) |
| Dependencias | `npm audit --omit=dev` | 0 vulnerabilidades |

La primera vez, `npx playwright install chromium`.

## Qué cubren

- **Motor**: reglas, casos límite, partidas largas y rápidas enteras de 2 a 6 personas y acciones al azar, con los
  invariantes de dinero, edificios y dueños comprobados en cada paso.
- **Servidor**: turnos ajenos, mensajes repetidos o atrasados, pulsaciones simultáneas, límites, reconexión, PIN, reinicio a
  mitad de turno, base de datos dañada, exportar e importar.
- **Bots**: 26 partidas completas con 2 a 6 bots, sin ninguna jugada rechazada por el motor; tratos, pausa y permisos.
- **Pantalla**: aplicar los eventos uno a uno lleva al mismo estado que el motor, en partidas completas.
- **Navegador**: partidas con 2, 3, 4, 5 y 6 móviles emulados a la vez (Android y iPhone) usando la interfaz real; recarga y
  pérdida de red, cambio de móvil con PIN, corte del servidor, guardar y continuar, segunda pantalla, 3D ↔ 2D, victoria, un móvil
  con bots y la tele sola con bots.
  Cada prueba falla si hay un error en consola o una petición fuera del servidor local.

En la batería el 3D se dibuja por software y consume mucha CPU. Ejecútala sola: en una pasada, compartiendo equipo con otra
prueba 3D, *cambiar entre 3D y 2D* superó su tiempo límite. Repetida sin carga, pasó.

El **recorrido del móvil** incluye arrastrar y lanzar los dados, comprobar que las caras coinciden con la tirada, deslizar entre
casillas y acabar en el mapa al construir.

## Rendimiento medido

Ryzen 7 5800X con RTX 3070 Ti, Chrome, Windows 11.

| 3D | 1080p | 4K |
| --- | --- | --- |
| Baja | 1.179 fps | — |
| Media | 684 fps | — |
| Alta | 475 fps | 204 fps |
| Ultra | 315 fps | — |

Medido sin sincronía vertical, para conocer el margen. Con ella, el juego va al máximo que da este navegador (56 fps, igual
que una página vacía), en 3D y en 2D. **No se ha medido en un equipo modesto.** Sin tarjeta gráfica, el 2D a 4K baja a
7-13 fps: en ese caso conviene 1080p y *Movimiento tranquilo*.

Partida larga de 64 rondas a velocidad máxima en 3D: memoria estable (34 → 37 MB) y sin errores.

## Revisión visual

Capturas en [docs/evidencias](docs/evidencias). Televisor a 1366×768, 1080p, 1440p y 4K; móviles desde 320 px, en vertical y
horizontal. En la 1.2.0 se revisaron los dos tableros a 1080p con casas, hoteles e hipotecas en los cuatro lados.
En la 1.3.0, Nueva York y Londres en 2D y 3D, el selector, la sala y una partida en Nueva York (tele y móvil). El 3D de las tres
ciudades pesa parecido: entre 1,05 y 1,12 millones de triángulos en calidad alta.

## Red

Paquete ejecutado en Windows; la sala mostró la dirección de la red local y dos móviles emulados entraron por ella. La
emulación no sustituye a los móviles reales.

## Sin probar

Móviles y televisor físicos, Safari de iPhone real, sonido de oído, vibración, y los lanzadores de macOS y Linux.
