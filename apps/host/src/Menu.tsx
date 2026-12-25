import { MAPS } from '@fp/game-engine';
import { duration, type GameSummary } from '@fp/shared';
import { Avatar, Button, type IconName, Logo, request } from '@fp/ui';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { Credits, HowTo } from './Help.tsx';
import { NewGame } from './NewGame.tsx';
import { attempt, enterRoom, go, notify, type Screen, useNav } from './nav.ts';
import { SettingsForm } from './SettingsForm.tsx';

export function Menu() {
  const screen = useNav((s) => s.screen);
  const info = useNav((s) => s.info);
  if (info && !info.isHost) return <NotHost />;
  switch (screen) {
    case 'nueva':
      return (
        <Sheet title="Nueva partida">
          <NewGame />
        </Sheet>
      );
    case 'guardadas':
      return (
        <Sheet title="Continuar partida">
          <Saves />
        </Sheet>
      );
    case 'ayuda':
      return (
        <Sheet title="Cómo jugar">
          <HowTo />
        </Sheet>
      );
    case 'ajustes':
      return (
        <Sheet title="Ajustes">
          <SettingsForm />
        </Sheet>
      );
    case 'creditos':
      return (
        <Sheet title="Créditos">
          <Credits />
        </Sheet>
      );
    case 'adios':
      return (
        <main className="menu bye">
          <Logo />
          <h1>¡Agur!</h1>
          <p>Todo queda guardado. Ya puedes cerrar esta ventana y la del servidor.</p>
          <Button tone="gold" size="lg" icon="back" onClick={() => go('menu')}>
            Volver al menú
          </Button>
        </main>
      );
    default:
      return <Main />;
  }
}

const ITEMS: { screen: Screen; label: string; icon: IconName }[] = [
  { screen: 'ayuda', label: 'Cómo jugar', icon: 'book' },
  { screen: 'ajustes', label: 'Ajustes', icon: 'settings' },
  { screen: 'creditos', label: 'Créditos', icon: 'heart' },
];

function Main() {
  const info = useNav((s) => s.info);
  const [saved, setSaved] = useState(0);
  useEffect(() => {
    void request('host:list', {}).then(
      ({ games }) => setSaved(games.filter((g) => g.status !== 'finished').length),
      () => undefined,
    );
  }, []);
  return (
    <main className="menu">
      <Logo />
      <nav aria-label="Menú principal">
        <Button tone="gold" size="xl" icon="play" onClick={() => go('nueva')}>
          Nueva partida
        </Button>
        <Button size="lg" icon="save" onClick={() => go('guardadas')}>
          Continuar partida{saved > 0 && <em className="count">{saved}</em>}
        </Button>
        {ITEMS.map((i) => (
          <Button key={i.screen} size="lg" icon={i.icon} onClick={() => go(i.screen)}>
            {i.label}
          </Button>
        ))}
        <Button
          size="lg"
          icon="power"
          onClick={() => {
            window.close();
            go('adios');
          }}
        >
          Salir
        </Button>
      </nav>
      <footer>De 2 a 6 personas · Los móviles son los mandos{info && <span> · v{info.version}</span>}</footer>
    </main>
  );
}

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && go('menu');
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  return (
    <main className="sheet">
      <header>
        <Button icon="back" onClick={() => go('menu')}>
          Menú
        </Button>
        <h1>{title}</h1>
      </header>
      <div className="sheet-body">{children}</div>
    </main>
  );
}

const STATUS = { lobby: 'En la sala', playing: 'En juego', finished: 'Terminada' } as const;

function Saves() {
  const [games, setGames] = useState<GameSummary[] | null>(null);
  const [doomed, setDoomed] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    const list = await attempt(() => request('host:list', {}));
    setGames(list?.games ?? []);
  }, []);
  useEffect(() => void refresh(), [refresh]);

  const exportGame = async (gameId: string) => {
    const file = await attempt(() => request('host:export', { gameId }));
    if (!file) return;
    const url = URL.createObjectURL(new Blob([file.data], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: file.filename });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const importGame = async (file: File | undefined) => {
    if (!file) return;
    const data = await file.text();
    if (await attempt(() => request('host:import', { data }))) {
      notify('Partida importada.');
      void refresh();
    }
  };

  return (
    <>
      <div className="row between">
        <p className="muted">
          Cada jugada se guarda sola. Al abrir una partida, quedará en pausa hasta que volváis.
        </p>
        <label className="btn btn-plain btn-md file">
          Importar una copia
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              void importGame(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {games?.length === 0 && (
        <div className="empty">
          <p>Todavía no hay partidas guardadas.</p>
          <Button tone="gold" icon="play" onClick={() => go('nueva')}>
            Empezar una
          </Button>
        </div>
      )}
      <ul className="saves">
        {games?.map((g) => (
          <li key={g.id}>
            <span className="faces">
              {g.players.map((p, i) => (
                <Avatar key={i} player={p} size="2.6rem" />
              ))}
              {g.players.length === 0 && <small>Sin jugadores aún</small>}
            </span>
            <span className="save-info">
              <b>{g.players.map((p) => p.name).join(', ') || `Sala ${g.code}`}</b>
              <small>
                {STATUS[g.status]}
                {g.winner && `: ganó ${g.winner}`} · {MAPS[g.map].name} ·{' '}
                {g.mode === 'largo' ? 'Partida larga' : 'Partida rápida'}
                {g.round > 0 && ` · ronda ${g.round}`} · {duration(g.elapsedMs)} jugados ·{' '}
                {new Date(g.updatedAt).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}
              </small>
            </span>
            {doomed === g.id ? (
              <span className="row">
                <b>¿Borrarla para siempre?</b>
                <Button
                  tone="red"
                  onClick={async () => {
                    await attempt(() => request('host:delete', { gameId: g.id }));
                    setDoomed(null);
                    void refresh();
                  }}
                >
                  Borrar
                </Button>
                <Button onClick={() => setDoomed(null)}>No</Button>
              </span>
            ) : (
              <span className="row">
                <Button
                  tone="gold"
                  icon="play"
                  onClick={() => void enterRoom(() => request('host:open', { gameId: g.id }))}
                >
                  {g.status === 'finished' ? 'Ver final' : 'Continuar'}
                </Button>
                <Button
                  tone="ghost"
                  icon="download"
                  aria-label="Exportar copia"
                  title="Exportar copia"
                  onClick={() => void exportGame(g.id)}
                />
                <Button
                  tone="ghost"
                  icon="trash"
                  aria-label="Borrar partida"
                  title="Borrar partida"
                  onClick={() => setDoomed(g.id)}
                />
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Alguien ha abierto la dirección del televisor desde otro equipo. */
function NotHost() {
  const [code, setCode] = useState('');
  return (
    <main className="menu bye">
      <Logo />
      <h1>¿Mando o pantalla?</h1>
      <p>Escribe el código de cuatro letras que aparece en el televisor.</p>
      <input
        className="code-input"
        value={code}
        maxLength={4}
        aria-label="Código de la partida"
        autoCapitalize="characters"
        onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
      />
      <div className="row">
        <Button tone="gold" size="lg" icon="phone" onClick={() => location.assign(`/m/${code}`)}>
          Usar como mando
        </Button>
        <Button
          size="lg"
          icon="square"
          disabled={code.length !== 4}
          onClick={() => location.assign(`/pantalla/${code}`)}
        >
          Ver el tablero
        </Button>
      </div>
    </main>
  );
}
