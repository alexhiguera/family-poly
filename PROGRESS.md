# Progreso

- **Estado**: versión 1.1.0 completa y publicada en el repositorio privado.
- **Última tarea**: bots para probar el juego sin reunir a varias personas.
- **Tarea actual**: ninguna.
- **Pruebas**: 160 unitarias y 14 de navegador en verde ([TESTING.md](TESTING.md)).
- **Bloqueos**: ninguno ([BLOCKERS.md](BLOCKERS.md)).
- **Último commit**: `git log -1`.

## Próxima tarea

Recoger lo que salga de la primera partida en casa y corregirlo. Si no hay incidencias, elegir una idea de
[PLAN.md](PLAN.md).

## Para continuar

```bash
cd ~/monopoly && git status && git log --oneline -15
npm run typecheck && npm test      # comprobación rápida
npm run dev                        # http://localhost:5190
npm run package                    # release/Family Poly
```
