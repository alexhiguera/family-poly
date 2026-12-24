import type { Volumes } from '@fp/audio';
import type { CSSProperties } from 'react';
import { Choice, Toggle } from './NewGame.tsx';
import { change, useSettings } from './settings.ts';

const VOLUMES: [keyof Volumes, string][] = [
  ['general', 'General'],
  ['musica', 'Música'],
  ['efectos', 'Efectos'],
  ['ambiente', 'Ambiente'],
];

export function SettingsForm() {
  const s = useSettings();
  return (
    <div className="config">
      <section>
        <h2>Imagen</h2>
        <Choice
          label="Tablero"
          value={s.view}
          options={[
            ['3d', 'En 3D'],
            ['2d', 'En 2D'],
          ]}
          onChange={(view) => change({ view })}
        />
        <Choice
          label="Calidad 3D"
          value={s.quality}
          options={[
            ['bajo', 'Baja'],
            ['medio', 'Media'],
            ['alto', 'Alta'],
            ['ultra', 'Ultra'],
          ]}
          onChange={(quality) => change({ quality })}
        />
        <Choice
          label="Cámara"
          value={s.camera}
          options={[
            ['auto', 'De cine'],
            ['fija', 'Fija'],
            ['isometrica', 'Isométrica'],
            ['cenital', 'Desde arriba'],
            ['libre', 'Libre (ratón)'],
          ]}
          onChange={(camera) => change({ camera })}
        />
        <Choice
          label="Momento del día"
          value={s.time}
          options={[
            ['dia', 'Mediodía'],
            ['atardecer', 'Atardecer'],
            ['noche', 'Noche'],
          ]}
          onChange={(time) => change({ time })}
        />
        <Choice
          label="Navidad"
          value={s.christmas}
          options={[
            ['auto', 'En sus fechas'],
            ['si', 'Siempre'],
            ['no', 'Nunca'],
          ]}
          onChange={(christmas) => change({ christmas })}
        />
        <Toggle
          title="Ajustar la calidad sola"
          checked={s.autoQuality}
          onChange={(autoQuality) => change({ autoQuality })}
        >
          Baja un punto si el equipo no llega a moverse con fluidez.
        </Toggle>
        <Toggle title="Movimiento tranquilo" checked={s.calm} onChange={(calm) => change({ calm })}>
          Cámara quieta y menos animaciones de adorno.
        </Toggle>
      </section>
      <section>
        <h2>Sonido</h2>
        {VOLUMES.map(([id, label]) => (
          <label key={id} className="slider">
            <span>{label}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(s.volumes[id] * 100)}
              style={{ '--at': `${s.volumes[id] * 100}%` } as CSSProperties}
              onChange={(e) => change({ volumes: { ...s.volumes, [id]: Number(e.target.value) / 100 } })}
            />
            <output>{Math.round(s.volumes[id] * 100)}</output>
          </label>
        ))}
        <Toggle title="Silencio" checked={s.muted} onChange={(muted) => change({ muted })}>
          Apaga todo el sonido del televisor.
        </Toggle>
        <h2>Atajos de teclado</h2>
        <p className="keys">
          {[
            ['F', 'pantalla completa'],
            ['V', '2D o 3D'],
            ['M', 'silencio'],
            ['P', 'pausa'],
          ].map(([key, what]) => (
            <span key={key}>
              <kbd>{key}</kbd> {what}
            </span>
          ))}
        </p>
      </section>
    </div>
  );
}
