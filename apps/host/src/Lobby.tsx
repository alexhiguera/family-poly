import { MAPS } from '@fp/game-engine';
import { colorHex, euros, MAX_PLAYERS, MIN_PLAYERS, type RoomView } from '@fp/shared';
import { Avatar, Button, Icon, Modal, request } from '@fp/ui';
import { type CSSProperties, lazy, Suspense, useState } from 'react';
import { JoinCard } from './JoinCard.tsx';
import { ConfigForm, MapPicker } from './NewGame.tsx';
import { attempt, closeRoom, useNav } from './nav.ts';

const TokenShowcase = lazy(() => import('@fp/renderer-3d').then((m) => ({ default: m.TokenShowcase })));

export function Lobby({ room }: { room: RoomView }) {
  const spectator = useNav((s) => s.spectator);
  const [editing, setEditing] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const { seats, config } = room;
  const waiting = seats.filter((s) => !s.ready);
  const canStart = seats.length >= MIN_PLAYERS && waiting.length === 0;
  const rules = [
    config.rules.subastas && 'subastas',
    config.rules.bote && 'bote del Aparcamiento',
    config.rules.dobleSalida && 'Salida doble',
    !config.rules.construccionUniforme && 'construcción libre',
    !config.rules.alquilerEnCalabozo && 'sin alquileres desde el Calabozo',
  ].filter(Boolean);
  const showing = seats.find((s) => s.id === shown && s.token);

  return (
    <main className="lobby">
      <JoinCard code={room.code} />
      <section className="seats-panel">
        <header>
          <h1>{seats.length === 0 ? 'Esperando a la cuadrilla' : 'La cuadrilla'}</h1>
          <span>
            {seats.length} de {MAX_PLAYERS}
          </span>
        </header>
        <ul className="seats">
          {seats.map((s) => (
            <li
              key={s.id}
              className={`${s.ready ? 'ready' : ''} ${s.connected ? '' : 'away'}`}
              style={{ '--pc': colorHex(s.color) } as CSSProperties}
            >
              <button
                type="button"
                className="seat-face"
                disabled={!s.token}
                aria-label={`Ver la ficha de ${s.name}`}
                onClick={() => setShown(s.id)}
              >
                <Avatar player={s} size="4.6rem" />
              </button>
              <span>
                <b>{s.name}</b>
                <small>
                  {s.bot
                    ? 'Juega el ordenador'
                    : !s.connected
                      ? 'Sin conexión'
                      : s.ready
                        ? '¡Listo!'
                        : s.token
                          ? 'Casi listo…'
                          : 'Eligiendo ficha…'}
                </small>
              </span>
              {s.ready && <Icon name="check" size="1.8rem" />}
              {!spectator && (
                <Button
                  tone="ghost"
                  size="sm"
                  icon="close"
                  aria-label={`Quitar a ${s.name}`}
                  title={`Quitar a ${s.name}`}
                  onClick={() => void attempt(() => request('host:kick', { playerId: s.id }))}
                />
              )}
            </li>
          ))}
          {Array.from({ length: MAX_PLAYERS - seats.length }, (_, i) => (
            <li key={`libre-${i}`} className="free">
              <i />
              <span>Sitio libre</span>
              {i === 0 && !spectator && (
                <Button size="sm" icon="plus" onClick={() => void attempt(() => request('host:bot', {}))}>
                  Añadir bot
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div className="lobby-rules">
          <p>
            <b>{config.mode === 'largo' ? 'Partida larga' : 'Partida rápida'}</b> en {MAPS[config.map].name} ·{' '}
            {euros(config.initialCash)} para empezar ·{' '}
            {config.timeLimitMin ? `${config.timeLimitMin} minutos` : 'sin límite de tiempo'}
            {config.turnSeconds && ` · ${config.turnSeconds} s por decisión`}
            {config.initialProperties > 0 && ` · ${config.initialProperties} propiedades de salida`}
            {rules.length > 0 && ` · ${rules.join(', ')}`}
          </p>
          {!spectator && (
            <Button size="sm" icon="settings" onClick={() => setEditing(true)}>
              Cambiar
            </Button>
          )}
        </div>
        {!spectator && (
          <footer>
            <Button icon="back" size="lg" onClick={() => void closeRoom()}>
              Menú
            </Button>
            <Button
              tone="gold"
              size="xl"
              icon="play"
              disabled={!canStart}
              onClick={() => void attempt(() => request('host:start', {}))}
            >
              {seats.length < MIN_PLAYERS
                ? 'Faltan jugadores'
                : waiting.length > 0
                  ? `Falta ${waiting.map((s) => s.name).join(', ')}`
                  : '¡Empezar!'}
            </Button>
          </footer>
        )}
      </section>
      {editing && (
        <Modal title="Ajustes de la partida" wide onClose={() => setEditing(false)}>
          <MapPicker
            map={config.map}
            onChange={(map) => void attempt(() => request('host:config', { config: { ...config, map } }))}
          />
          <ConfigForm
            config={config}
            onChange={(next) => void attempt(() => request('host:config', { config: next }))}
          />
        </Modal>
      )}
      {showing?.token && (
        <Modal title={`La ficha de ${showing.name}`} onClose={() => setShown(null)}>
          <div className="showcase">
            <Suspense fallback={null}>
              <TokenShowcase token={showing.token} />
            </Suspense>
          </div>
          <p className="muted center">Arrastra para girarla y usa la rueda para acercarte.</p>
        </Modal>
      )}
    </main>
  );
}
