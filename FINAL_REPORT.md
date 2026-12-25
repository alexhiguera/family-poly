# Informe final

## Resumen

Family Poly 1.0.0 es un juego completo para 2 a 6 personas: el televisor muestra Bilbao en 3D o en 2D y cada móvil es un
mando. Funciona en la red de casa, guarda cada jugada y no usa Internet. Queda por hacer una partida con móviles y
televisor reales.

## Calidad técnica

- El motor de reglas está aislado y es la única fuente de verdad; el servidor valida cada acción y los clientes solo
  representan.
- Una acción repetida nunca se aplica dos veces, y un corte de luz no pierde ninguna jugada confirmada.
- Sin vulnerabilidades conocidas en las dependencias, sin secretos en el repositorio y sin recursos externos.
- El paquete para jugar pesa 11 MB y solo necesita Node.js.

## Calidad visual

- 16 fichas metálicas, 62 modelos de ciudad y 6 piezas, modelados con Bob.
- Tres momentos del día, cinco cámaras, cuatro calidades y ambiente navideño.
- Tablero 2D ilustrado con las mismas animaciones.
- Revisado a 1366×768, 1080p, 1440p y 4K, y en móviles emulados desde 320 px. Muestras:
  [portada](docs/evidencias/tele/portada-navidad.webp), [partida 3D](docs/evidencias/tele/partida-3d-navidad.webp),
  [partida 2D](docs/evidencias/tele/partida-2d-navidad.webp), [victoria](docs/evidencias/tele/victoria-3d-navidad.webp),
  [móvil](docs/evidencias/movil).

## Pruebas

| | Pasan | Fallan |
| --- | --: | --: |
| Unitarias y simulaciones | 148 | 0 |
| Partidas en navegador (2, 3, 4, 5 y 6 móviles, cortes, guardado, 3D/2D) | 12 | 0 |

Rendimiento: 475 fps de margen en Alta a 1080p con una RTX 3070 Ti; con sincronía vertical, el máximo del navegador. No se ha
medido en equipos modestos. Detalle, incluido un fallo por falta de CPU que no se repitió, en [TESTING.md](TESTING.md).

## GitHub

- https://github.com/alexhiguera/family-poly, **privado**, rama `main`, sincronizada con la copia local.
- Último commit: `git log -1 --oneline`.

## Pendiente de revisión humana

Nada de esto impide jugar según las pruebas hechas.

| # | Qué | Motivo | Prioridad | Impacto si falla | Pasos | Solución prevista |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Partida con móviles reales | Solo hay móviles emulados | Alta | Alguien no podría entrar | Abrir el paquete en Windows, escanear el QR con un Android y un iPhone, jugar diez minutos y bloquear la pantalla a mitad | Permitir Node.js en redes privadas; elegir otra dirección en la sala |
| 2 | Sonido | No puedo oírlo; se comprueba la señal, no el gusto | Media | Volumen o música molestos | Escuchar una partida en el televisor | Ajustar volúmenes o silenciar con M |
| 3 | Equipo modesto | Solo se ha medido en un PC potente | Media | 3D poco fluido | Jugar en el equipo que irá al televisor | Calidad Baja, 1080p o tablero 2D |
| 4 | Vibración y pantalla encendida | Dependen del móvil; sin HTTPS los navegadores no dejan mantener la pantalla encendida | Baja | La pantalla se apaga sola | Dejar el móvil quieto unos minutos | Alargar el tiempo de apagado; al volver se reconecta solo |
| 5 | Lanzadores de macOS y Linux de escritorio | No hay esos equipos aquí | Baja | Habría que arrancar a mano | Abrir `Family Poly.command` o `family-poly.sh` | `node dist/server.mjs --abrir` |

## Instrucciones de uso

1. **Instalar**: Node.js LTS y copiar `release/Family Poly` a una carpeta normal del ordenador (no abrirlo desde
   `\\wsl.localhost`).
2. **Iniciar el servidor**: abrir `Family Poly.bat` (Windows), `Family Poly.command` (macOS) o `family-poly.sh` (Linux) y
   permitir redes privadas en el cortafuegos.
3. **Abrir la pantalla**: se abre sola; si no, `http://localhost:4777`. **F** para pantalla completa.
4. **Crear partida**: *Nueva partida* → modo y reglas → *Crear la sala*.
5. **Conectar móviles**: misma wifi, escanear el QR, nombre, ficha y *Listo*. Luego, *¡Empezar!*
6. **Recuperar partida**: *Continuar partida*. Quien cambie de móvil entra con su nombre y el PIN de la tele.
7. **Ajustes gráficos**: *Ajustes* → tablero, calidad, cámara, momento del día y Navidad.
