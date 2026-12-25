# AGENTS.md — instrucciones permanentes de Family Poly

Juego de mesa inmobiliario con tableros de Bilbao, Nueva York y Londres (mismas reglas; `config.map`), para 2-6 personas en red local. El televisor (host) muestra
el tablero 2D/3D y los móviles son los mandos. Todo en español de España. Sin nube ni CDN. Hay bots
opcionales (`apps/server/src/bot.ts`) para probar o completar mesa: solo ven el estado público y pasan por las mismas reglas.

## Al reanudar una sesión

1. Lee este archivo, `PROGRESS.md`, `TASKS.md` y `BLOCKERS.md`. 2. `git status` y `git log --oneline -15`.
2. `npm run typecheck && npm test`. 4. Continúa por «Próxima tarea» de `PROGRESS.md`. No empieces de cero.

## Ciclo

Implementar → comprobar (tests **y** navegador) → corregir → validar → commit (Conventional Commits) → continuar.
Commits pequeños en `main`. Repositorio remoto privado. Nunca subir secretos, `.env`, partidas ni `data/`.

## Reglas de arquitectura

- `packages/game-engine`: TypeScript puro, sin dependencias, sin reloj ni azar propios (se inyectan). Única fuente de reglas.
- El servidor valida y decide todo; los clientes solo muestran estado y piden acciones.
- Importes siempre enteros. Tras cada acción se ejecuta `checkInvariants`.
- 2D y 3D pintan la misma `PublicState` y reproducen los mismos `GameEvent`.
- Animaciones por tiempo real (delta), nunca por número de fotogramas. No bloquean el motor.
- Todos los recursos son locales. No usar cargadores que descarguen decodificadores (p. ej. Draco por CDN de drei): usar meshopt.
- `three` está fijado a 0.187 porque `postprocessing` exige `<0.188`.

## Entorno

- El proyecto vive en WSL (`~/monopoly`), Node 24. Órdenes desde Windows: `wsl -d Ubuntu -e bash -l -s`.
- Bob 1.3 en `~/.local/bin/bob` (binario oficial con checksum verificado). `bob spec all` = referencia del lenguaje.
- Comprobaciones lentas: dividir y ejecutar en paralelo.

## Pruebas y entrega

- `npm run test:e2e` tarda 1,5 min y ocupa mucha CPU: ejecutarla sola. `npm run package` prepara `release/Family Poly`.
- Los móviles no llegan a un servidor dentro de WSL; para jugar de verdad se usa el paquete desde Windows.

## Convenciones de modelos 3D

- Fuente `assets/bob/<categoria>/<nombre>.pipe` → `assets/models/<categoria>/<nombre>.glb` mediante `npm run models`.
- 1 unidad = ancho de una casilla. Tablero: 9 casillas + 2 esquinas de 1,6 = 12,2 de lado; interior libre 9×9.
- En Bob: Z arriba, el frente mira a −Y, base en z=0 y centrado en el origen (en glTF: Y arriba, frente a +Z).
- Ficha: peana de radio ≤0,30 y altura total 0,65-0,80. Casa ≈0,22 de ancho. Edificios 0,3-1,0; torre ≤2,2.
- Diseños propios. Nada de marcas ni copias de obras protegidas.
