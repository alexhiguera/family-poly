import { createAudio, type MusicTheme, type SfxId } from '@fp/audio';
import { landings } from '@fp/renderer-3d/layout.ts';
import { stage } from '@fp/ui';
import { useSettings } from './settings.ts';

const audio = createAudio(useSettings.getState().volumes);
audio.setMuted(useSettings.getState().muted);
useSettings.subscribe((s, before) => {
  if (s.volumes !== before.volumes) audio.setVolumes(s.volumes);
  if (s.muted !== before.muted) audio.setMuted(s.muted);
});

const at = (id: SfxId, delayMs = 0, volume = 1, pitch = 1) =>
  audio.play(id, { delay: delayMs / 1000, volume, pitch });

/** Banda sonora según la pantalla en la que se está. */
export function scene(theme: MusicTheme): void {
  audio.startMusic(theme);
  if (theme === 'partida') audio.startAmbience();
  else audio.stopAmbience();
}

export function startSound(): void {
  // Los navegadores solo dejan sonar tras un gesto; el primero que llegue vale.
  const unlock = () => void audio.unlock();
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, unlock, { passive: true });
  void audio.unlock().catch(() => undefined);
  addEventListener('click', (e) => {
    if ((e.target as Element).closest?.('button:not(:disabled)')) at('clic', 0, 0.5);
  });

  stage.onEvent((e, ms) => {
    // Los eventos saltados por retraso no suenan.
    switch (e.type) {
      case 'turnStarted':
        return at('turno', 120, 0.6);
      case 'diceRolled':
        at('dadosAgitar', 0, 0.7);
        for (const [t, v] of [
          [0.2, 0.9],
          [0.29, 0.8],
          [0.38, 0.6],
          [0.46, 0.45],
          [0.55, 0.3],
        ] as const)
          at('dadoRebote', ms * t, v, 0.92 + v * 0.16);
        return;
      case 'moved': {
        const hops = landings(e.steps);
        for (const [i, t] of hops.entries())
          at('pasoFicha', t * ms, i === hops.length - 1 ? 1 : 0.65, 0.96 + (i % 4) * 0.03);
        return;
      }
      case 'money':
        if (ms === 0) return;
        if (e.reason === 'salida') return at('salida', 0, 0.8);
        if (e.reason === 'bote') return;
        if (e.to === 'banco' || e.to === 'bote') return at('pago', 0, 0.7);
        at('monedas', 0, Math.min(1, 0.5 + e.amount / 1200));
        return at('cobro', 260, 0.6);
      case 'bought':
        return at('compra');
      case 'built':
        return at(e.level === 5 ? 'hotel' : 'construir', 380);
      case 'mortgaged':
      case 'unmortgaged':
        return at('hipoteca', 0, 0.8);
      case 'auctionStarted':
        return at('subastaInicio');
      case 'bid':
        return at('subastaPuja', 0, 0.8);
      case 'auctionEnded':
        return at('subastaFin');
      case 'cardDrawn':
        return at('carta');
      case 'jailed':
        return at('calabozo', ms * 0.35);
      case 'freed':
        return at('libre');
      case 'tradeProposed':
        return at('notificacion', 0, 0.7);
      case 'tradeClosed':
        if (e.how === 'aceptado') at('trato');
        return;
      case 'potCollected':
        return at('bote');
      case 'bankrupt':
        return at('bancarrota');
      case 'debt':
        return at('error', 0, 0.6);
      case 'gameOver':
        audio.stopMusic();
        audio.stopAmbience();
        return at('victoria', 250);
      default:
    }
  });
}
