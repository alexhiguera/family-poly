import { Button, Icon, Logo, request, useNet, useStage } from '@fp/ui';
import { useEffect, useRef, useState } from 'react';
import { attempt, usePending, useToasts } from './feedback.ts';
import { Game } from './Game.tsx';
import { Join } from './Join.tsx';
import { Lobby } from './Lobby.tsx';
import { exit, forget, useSession } from './session.ts';

export function App() {
  return (
    <>
      <Screen />
      <Connection />
      <Toasts />
    </>
  );
}

function Screen() {
  const { seat, restoring } = useSession();
  const room = useNet((s) => s.room);
  const removed = useNet((s) => s.removed);
  const hasGame = useStage((s) => s.game !== null);

  useEffect(() => {
    if (!removed || !seat) return;
    forget(seat.gameId);
    exit('Ya no estás en esa partida. Pide el código para volver a entrar.');
  }, [removed, seat]);

  if (restoring) return <Splash text="Volviendo a tu partida…" />;
  if (!seat) return <Join />;
  if (!room) return <Splash text="Entrando…" />;
  if (room.status === 'lobby') return <Lobby room={room} />;
  if (!hasGame) return <Splash text="Preparando el tablero…" />;
  return (
    <>
      <Game room={room} />
      {room.paused && room.status === 'playing' && <Paused pin={seat.pin} />}
    </>
  );
}

function Splash({ text }: { text: string }) {
  return (
    <main className="splash">
      <Logo />
      <p>{text}</p>
    </main>
  );
}

function Paused({ pin }: { pin: string }) {
  const pending = usePending((s) => s.pending);
  return (
    <div className="paused" role="dialog" aria-label="Partida en pausa">
      <Icon name="pause" size={64} />
      <h1>Partida en pausa</h1>
      <p>Todo está guardado. Podéis seguir cuando queráis.</p>
      <Button
        tone="gold"
        size="xl"
        icon="play"
        disabled={pending}
        onClick={() => void attempt(() => request('game:pause', { paused: false }))}
      >
        Continuar
      </Button>
      <small>Tu PIN para seguir desde otro móvil: {pin}</small>
    </div>
  );
}

/** Aviso de red. Espera un instante para no parpadear en microcortes. */
function Connection() {
  const connected = useNet((s) => s.connected);
  const seen = useNet((s) => s.seen);
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (connected) return setStage(0);
    const timers = [setTimeout(() => setStage(1), 700), setTimeout(() => setStage(2), 9000)];
    return () => timers.forEach(clearTimeout);
  }, [connected]);
  if (connected || stage === 0) return null;
  return (
    <div className="offline" role="status">
      <Icon name="wifi" size={26} />
      <span>
        <b>{seen ? 'Reconectando…' : 'Conectando…'}</b>
        {stage === 2 && ' Comprueba que usas la misma wifi que la tele y que el juego sigue abierto.'}
      </span>
    </div>
  );
}

function Toasts() {
  const list = useToasts((s) => s.list);
  const box = useRef<HTMLDivElement>(null);
  // Como «popover» se pinta por encima de las hojas abiertas; sin soporte, queda como capa fija.
  useEffect(() => {
    const el = box.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (list.length > 0) el.showPopover();
  }, [list]);
  return (
    <div className="toasts" role="status" popover="manual" ref={box}>
      {list.map((t) => (
        <p key={t.id} className={t.tone}>
          <Icon name={t.tone === 'ok' ? 'check' : 'alert'} /> {t.text}
        </p>
      ))}
    </div>
  );
}
