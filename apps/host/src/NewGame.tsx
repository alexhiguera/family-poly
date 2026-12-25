import { type GameConfig, LONG_GAME, MAP_IDS, MAPS, type MapId, quickGame } from '@fp/game-engine';
import { euros } from '@fp/shared';
import { Button, request } from '@fp/ui';
import { type ReactNode, useState } from 'react';
import { enterRoom } from './nav.ts';

type Preset = 'largo' | 30 | 45 | 60;
const PRESETS: { id: Preset; title: string; text: string }[] = [
  { id: 'largo', title: 'Partida larga', text: 'Sin reloj. Gana quien quede en pie.' },
  { id: 30, title: 'Rápida · 30 min', text: '3 propiedades de salida. Gana el mayor patrimonio.' },
  { id: 45, title: 'Rápida · 45 min', text: '2 propiedades de salida. Gana el mayor patrimonio.' },
  { id: 60, title: 'Rápida · 60 min', text: '2 propiedades de salida. Gana el mayor patrimonio.' },
];

export function NewGame() {
  const [preset, setPreset] = useState<Preset>('largo');
  const [config, setConfig] = useState<GameConfig>(LONG_GAME);
  return (
    <div className="new-game">
      <MapPicker map={config.map} onChange={(map) => setConfig({ ...config, map })} />
      <div className="presets" role="radiogroup" aria-label="Tipo de partida">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={preset === p.id}
            onClick={() => {
              setPreset(p.id);
              setConfig({ ...(p.id === 'largo' ? LONG_GAME : quickGame(p.id)), map: config.map });
            }}
          >
            <b>{p.title}</b>
            <span>{p.text}</span>
          </button>
        ))}
      </div>
      <ConfigForm config={config} onChange={setConfig} />
      <Button
        tone="gold"
        size="xl"
        icon="play"
        onClick={() => void enterRoom(() => request('host:create', { config }))}
      >
        Crear la sala
      </Button>
    </div>
  );
}

/** Elige la ciudad del tablero por su miniatura. Las reglas y los precios son los mismos en todas. */
export function MapPicker({ map, onChange }: { map: MapId; onChange: (map: MapId) => void }) {
  return (
    <div className="presets maps" role="radiogroup" aria-label="Ciudad del tablero">
      {MAP_IDS.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={map === id} onClick={() => onChange(id)}>
          <img src={`/thumbs/maps/${id}.webp`} alt="" width={640} height={480} />
          <b>{MAPS[id].name}</b>
        </button>
      ))}
    </div>
  );
}

export function ConfigForm({ config, onChange }: { config: GameConfig; onChange: (c: GameConfig) => void }) {
  const set = (patch: Partial<GameConfig>) => onChange({ ...config, ...patch });
  const rule = (key: keyof GameConfig['rules']) => ({
    checked: config.rules[key],
    onChange: (value: boolean) => set({ rules: { ...config.rules, [key]: value } }),
  });
  return (
    <div className="config">
      <section>
        <h2>Lo básico</h2>
        <Choice
          label="Dinero inicial"
          value={config.initialCash}
          options={[1000, 1500, 2000, 2500].map((v) => [v, euros(v)])}
          onChange={(initialCash) => set({ initialCash })}
        />
        <Choice
          label="Duración máxima"
          value={config.timeLimitMin}
          options={[
            [null, 'Sin límite'],
            [30, '30 min'],
            [45, '45 min'],
            [60, '1 h'],
            [90, '1 h 30'],
            [120, '2 h'],
          ]}
          onChange={(timeLimitMin) => set({ timeLimitMin })}
        />
        <Choice
          label="Tiempo por decisión"
          value={config.turnSeconds}
          options={[
            [null, 'Sin prisa'],
            [30, '30 s'],
            [45, '45 s'],
            [60, '60 s'],
            [120, '2 min'],
          ]}
          onChange={(turnSeconds) => set({ turnSeconds })}
        />
        <Choice
          label="Cada puja"
          value={config.auctionSeconds}
          options={[8, 10, 15, 25].map((v) => [v, `${v} s`])}
          onChange={(auctionSeconds) => set({ auctionSeconds })}
        />
        <Choice
          label="Propiedades de salida"
          value={config.initialProperties}
          options={[0, 1, 2, 3, 4].map((v) => [v, v === 0 ? 'Ninguna' : String(v)])}
          onChange={(initialProperties) => set({ initialProperties })}
        />
        <Choice
          label="Termina cuando"
          value={config.victory}
          options={[
            ['ultimo', 'Solo quede uno'],
            ['primera-bancarrota', 'Caiga el primero'],
          ]}
          onChange={(victory) => set({ victory })}
        />
      </section>
      <section>
        <h2>Reglas opcionales</h2>
        <Toggle title="Subastas" {...rule('subastas')}>
          Si alguien no compra una propiedad libre, todos pueden pujar por ella.
        </Toggle>
        <Toggle title="Bote del Aparcamiento" {...rule('bote')}>
          Impuestos, multas y pagos de cartas a la Banca se acumulan; se los lleva quien caiga en el
          Aparcamiento.
        </Toggle>
        <Toggle title="Salida doble" {...rule('dobleSalida')}>
          Caer justo en la Salida paga 400 € en lugar de 200 €.
        </Toggle>
        <Toggle title="Construcción uniforme" {...rule('construccionUniforme')}>
          Las casas se reparten por igual entre las calles del grupo.
        </Toggle>
        <Toggle title="Alquileres desde el Calabozo" {...rule('alquilerEnCalabozo')}>
          Quien está encerrado sigue cobrando sus alquileres.
        </Toggle>
      </section>
    </div>
  );
}

export function Choice<T extends string | number | null>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (v: T) => void;
}) {
  return (
    <div className="field">
      <span>{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button
            key={String(v)}
            type="button"
            role="radio"
            aria-checked={v === value}
            onClick={() => onChange(v)}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Toggle({
  title,
  checked,
  onChange,
  children,
}: {
  title: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden />
      <span>
        <b>{title}</b>
        {children && <small>{children}</small>}
      </span>
    </label>
  );
}
