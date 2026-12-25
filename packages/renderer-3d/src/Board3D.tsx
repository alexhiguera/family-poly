import type { MapId } from '@fp/game-engine';
import { useStage } from '@fp/ui';
import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Bloom,
  EffectComposer,
  N8AO,
  SMAA,
  TiltShift2,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ACESFilmicToneMapping, NoToneMapping, PCFShadowMap } from 'three';
import { Atmosphere } from './Atmosphere.tsx';
import { type CameraInsets, CameraRig } from './CameraRig.tsx';
import { Christmas } from './Christmas.tsx';
import { City } from './City.tsx';
import { Dice } from './Dice.tsx';
import { Effects, WinnerShrine } from './Effects.tsx';
import { onTile as tilePoint } from './layout.ts';
import { Model, propUrl, tokenUrl } from './models.tsx';
import { type CameraMode, QUALITY, type Quality, type TimeOfDay } from './quality.ts';
import { Ring } from './Ring.tsx';
import { SITES } from './sites.ts';
import { Tokens } from './Tokens.tsx';

export interface Board3DProps {
  map: MapId;
  quality: Quality;
  time: TimeOfDay;
  camera?: CameraMode;
  /** Portada: vuelo de cámara y sin partida. */
  menu?: boolean;
  insets?: CameraInsets;
  /** Reduce movimientos ambientales de cámara. */
  still?: boolean;
  /** Ambiente navideño: nieve, luces y árbol. */
  festive?: boolean;
  onTile?: (id: number) => void;
  onReady?: () => void;
  /** Avisa si el equipo no alcanza un ritmo fluido con esta calidad. */
  onSlow?: () => void;
}

const NO_INSETS: CameraInsets = { left: 0, right: 0, top: 0, bottom: 0 };

function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0);
  const get = useThree((s) => s.get);
  // Acceso desde las pruebas visuales y de rendimiento.
  useEffect(() => void Object.assign(window, { three3d: get }), [get]);
  useFrame(() => {
    // Los primeros fotogramas compilan sombreadores; se avisa cuando ya se ve algo.
    if (++frames.current === 4) onReady();
  });
  return null;
}

function Post({ quality }: { quality: Quality }) {
  const q = QUALITY[quality];
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = q.post ? NoToneMapping : ACESFilmicToneMapping;
  }, [gl, q.post]);
  if (!q.post) return null;
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO halfRes aoRadius={0.55} distanceFalloff={0.7} intensity={2.2} quality="medium" color="#0b2430" />
      <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1.35} luminanceSmoothing={0.3} />
      {/* biome-ignore lint/complexity/noUselessFragments: el compositor no admite null entre sus hijos */}
      {q.tiltShift ? <TiltShift2 blur={0.1} taper={0.75} samples={6} /> : <></>}
      <Vignette offset={0.28} darkness={0.42} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <SMAA />
    </EffectComposer>
  );
}

export function Board3D({
  map,
  quality,
  time,
  camera = 'auto',
  menu = false,
  insets = NO_INSETS,
  still = false,
  festive = false,
  onTile,
  onReady,
  onSlow,
}: Board3DProps) {
  const q = QUALITY[quality];
  const winner = useStage((s) => (s.game?.result && !s.busy ? s.game.result.winner : null));
  const token = useStage((s) => s.game?.players.find((p) => p.id === winner)?.token);
  const [dpr, setDpr] = useState(1);
  const [measuring, setMeasuring] = useState(false);
  const ready = useCallback(() => {
    onReady?.();
    // La carga y la compilación de sombreadores no cuentan como lentitud.
    setTimeout(() => setMeasuring(true), 4000);
  }, [onReady]);
  useEffect(
    () => setDpr(Math.min(window.devicePixelRatio * (quality === 'ultra' ? 1.5 : 1), q.dpr)),
    [quality, q.dpr],
  );
  return (
    <Canvas
      key={q.antialias ? 'aa' : 'no-aa'}
      dpr={dpr}
      shadows={q.shadows > 0 ? { type: PCFShadowMap } : false}
      gl={{ antialias: q.antialias, powerPreference: 'high-performance', stencil: false }}
      camera={{ fov: 34, near: 0.3, far: 120, position: [0, 20, 24] }}
    >
      {measuring && (
        <PerformanceMonitor
          bounds={() => [42, 58]}
          flipflops={3}
          onDecline={() => {
            setDpr((d) => Math.max(0.75, d * 0.85));
            onSlow?.();
          }}
        />
      )}
      <Suspense fallback={null}>
        <Atmosphere time={time} q={q} />
        <City key={`ciudad-${map}`} site={SITES[map]} q={q} festive={festive} />
        {festive && <Christmas tree={SITES[map].tree} flakes={q.particles * 5} still={still} />}
        <Ring key={`anillo-${map}`} map={map} q={q} onTile={menu ? undefined : onTile} />
        {!menu && (
          <>
            <Tokens />
            <Dice />
            <Effects particles={q.particles} />
          </>
        )}
        {menu && <MenuTokens />}
        {token && <WinnerShrine token={token} />}
        <Post quality={quality} />
        <Ready onReady={ready} />
      </Suspense>
      <CameraRig mode={camera} menu={menu} insets={insets} still={still} />
    </Canvas>
  );
}

const SHOWCASE = [
  ['zorro', 39],
  ['pulpo', 37],
  ['cohete', 1],
  ['buho', 34],
  ['tranvia', 3],
  ['ballena', 6],
  ['faro', 32],
  ['pinguino', 8],
] as const;

/** Fichas y dados que decoran el tablero en la portada. */
function MenuTokens() {
  return (
    <>
      {SHOWCASE.map(([token, tile]) => {
        const [x, z] = tilePoint(tile, 0, 0.1);
        return (
          <group key={token} position={[x, 0.03, z]} scale={1.15} rotation-y={tile * 0.7}>
            <Model url={tokenUrl(token)} />
          </group>
        );
      })}
      <group position={[-1.1, 0.27, 2.45]} scale={1.5} rotation={[0, 0.5, 0]}>
        <Model url={propUrl('dado')} />
      </group>
      <group position={[-0.3, 0.27, 2.62]} scale={1.5} rotation={[Math.PI / 2, 0, 0.9]}>
        <Model url={propUrl('dado')} />
      </group>
    </>
  );
}
