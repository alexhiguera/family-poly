import { type GameConfig, GO_SALARY, JAIL_FINE } from '@fp/game-engine';
import { duration, euros } from '@fp/shared';
import { Button, Modal, request, useElapsed, useNet } from '@fp/ui';
import { useState } from 'react';
import { attempt, changeSettings, play, useSettings } from './feedback.ts';
import { Standings } from './Play.tsx';
import { exit, useSession } from './session.ts';
import { useMyGame } from './useGame.ts';

type View = 'menu' | 'ranking' | 'reglas' | 'abandonar';
const TITLES: Record<View, string> = {
  menu: 'Menú',
  ranking: 'Clasificación',
  reglas: 'Reglas rápidas',
  abandonar: '¿Abandonar la partida?',
};

export function Menu({ onClose }: { onClose: () => void }) {
  const [view, setView] = useState<View>('menu');
  const { game, me, free } = useMyGame();
  const pin = useSession((s) => s.seat!.pin);
  const { sound, vibration } = useSettings();
  const elapsed = useElapsed();
  const limit = game.config.timeLimitMin;
  const code = useNet((s) => s.room?.code);
  const canVibrate = 'vibrate' in navigator;
  return (
    <Modal title={TITLES[view]} onClose={view === 'menu' ? onClose : () => setView('menu')}>
      <div className="stack">
        {view === 'menu' && (
          <>
            <p className="facts">
              <span>
                Ronda <b>{game.turn.round}</b>
              </span>
              <span>
                {limit === null ? 'Tiempo' : 'Quedan'}{' '}
                <b>{duration(limit === null ? elapsed : limit * 60_000 - elapsed)}</b>
              </span>
              <span>
                Sala <b>{code}</b>
              </span>
              <span>
                Tu PIN <b>{pin}</b>
              </span>
            </p>
            <Button size="lg" icon="trophy" onClick={() => setView('ranking')}>
              Clasificación
            </Button>
            <Button size="lg" icon="book" onClick={() => setView('reglas')}>
              Reglas rápidas
            </Button>
            <Button
              size="lg"
              icon="pause"
              onClick={async () => {
                if (await attempt(() => request('game:pause', { paused: true }))) onClose();
              }}
            >
              Pausar para todos
            </Button>
            <div className={canVibrate ? 'pair' : 'stack'}>
              <Button
                size="lg"
                icon={sound ? 'volume' : 'mute'}
                aria-pressed={sound}
                onClick={() => changeSettings({ sound: !sound })}
              >
                {sound ? 'Con sonido' : 'Sin sonido'}
              </Button>
              {canVibrate && (
                <Button
                  size="lg"
                  icon="phone"
                  aria-pressed={vibration}
                  onClick={() => changeSettings({ vibration: !vibration })}
                >
                  {vibration ? 'Vibra' : 'No vibra'}
                </Button>
              )}
            </div>
            {!me.bankrupt && (
              <Button tone="red" size="lg" icon="flag" onClick={() => setView('abandonar')}>
                Abandonar la partida
              </Button>
            )}
            {me.bankrupt && (
              <Button size="lg" icon="home" onClick={() => exit()}>
                Salir
              </Button>
            )}
          </>
        )}
        {view === 'ranking' && (
          <>
            <p>Patrimonio: dinero, propiedades y edificios. Lo hipotecado cuenta la mitad.</p>
            <Standings game={game} me={me} worth />
          </>
        )}
        {view === 'reglas' && <Rules config={game.config} />}
        {view === 'abandonar' && (
          <>
            <p>
              Lo perderás todo y no podrás volver a jugar en esta partida. Si solo necesitas un descanso,
              puedes pausarla.
            </p>
            <Button
              tone="red"
              size="lg"
              disabled={!free}
              onClick={async () => {
                if (await play({ type: 'resign' })) onClose();
              }}
            >
              Sí, abandonar
            </Button>
            <Button size="lg" onClick={() => setView('menu')}>
              Seguir jugando
            </Button>
          </>
        )}
        {view !== 'menu' && view !== 'abandonar' && (
          <Button size="lg" icon="back" onClick={() => setView('menu')}>
            Volver al menú
          </Button>
        )}
      </div>
    </Modal>
  );
}

function Rules({ config }: { config: GameConfig }) {
  const { rules } = config;
  const list = [
    config.timeLimitMin
      ? `Gana quien tenga más patrimonio cuando pasen ${config.timeLimitMin} minutos.`
      : config.victory === 'ultimo'
        ? 'Gana la última persona que quede sin arruinarse.'
        : 'La partida acaba con la primera bancarrota y gana el mayor patrimonio.',
    `Cobras ${euros(GO_SALARY)} al pasar por la Salida${rules.dobleSalida ? ', y el doble si caes justo en ella' : ''}.`,
    'Con dobles vuelves a tirar. Con tres dobles seguidos, al Calabozo.',
    rules.subastas
      ? 'Si no compras la propiedad en la que caes, sale a subasta y puede pujar todo el mundo.'
      : 'Si no compras la propiedad en la que caes, se queda libre.',
    'Con un grupo de color completo cobras el doble y puedes construir en cualquier momento.',
    rules.construccionUniforme
      ? 'Las casas se reparten por igual en el grupo. Tras cuatro casas llega el hotel.'
      : 'Puedes construir en el orden que quieras. Tras cuatro casas llega el hotel.',
    'Los edificios se venden a mitad de precio. Hipotecar da la mitad del valor; levantar la hipoteca cuesta un 10 % más.',
    `Sales del Calabozo con dobles, con una carta o pagando ${euros(JAIL_FINE)}.`,
    rules.alquilerEnCalabozo
      ? 'Desde el Calabozo sigues cobrando alquileres.'
      : 'En el Calabozo no cobras alquileres.',
    ...(rules.bote ? ['Impuestos y multas van al bote: se lo lleva quien cae en el Aparcamiento.'] : []),
  ];
  return (
    <ul className="rules">
      {list.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  );
}
