import './board2d.css';
import { type MapId, placeAt } from '@fp/game-engine';
import { colorHex, tokenName } from '@fp/shared';
import { stage, useStage } from '@fp/ui';
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Fleet, Sky, Water } from './Ambient.tsx';
import { CardShow, DicePlaza } from './Center.tsx';
import { Effects } from './fx.ts';
import { SIZE, tileBox } from './geometry.ts';
import { LANDSCAPES } from './landscapes.ts';
import { startLoop, TokenMotion } from './motion.ts';
import { City, Ground } from './Scenery.tsx';
import { StateLayer, tokenThumb } from './StateLayer.tsx';
import { Tiles } from './Tiles.tsx';

export interface Board2DProps {
  map: MapId;
  /** Al pulsar una casilla. */
  onTile?: (id: number) => void;
  /** Menos efectos y ciudad quieta: para equipos modestos o quien prefiera calma. */
  reduced?: boolean;
  /** Nieva sobre la ciudad. */
  festive?: boolean;
  className?: string;
}

const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
const usePrefersReduced = () =>
  useSyncExternalStore(
    (notify) => {
      motionQuery.addEventListener('change', notify);
      return () => motionQuery.removeEventListener('change', notify);
    },
    () => motionQuery.matches,
  );
const TILES = Array.from({ length: 40 }, (_, i) => i);

/** Tablero ilustrado. Ocupa el mayor cuadrado que cabe en su contenedor. */
export function Board2D({ map, onTile, reduced = false, festive = false, className = '' }: Board2DProps) {
  const game = useStage((s) => s.game);
  const current = useStage((s) => s.current);
  const busy = useStage((s) => s.busy);
  const land = LANDSCAPES[map];
  const calm = usePrefersReduced() || reduced;
  const board = useRef<HTMLDivElement>(null);
  const fxLayer = useRef<HTMLDivElement>(null);
  const unit = useRef(1);
  const motion = useRef<TokenMotion>(null);
  motion.current ??= new TokenMotion();
  const tokens = useRef(new Map<string, HTMLElement>());
  const calmRef = useRef(calm);
  calmRef.current = calm;

  // Antes que los efectos hijos: los vehículos quietos se colocan una sola vez con esta escala.
  useLayoutEffect(() => {
    const el = board.current!;
    const measure = () => {
      unit.current = el.clientWidth / SIZE;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const m = motion.current!;
    const stop = startLoop((now) => {
      const s = useStage.getState();
      if (!s.game) return;
      m.reduced = calmRef.current;
      m.update(now, s.game, s.current, s.speed);
      const k = unit.current;
      for (const [id, el] of tokens.current) {
        const p = m.poses.get(id);
        if (!p) continue;
        const [shadow, body] = el.children as unknown as [HTMLElement, HTMLElement];
        const height = Math.min(1, p.lift / 200);
        el.style.transform = `translate3d(${(p.x * k).toFixed(2)}px, ${(p.y * k).toFixed(2)}px, 0) scale(${p.scale.toFixed(3)})`;
        el.style.zIndex = String(Math.round(p.y + (p.lift > 6 ? 2000 : 0)));
        shadow.style.transform = `translate(-50%, -50%) scale(${(1 - height * 0.5).toFixed(3)})`;
        shadow.style.opacity = (0.5 - height * 0.32).toFixed(2);
        body.style.transform = `translate3d(-50%, ${(-p.lift * k).toFixed(2)}px, 0) rotate(${p.tilt.toFixed(1)}deg) scale(${(1 + p.squash).toFixed(3)}, ${(1 - p.squash).toFixed(3)})`;
      }
    });
    const effects = new Effects(
      fxLayer.current!,
      (id) => m.where(id),
      () => calmRef.current,
    );
    const off = stage.onEvent((event, ms, next) => {
      if (!document.hidden) effects.play(event, ms, next);
    });
    return () => {
      stop();
      off();
    };
  }, []);

  return (
    <div className={`b2-fit ${className}`}>
      <div className={`b2 ${calm ? 'b2-calm' : ''}`} ref={board}>
        <Ground land={land} />
        <Water land={land} />
        <Fleet land={land} layer="river" unit={unit} still={calm} />
        <Sky />
        <City land={land} front={false} />
        <Fleet land={land} layer="street" unit={unit} still={calm} />
        <City land={land} front />
        {festive && (
          <div className="b2-layer b2-window" aria-hidden>
            <i className="b2-snow" />
            <i className="b2-snow b2-snow-2" />
          </div>
        )}
        <Tiles map={map} />
        <i className="b2-siren" />
        {game && <StateLayer game={game} current={current} busy={busy} />}
        <div className="b2-layer b2-window">
          <DicePlaza />
        </div>
        <div className="b2-layer b2-tokens">
          {game?.players
            .filter((p) => !p.bankrupt)
            .map((p) => (
              <div
                key={p.id}
                className={`b2-token ${p.id === game.turn.playerId ? 'is-active' : ''}`}
                style={{ '--pc': colorHex(p.color) } as CSSProperties}
                ref={(el) => {
                  if (el) tokens.current.set(p.id, el);
                  else tokens.current.delete(p.id);
                }}
              >
                <i className="b2-token-shadow" />
                <span className="b2-token-body">
                  <img src={tokenThumb(p.token)} alt={`${p.name}: ${tokenName(p.token)}`} draggable={false} />
                </span>
              </div>
            ))}
        </div>
        {game?.players.some((p) => p.inJail) && <JailBars />}
        <div className="b2-layer b2-fx-layer" ref={fxLayer} aria-hidden />
        <div className="b2-layer">
          <CardShow map={map} current={current} />
        </div>
        {onTile && (
          <div className="b2-layer">
            {TILES.map((id) => (
              <button
                key={id}
                type="button"
                className="b2-hit"
                aria-label={placeAt(map, id).name}
                style={tileBox(id)}
                onClick={() => onTile(id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Rejas por delante de quien está dentro del Calabozo. */
function JailBars() {
  return (
    <svg className="b2-layer b2-bars" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
      <g stroke="#223a43" strokeWidth="5" strokeLinecap="round">
        <path d="M50 1098H148M50 1178H148" />
        {[58, 78, 98, 118, 138].map((x) => (
          <path key={x} d={`M${x} 1098V1178`} />
        ))}
      </g>
      <g stroke="#a9bec6" strokeWidth="1.500" strokeLinecap="round">
        {[57, 77, 97, 117, 137].map((x) => (
          <path key={x} d={`M${x} 1100V1176`} />
        ))}
      </g>
    </svg>
  );
}
