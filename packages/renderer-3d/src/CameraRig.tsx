import { useStage } from '@fp/ui';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { tilePose } from './layout.ts';
import { PLAZA } from './placements.ts';
import type { CameraMode } from './quality.ts';
import { tokenPositions } from './Tokens.tsx';

interface Shot {
  /** Punto al que se mira. */
  look: Vector3;
  distance: number;
  /** Elevación y giro en radianes. */
  pitch: number;
  yaw: number;
  /** Rapidez con la que la cámara llega al plano. */
  speed: number;
}

const deg = MathUtils.degToRad;
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);

const GENERAL: Shot = { look: V(0, 0, 0.25), distance: 21.4, pitch: deg(52), yaw: 0, speed: 1.9 };
const FIXED: Record<'fija' | 'isometrica' | 'cenital', Shot> = {
  fija: { ...GENERAL, pitch: deg(56) },
  isometrica: { look: V(0, 0, 0), distance: 24.5, pitch: deg(38), yaw: deg(45), speed: 2.2 },
  cenital: { look: V(0, 0, 0.01), distance: 21.5, pitch: deg(86), yaw: 0, speed: 2.2 },
};

/** Encuadre de una casilla con la ciudad de fondo; nunca gira hasta dejar los textos del revés. */
function tileShot(id: number, distance: number, speed = 2.6): Shot {
  const { x, z, side } = tilePose(id);
  const yaw = side === 'izquierda' ? deg(-24) : side === 'derecha' ? deg(24) : x * 0.035;
  return { look: V(x * 0.94, 0.25, z * 0.94), distance, pitch: deg(side === 'arriba' ? 44 : 40), yaw, speed };
}

function autoShot(time: number): Shot {
  const { game, current } = useStage.getState();
  const e = current?.event;
  if (!game) return GENERAL;
  if (game.result && !useStage.getState().busy)
    return { look: V(0, 0.8, 0), distance: 13, pitch: deg(30), yaw: time * 0.12, speed: 1.4 };
  switch (e?.type) {
    case 'diceRolled':
      return { look: V(PLAZA.x, 0.3, PLAZA.z), distance: 6.4, pitch: deg(58), yaw: deg(6), speed: 3.4 };
    case 'moved': {
      const p = tokenPositions.get(e.player);
      if (!p) break;
      const side = p.x / 6;
      return {
        look: V(p.x * 0.93, 0.2, p.z * 0.93),
        distance: 8.4,
        pitch: deg(43),
        yaw: side * deg(17),
        speed: 3.2,
      };
    }
    case 'landed':
      return tileShot(e.tile, 7, 2.6);
    case 'bought':
    case 'built':
    case 'mortgaged':
    case 'unmortgaged':
    case 'buildingSold':
      return tileShot(e.tile, e.type === 'built' ? 4.6 : 5.6);
    case 'auctionStarted':
    case 'auctionEnded':
      return tileShot(e.tile, 6.4);
    case 'jailed':
    case 'jailStay':
      return tileShot(10, 6.6);
    case 'potCollected':
      return tileShot(20, 6);
    case 'money':
    case 'cardDrawn':
    case 'debt':
    case 'freed': {
      const id = game.turn.playerId;
      const p = game.players.find((x) => x.id === id);
      if (p) return tileShot(p.position, 8.4);
      break;
    }
    case 'bankrupt': {
      const p = game.players.find((x) => x.id === e.player);
      if (p) return tileShot(p.position, 6);
      break;
    }
    default:
  }
  // En reposo, un vaivén casi imperceptible.
  return {
    ...GENERAL,
    yaw: Math.sin(time * 0.1) * deg(3.5),
    pitch: GENERAL.pitch + Math.sin(time * 0.07) * deg(1.2),
  };
}

function menuShot(time: number): Shot {
  // Vuelo lento sobre la ría para la portada.
  const a = time * 0.045;
  return {
    look: V(0.6 + Math.sin(a * 0.9) * 1.1, 1.05, 0.1 + Math.cos(a * 0.7) * 0.8),
    distance: 10.4 + Math.sin(a * 0.6) * 1.2,
    pitch: deg(15.5 + Math.sin(a * 0.8) * 3.5),
    yaw: Math.sin(a) * deg(34) - deg(12),
    speed: 1.6,
  };
}

export interface CameraInsets {
  /** Fracción de la pantalla ocupada por la interfaz en cada borde. */
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function CameraRig({
  mode,
  menu,
  insets,
  still,
}: {
  mode: CameraMode;
  menu: boolean;
  insets: CameraInsets;
  still: boolean;
}) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const state = useRef({
    look: GENERAL.look.clone(),
    distance: 30,
    pitch: deg(65),
    yaw: deg(-25),
    speed: 1.2,
    ready: false,
  });
  const free = mode === 'libre' && !menu;

  // El centro óptico se desplaza al hueco que deja la interfaz.
  useEffect(() => {
    const dx = ((insets.right - insets.left) / 2) * size.width;
    const dy = ((insets.bottom - insets.top) / 2) * size.height;
    camera.setViewOffset(size.width, size.height, dx, dy, size.width, size.height);
    return () => camera.clearViewOffset();
  }, [camera, size, insets.left, insets.right, insets.top, insets.bottom]);

  useFrame(({ clock }, rawDt) => {
    if (free) return;
    const dt = Math.min(rawDt, 0.1);
    const time = still ? 0 : clock.elapsedTime;
    const shot = menu ? menuShot(time) : mode === 'auto' || mode === 'libre' ? autoShot(time) : FIXED[mode];
    // En pantallas estrechas se aleja para que quepa todo el ancho del tablero.
    const usable =
      (size.width * (1 - insets.left - insets.right)) / (size.height * (1 - insets.top - insets.bottom));
    const wide = shot === FIXED.isometrica ? 1.35 : 1.18;
    const room = Math.max(1, wide / usable) / (1 - (insets.top + insets.bottom) * 0.6);
    const distance = shot.distance * (shot.distance > 15 ? room : 1);
    const s = state.current;
    // La propia rapidez se suaviza: arranques sin tirones al cambiar de plano.
    s.speed = MathUtils.damp(s.speed, shot.speed, 3, dt);
    const k = s.speed;
    s.look.x = MathUtils.damp(s.look.x, shot.look.x, k, dt);
    s.look.y = MathUtils.damp(s.look.y, shot.look.y, k, dt);
    s.look.z = MathUtils.damp(s.look.z, shot.look.z, k, dt);
    s.distance = MathUtils.damp(s.distance, distance, k * 0.9, dt);
    s.pitch = MathUtils.damp(s.pitch, shot.pitch, k * 0.9, dt);
    s.yaw = MathUtils.damp(s.yaw, shot.yaw, k * 0.9, dt);
    const flat = Math.cos(s.pitch) * s.distance;
    camera.position.set(
      s.look.x + Math.sin(s.yaw) * flat,
      s.look.y + Math.sin(s.pitch) * s.distance,
      s.look.z + Math.cos(s.yaw) * flat,
    );
    camera.lookAt(s.look);
  });

  if (!free) return null;
  return (
    <OrbitControls
      makeDefault
      target={[0, 0, 0]}
      minDistance={4}
      maxDistance={34}
      minPolarAngle={0.02}
      maxPolarAngle={1.38}
      enableDamping
      dampingFactor={0.08}
    />
  );
}
