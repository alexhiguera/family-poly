import {
  type Dice,
  GROUPS,
  isOwnable,
  mortgageInterest,
  mortgageValue,
  type OwnableTile,
  type Player,
  type PublicState,
  placeAt,
  STATION_RENTS,
  tileAt,
} from '@fp/game-engine';
import { colorHex, euros, number, tokenName } from '@fp/shared';
import {
  type ButtonHTMLAttributes,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useCountdown, useCountUp } from './hooks.ts';
import { Icon, type IconName } from './Icon.tsx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'gold' | 'red' | 'green' | 'plain' | 'ghost';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  icon?: IconName;
}
export function Button({
  tone = 'plain',
  size = 'md',
  icon,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button type="button" className={`btn btn-${tone} btn-${size} ${className}`} {...rest}>
      {icon && <Icon name={icon} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function TokenImage({ token, size = 48 }: { token: string | null; size?: number | string }) {
  if (!token) return <span className="token-empty" style={{ width: size, height: size }} />;
  return (
    <img
      className="token-img"
      src={`/thumbs/tokens/${token}.webp`}
      alt={tokenName(token)}
      style={{ width: size, height: size }}
      draggable={false}
    />
  );
}

/** Retrato del jugador: su ficha sobre un disco de su color. */
export function Avatar({
  player,
  size = 56,
}: {
  player: { token: string | null; color: string; name: string };
  size?: number | string;
}) {
  return (
    <span
      className="avatar"
      style={{ '--pc': colorHex(player.color), width: size, height: size } as CSSProperties}
    >
      <TokenImage token={player.token} size="100%" />
    </span>
  );
}

export function Money({ value, className = '' }: { value: number; className?: string }) {
  const shown = useCountUp(value);
  const direction = shown < value ? 'up' : shown > value ? 'down' : '';
  return (
    <span className={`money ${direction} ${className}`}>
      {number(shown)}
      <small>€</small>
    </span>
  );
}

/** Color del conjunto al que pertenece una propiedad. */
export function tileColor(id: number): string {
  const t = tileAt(id);
  if (t.kind === 'street') return GROUPS[t.group].color;
  if (t.kind === 'station') return '#31424a';
  return '#8fa9b3';
}

/** Variables de color de un conjunto: fondo y una tinta que se lea encima. */
export function groupVars(id: number): CSSProperties {
  const color = tileColor(id);
  const [r, g, b] = [1, 3, 5].map((i) => (Number.parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  const light = 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.33;
  return {
    '--gc': color,
    '--gi': light ? 'var(--tinta)' : '#fff',
    '--gs': light ? 'none' : '0 1px 3px rgb(0 0 0 / 0.55)',
  } as CSSProperties;
}

export function tileIcon(id: number): IconName {
  const t = tileAt(id);
  switch (t.kind) {
    case 'street':
      return 'house';
    case 'station':
      return 'train';
    case 'utility':
      return id === 12 ? 'bolt' : 'drop';
    case 'tax':
      return 'coin';
    case 'card':
      return 'card';
    case 'parking':
      return 'parking';
    case 'jail':
    case 'gotojail':
      return 'lock';
    case 'go':
      return 'flag';
  }
}

export function Buildings({ level }: { level: number }) {
  if (level === 0) return null;
  return (
    <span className="buildings" role="img" aria-label={level === 5 ? 'Un hotel' : `${level} casas`}>
      {level === 5 ? (
        <i className="b-hotel" />
      ) : (
        Array.from({ length: level }, (_, i) => <i key={i} className="b-house" />)
      )}
    </span>
  );
}

function rentRows(t: OwnableTile): [string, string][] {
  if (t.kind === 'street')
    return [
      ['Alquiler', euros(t.rents[0])],
      ['Con el grupo completo', euros(t.rents[0] * 2)],
      ...[1, 2, 3, 4].map((n): [string, string] => [
        n === 1 ? 'Con 1 casa' : `Con ${n} casas`,
        euros(t.rents[n as 1 | 2 | 3 | 4]),
      ]),
      ['Con hotel', euros(t.rents[5])],
    ];
  if (t.kind === 'station')
    return STATION_RENTS.map((r, i) => [i === 0 ? 'Con 1 transporte' : `Con ${i + 1} transportes`, euros(r)]);
  return [
    ['Con 1 servicio', '4 × dados'],
    ['Con los 2 servicios', '10 × dados'],
  ];
}

/** Escritura de una propiedad. `game` añade dueño y edificios actuales. */
export function DeedCard({ tile, game, compact }: { tile: number; game: PublicState; compact?: boolean }) {
  const t = tileAt(tile);
  if (!isOwnable(t)) return null;
  const place = placeAt(game.config.map, tile);
  const deed = game.deeds[tile];
  const owner = game.players.find((p) => p.id === deed?.owner);
  const active = deed?.owner && t.kind === 'street' && deed.level > 0 ? deed.level + 1 : -1;
  return (
    <article className={`deed ${deed?.mortgaged ? 'is-mortgaged' : ''}`} style={groupVars(tile)}>
      <header>
        <small>
          {t.kind === 'street'
            ? `Grupo ${GROUPS[t.group].name}`
            : t.kind === 'station'
              ? 'Transporte'
              : 'Servicio'}
        </small>
        <h3>{place.name}</h3>
      </header>
      {!compact && <p className="deed-blurb">{place.blurb}</p>}
      <dl>
        {rentRows(t).map(([label, value], i) => (
          <div key={label} className={i === active ? 'on' : ''}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <footer>
        <span>
          Precio <b>{euros(t.price)}</b>
        </span>
        {t.kind === 'street' && (
          <span>
            Cada edificio <b>{euros(t.houseCost)}</b>
          </span>
        )}
        <span>
          Hipoteca <b>{euros(mortgageValue(t))}</b>
        </span>
        {deed?.mortgaged && (
          <span>
            Levantarla <b>{euros(mortgageValue(t) + mortgageInterest(t))}</b>
          </span>
        )}
      </footer>
      {owner && (
        <div className="deed-owner" style={{ '--pc': colorHex(owner.color) } as CSSProperties}>
          <TokenImage token={owner.token} size={26} /> {owner.name}
          <Buildings level={deed?.level ?? 0} />
        </div>
      )}
      {deed?.mortgaged && <strong className="deed-stamp">Hipotecada</strong>}
    </article>
  );
}

/** Puntos de color con las propiedades de un jugador agrupadas. */
export function GroupPips({ game, player }: { game: PublicState; player: Player }) {
  const sets: { key: string; color: string; tiles: readonly number[] }[] = [
    ...Object.entries(GROUPS).map(([key, g]) => ({ key, color: g.color, tiles: g.tiles })),
    { key: 'station', color: '#c9d6da', tiles: [5, 15, 25, 35] },
    { key: 'utility', color: '#8fa9b3', tiles: [12, 28] },
  ];
  return (
    <span className="pips" aria-hidden>
      {sets.map(({ key, color, tiles }) => {
        const mine = tiles.filter((t) => game.deeds[t]?.owner === player.id);
        return (
          <i
            key={key}
            className={mine.length === tiles.length ? 'full' : ''}
            style={{ '--gc': color } as CSSProperties}
          >
            {tiles.map((t) => (
              <b key={t} className={mine.includes(t) ? (game.deeds[t]?.mortgaged ? 'on half' : 'on') : ''} />
            ))}
          </i>
        );
      })}
    </span>
  );
}

/** Rotación que deja cada valor mirando al frente. */
const FACE_ROTATION: Record<number, [number, number]> = {
  1: [0, 0],
  2: [-90, 0],
  3: [0, -90],
  4: [0, 90],
  5: [90, 0],
  6: [0, 180],
};
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};
const FACES = [1, 2, 3, 4, 5, 6] as const;

function Face({ value }: { value: number }) {
  return (
    <span className={`die-face f${value}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <i key={i} className={PIPS[value]!.includes(i) ? 'pip' : ''} />
      ))}
    </span>
  );
}

/**
 * Dado 3D en CSS. Con `rollMs` gira y se posa en `value`; el valor siempre viene del servidor.
 * En reposo se dibuja solo su cara: así se lee igual en navegadores sin aceleración 3D.
 */
export function CssDie({
  value,
  rollMs,
  index = 0,
}: {
  value: number;
  rollMs?: number | undefined;
  index?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [rx, ry] = FACE_ROTATION[value]!;
  const [rolling, setRolling] = useState(Boolean(rollMs));
  useEffect(() => {
    if (!rollMs || !ref.current) return setRolling(false);
    setRolling(true);
    const turnsX = 3 + index;
    const turnsY = 4 - index;
    const settle = rollMs * 0.78;
    const animation = ref.current.animate(
      [
        { transform: `translateY(-10%) rotateX(${rx - 360 * turnsX}deg) rotateY(${ry + 360 * turnsY}deg)` },
        {
          transform: `translateY(-95%) rotateX(${rx - 250 * turnsX}deg) rotateY(${ry + 250 * turnsY}deg)`,
          offset: 0.25,
        },
        {
          transform: `translateY(0) rotateX(${rx - 130 * turnsX}deg) rotateY(${ry + 130 * turnsY}deg)`,
          offset: 0.5,
        },
        { transform: `translateY(-34%) rotateX(${rx - 50}deg) rotateY(${ry + 60}deg)`, offset: 0.72 },
        { transform: `translateY(0) rotateX(${rx - 6}deg) rotateY(${ry + 8}deg)`, offset: 0.9 },
        { transform: `translateY(0) rotateX(${rx}deg) rotateY(${ry}deg)` },
      ],
      { duration: settle, easing: 'cubic-bezier(.25,.6,.35,1)' },
    );
    animation.onfinish = () => setRolling(false);
    return () => animation.cancel();
  }, [rollMs, rx, ry, index]);
  return (
    <span className="die" role="img" aria-label={`Dado: ${value}`}>
      {rolling ? (
        <span className="die-cube" ref={ref} style={{ transform: `rotateX(${rx}deg) rotateY(${ry}deg)` }}>
          {FACES.map((face) => (
            <Face key={face} value={face} />
          ))}
        </span>
      ) : (
        <span className="die-rest">
          <Face value={value} />
        </span>
      )}
    </span>
  );
}

export function DicePair({
  dice,
  rollMs,
  rollKey,
}: {
  dice: Dice;
  rollMs?: number | undefined;
  rollKey?: number;
}) {
  return (
    <span className="dice-pair">
      {dice.map((value, i) => (
        <CssDie key={`${rollKey ?? 0}-${i}`} value={value} rollMs={rollMs} index={i} />
      ))}
    </span>
  );
}

/** Cuenta atrás circular; no ocupa sitio si no hay temporizador. */
export function TimerRing({ total, size = 56 }: { total: number; size?: number }) {
  const left = useCountdown();
  if (!left) return null;
  const fraction = Math.min(1, left.ms / (total * 1000));
  const length = 2 * Math.PI * 20;
  return (
    <span className={`timer ${left.seconds <= 5 ? 'hurry' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="20" />
        <circle
          cx="24"
          cy="24"
          r="20"
          className="arc"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - fraction)}
        />
      </svg>
      <b>{Math.min(total, left.seconds)}</b>
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'wide' : ''}`}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose?.();
      }}
    >
      <header>
        <h2>{title}</h2>
        {onClose && <Button tone="ghost" icon="close" aria-label="Cerrar" onClick={onClose} />}
      </header>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
