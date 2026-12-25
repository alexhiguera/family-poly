# Family Poly

Juego de mesa inmobiliario con tableros de Bilbao, Nueva York y Londres, para 2 a 6 personas. El televisor muestra el
tablero (en 3D o en 2D) y cada persona juega con su móvil. Funciona en la red de casa: sin Internet, sin cuentas y sin nube.

![Portada](docs/evidencias/tele/portada.webp)

## Jugar

Hace falta un ordenador con [Node.js](https://nodejs.org) 22.13 o posterior conectado al televisor, y los móviles en la
misma wifi.

1. Copia la carpeta `release/Family Poly` al ordenador (por ejemplo, al Escritorio). Si no existe, créala con
   `npm ci && npm run package`.
2. Abre **Family Poly.bat** en Windows, **Family Poly.command** en macOS o **family-poly.sh** en Linux.
3. La primera vez, permite el acceso en redes **privadas** cuando pregunte el cortafuegos.
4. En el navegador que se abre: *Nueva partida* → elige la ciudad → *Crear la sala*. Tecla **F** para pantalla completa.
5. Cada persona escanea el QR, escribe su nombre, elige ficha y pulsa *Listo*. Después, *¡Empezar!*

**Tele con navegador propio.** Si el ordenador no está conectado a la tele, crea la sala en él, abre en la tele
`http://<IP del ordenador>:4777`, escribe el código y pulsa *Ver el tablero*. La partida se dirige desde el ordenador.

**Bots.** En la sala, *Añadir bot* sienta a un jugador que maneja el ordenador. Sirve para probar el juego con un solo móvil,
para completar la mesa o para ver una partida entera sin ningún móvil (con dos bots o más).

**Dados.** Pulsa *Lanzar los dados* o arrástralos con el dedo y suéltalos. El resultado lo decide siempre el servidor.

Desde el código fuente: `npm start` instala, compila si hace falta y abre el juego.

> **WSL.** Si el servidor corre dentro de WSL, los móviles no llegan a él: usa el paquete desde Windows. Y no lo abras
> desde `\\wsl.localhost\…`, porque Windows muestra un aviso de seguridad; cópialo antes a una carpeta normal.

### Si un móvil no conecta

- Comprueba que está en la misma wifi (no en datos ni en la red de invitados).
- Si la sala ofrece varias direcciones, prueba con otra desde el selector que hay bajo el QR.
- En Windows, revisa que Node.js tenga permiso en *Firewall de Windows → Permitir una aplicación*, en redes privadas.

### Guardar, continuar y recuperar

- Cada jugada se guarda sola. Puedes cerrar el navegador, reiniciar o quedarte sin luz.
- *Continuar partida* lista las guardadas; al abrir una, espera en pausa hasta que pulséis *Continuar*.
- Si alguien cambia de móvil: escanea el QR, toca su nombre y escribe su PIN (en la tele, *Conectar móviles*).
- Las partidas se pueden exportar a un archivo e importar en otro ordenador.
- Se guardan en `%LOCALAPPDATA%\FamilyPoly` (Windows), `~/Library/Application Support/FamilyPoly` (macOS) o
  `~/.local/share/family-poly` (Linux).

### Ajustes gráficos

En *Ajustes*: tablero 2D o 3D, calidad (Baja, Media, Alta, Ultra), cámara, momento del día, ambiente navideño y
*Movimiento tranquilo*. Con *Ajustar la calidad sola* el juego baja un punto si el equipo no llega. Si va justo, usa Baja
o el tablero 2D.

Atajos: **F** pantalla completa · **V** 2D/3D · **M** silencio · **P** pausa.

## Desarrollo

| Orden | Qué hace |
| --- | --- |
| `npm run dev` | Servidor y clientes con recarga en caliente (`http://localhost:5190`) |
| `npm run build` | Compila en `dist/` |
| `npm run package` | Compila y prepara `release/Family Poly` |
| `npm run typecheck` · `npm run lint` · `npm test` | Tipos, estilo y pruebas unitarias |
| `npm run test:e2e` | Partidas completas con móviles emulados (Playwright) |
| `npm run models` | Regenera los modelos 3D con Bob |

Variables: `PORT` (4777), `FAMILY_POLY_DATA` (carpeta de partidas).

Más información: [reglas](RULEBOOK.md) · [arquitectura](ARCHITECTURE.md) · [diseño](DESIGN.md) ·
[recursos y licencias](ASSETS.md) · [pruebas](TESTING.md) · [informe final](FINAL_REPORT.md).

Proyecto familiar sin ánimo de lucro ni relación con Hasbro.
