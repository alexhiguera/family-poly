import { colorHex, PLAYER_COLORS, type RequestData, type RoomView, TOKENS, tokenName } from '@fp/shared';
import { Avatar, Button, Icon, Modal, request, TokenImage } from '@fp/ui';
import { type CSSProperties, useState } from 'react';
import { attempt, usePending } from './feedback.ts';
import { exit, forget, useSession } from './session.ts';

export function Lobby({ room }: { room: RoomView }) {
  const seat = useSession((s) => s.seat!);
  const pending = usePending((s) => s.pending);
  const [editing, setEditing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const me = room.seats.find((s) => s.id === seat.playerId);
  const [name, setName] = useState(me?.name ?? '');
  if (!me) return null;
  const others = room.seats.filter((s) => s.id !== me.id);
  const missing = others.filter((s) => !s.ready);
  const update = (change: RequestData<'player:seat'>) => attempt(() => request('player:seat', change));

  const status = !me.ready
    ? me.token
      ? 'Pulsa «Listo» cuando quieras empezar.'
      : 'Elige tu ficha para jugar.'
    : others.length === 0
      ? 'Falta alguien más para poder empezar.'
      : missing.length > 0
        ? `Esperando a ${missing.map((s) => s.name).join(', ')}.`
        : '¡Todo listo! Empezad desde la tele.';

  return (
    <div className="lobby" style={{ '--pc': colorHex(me.color) } as CSSProperties}>
      <header className="lobby-head">
        <Avatar player={me} size={74} />
        <div>
          {editing ? (
            <form
              className="rename"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await update({ name: name.trim() })) setEditing(false);
              }}
            >
              <input
                aria-label="Tu nombre"
                value={name}
                onChange={(e) => setName(e.target.value.slice(0, 14))}
                // biome-ignore lint/a11y/noAutofocus: se abre al pulsar «cambiar nombre»
                autoFocus
              />
              <Button
                type="submit"
                tone="green"
                icon="check"
                aria-label="Guardar nombre"
                disabled={!name.trim() || pending}
              />
            </form>
          ) : (
            <button type="button" className="name-edit" onClick={() => setEditing(true)}>
              <h1>{me.name}</h1>
              <small>Cambiar nombre</small>
            </button>
          )}
          <p>{me.token ? tokenName(me.token) : 'Sin ficha todavía'}</p>
        </div>
        <Button tone="ghost" icon="close" aria-label="Salir de la sala" onClick={() => setLeaving(true)} />
      </header>

      <main className="lobby-body">
        <section>
          <h2>Tu ficha</h2>
          <ul className="token-grid">
            {TOKENS.map((t) => {
              const owner = others.find((s) => s.token === t.id);
              const mine = me.token === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    className={mine ? 'mine' : ''}
                    aria-pressed={mine}
                    disabled={!!owner || pending}
                    onClick={() => void update({ token: t.id })}
                  >
                    <TokenImage token={t.id} size="100%" />
                    <span>{owner ? owner.name : t.name}</span>
                    {owner && <Icon name="lock" size={18} />}
                    {mine && <Icon name="check" size={18} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2>Tu color</h2>
          <ul className="color-grid">
            {PLAYER_COLORS.map((c) => {
              const owner = others.find((s) => s.color === c.id);
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    style={{ '--c': c.hex } as CSSProperties}
                    aria-label={owner ? `${c.name}, elegido por ${owner.name}` : c.name}
                    aria-pressed={me.color === c.id}
                    disabled={!!owner || pending}
                    onClick={() => void update({ color: c.id })}
                  >
                    {me.color === c.id && <Icon name="check" size={26} />}
                    {owner && <Icon name="lock" size={20} />}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        <section>
          <h2>En la sala {room.code}</h2>
          <ul className="roster">
            {room.seats.map((s) => (
              <li key={s.id} className={s.connected ? '' : 'away'}>
                <Avatar player={s} size={40} />
                <b>{s.name}</b>
                <span className={s.ready ? 'ok' : ''}>
                  {s.bot ? 'Ordenador' : !s.connected ? 'Sin conexión' : s.ready ? 'Listo' : 'Eligiendo'}
                </span>
              </li>
            ))}
          </ul>
          <p className="pin-note">
            Tu PIN es <b>{seat.pin}</b>. Te servirá para seguir jugando desde otro móvil.
          </p>
        </section>
      </main>

      <footer className="dock">
        <p aria-live="polite">{status}</p>
        <Button
          tone={me.ready ? 'plain' : 'green'}
          size="xl"
          icon={me.ready ? 'back' : 'check'}
          disabled={!me.token || pending}
          onClick={() => void update({ ready: !me.ready })}
        >
          {me.ready ? 'Aún no' : 'Listo'}
        </Button>
      </footer>

      {leaving && (
        <Modal title="¿Salir de la sala?" onClose={() => setLeaving(false)}>
          <div className="stack">
            <p>
              Tu ficha quedará libre. Podrás volver a entrar con el código {room.code} mientras no haya
              empezado.
            </p>
            <Button
              tone="red"
              size="lg"
              onClick={async () => {
                if (!(await attempt(() => request('player:leave', {})))) return;
                forget(seat.gameId);
                exit();
              }}
            >
              Salir
            </Button>
            <Button size="lg" onClick={() => setLeaving(false)}>
              Quedarme
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
