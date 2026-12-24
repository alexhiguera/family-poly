# Bloqueos

Ninguno impide jugar.

Lo que necesita a una persona (móviles y televisor reales, sonido de oído, macOS) está en
[FINAL_REPORT.md](FINAL_REPORT.md#pendiente-de-revisión-humana).

## Avisos del entorno

- **WSL**: un servidor dentro de WSL no es visible para los móviles. Se juega con el paquete desde Windows.
- **Ruta de red**: Windows pide confirmación al abrir el `.bat` desde `\\wsl.localhost\…`. Desde una carpeta normal no.
- **Contenedores detenidos**: durante el desarrollo se pararon, a petición, 14 contenedores Docker de otros dos proyectos
  locales. No se borró nada; vuelven con `docker start` o `supabase start` en cada proyecto.
