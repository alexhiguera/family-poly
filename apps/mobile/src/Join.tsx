import type { PeekResult } from '@fp/shared';
import { Avatar, Button, Logo, request, useNet } from '@fp/ui';
import { type FormEvent, useEffect, useState } from 'react';
import { attempt, usePending } from './feedback.ts';
import { claim, codeFromUrl, join, returnTo, savedSeats, useSession } from './session.ts';

type Step =
  | { at: 'code' }
  | { at: 'name' }
  | { at: 'seat'; peek: PeekResult }
  | { at: 'pin'; peek: PeekResult; seat: string };

export function Join() {
  const [code, setCode] = useState(codeFromUrl);
  const [name, setName] = useState(() => savedSeats()[0]?.name ?? '');
  const [pin, setPin] = useState('');
  const [step, setStep] = useState<Step>({ at: 'code' });
  const pending = usePending((s) => s.pending);
  const connected = useNet((s) => s.connected);
  const notice = useSession((s) => s.notice);

  const look = (value: string) =>
    attempt(async () => {
      const peek = await request('player:peek', { code: value });
      setStep(peek.status === 'lobby' ? { at: 'name' } : { at: 'seat', peek });
    });

  // Al llegar desde el código QR se pasa directamente al nombre.
  useEffect(() => {
    if (connected && code.length === 4 && step.at === 'code' && !notice) void look(code);
  }, [connected]);

  const submit = (fn: () => void) => (e: FormEvent) => {
    e.preventDefault();
    fn();
  };
  const seats = savedSeats().slice(0, 3);
  const back = (to: Step) => (
    <Button tone="ghost" icon="back" className="back" onClick={() => setStep(to)}>
      Atrás
    </Button>
  );

  return (
    <main className="join">
      <Logo />
      <section className="panel" key={step.at}>
        {notice && step.at === 'code' && <p className="notice">{notice}</p>}
        {step.at === 'code' && (
          <form onSubmit={submit(() => void look(code))}>
            <h1>Únete a la partida</h1>
            <label htmlFor="code">Código que aparece en la tele</label>
            <input
              id="code"
              className="code-input"
              value={code}
              onChange={(e) =>
                setCode(
                  e.target.value
                    .replace(/[^a-z]/gi, '')
                    .toUpperCase()
                    .slice(0, 4),
                )
              }
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              inputMode="text"
              placeholder="····"
            />
            <Button type="submit" tone="gold" size="lg" disabled={code.length !== 4 || pending || !connected}>
              Continuar
            </Button>
          </form>
        )}
        {step.at === 'name' && (
          <form onSubmit={submit(() => void attempt(() => join(code, name.trim())))}>
            <h1>¿Cómo te llamas?</h1>
            <label htmlFor="name">
              Partida <b>{code}</b>
            </label>
            <input
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 14))}
              placeholder="Tu nombre"
              autoComplete="given-name"
              enterKeyHint="go"
            />
            <Button type="submit" tone="gold" size="lg" disabled={!name.trim() || pending || !connected}>
              Entrar a jugar
            </Button>
            {back({ at: 'code' })}
          </form>
        )}
        {step.at === 'seat' && (
          <div className="stack">
            <h1>La partida ya ha empezado</h1>
            <p>Si juegas en ella desde otro móvil, elige quién eres para recuperar tu sitio.</p>
            <ul className="seat-list">
              {step.peek.seats
                .filter((s) => !s.bot)
                .map((s) => (
                  <li key={s.id}>
                    <button type="button" onClick={() => setStep({ at: 'pin', peek: step.peek, seat: s.id })}>
                      <Avatar player={s} size={48} />
                      <b>{s.name}</b>
                      <small>{s.connected ? 'Conectado' : 'Sin conexión'}</small>
                    </button>
                  </li>
                ))}
            </ul>
            {back({ at: 'code' })}
          </div>
        )}
        {step.at === 'pin' && (
          <form
            onSubmit={submit(() => {
              const seat = step.peek.seats.find((s) => s.id === step.seat)!;
              void attempt(() => claim(code, seat.id, pin, seat.name)).then((ok) => ok || setPin(''));
            })}
          >
            <h1>Tu PIN de 4 cifras</h1>
            <label htmlFor="pin">Está en tu otro móvil y en el menú de la tele</label>
            <input
              id="pin"
              className="code-input"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              inputMode="numeric"
              autoComplete="off"
              placeholder="····"
            />
            <Button type="submit" tone="gold" size="lg" disabled={pin.length !== 4 || pending || !connected}>
              Recuperar mi sitio
            </Button>
            {back({ at: 'seat', peek: step.peek })}
          </form>
        )}
      </section>
      {step.at === 'code' && seats.length > 0 && (
        <section className="panel saved">
          <h2>Tus partidas en este móvil</h2>
          {seats.map((s) => (
            <Button
              key={s.gameId}
              icon="play"
              disabled={pending || !connected}
              onClick={() => void attempt(() => returnTo(s))}
            >
              {s.name} · {s.code}
            </Button>
          ))}
        </section>
      )}
    </main>
  );
}
