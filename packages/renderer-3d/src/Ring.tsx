import { GROUPS, type MapId, OWNABLE_TILES } from '@fp/game-engine';
import { colorHex } from '@fp/shared';
import { useStage } from '@fp/ui';
import { type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Color,
  ExtrudeGeometry,
  type Group,
  type InstancedMesh,
  MathUtils,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import { paintBoard, type Strip } from './boardTexture.ts';
import { HALF, INNER, onTile, type River, tilePose } from './layout.ts';
import { Model, propUrl, useParts } from './models.tsx';
import type { QualitySettings } from './quality.ts';
import { SITES } from './sites.ts';

const RIM = 0.24;
export const TOP = 0.03;

function squareShape(outer: number, inner: number, radius: number): Shape {
  const shape = new Shape();
  const o = outer;
  shape.moveTo(-o + radius, -o);
  shape.lineTo(o - radius, -o);
  shape.quadraticCurveTo(o, -o, o, -o + radius);
  shape.lineTo(o, o - radius);
  shape.quadraticCurveTo(o, o, o - radius, o);
  shape.lineTo(-o + radius, o);
  shape.quadraticCurveTo(-o, o, -o, o - radius);
  shape.lineTo(-o, -o + radius);
  shape.quadraticCurveTo(-o, -o, -o + radius, -o);
  const hole = new Path();
  hole.moveTo(-inner, -inner);
  hole.lineTo(-inner, inner);
  hole.lineTo(inner, inner);
  hole.lineTo(inner, -inner);
  hole.closePath();
  shape.holes.push(hole);
  return shape;
}

function Slab({ color }: { color: string }) {
  const { body, trim, bodyMaterial, trimMaterial } = useMemo(() => {
    const build = (outer: number, inner: number, depth: number, y: number, bevel: number, radius: number) => {
      const g = new ExtrudeGeometry(squareShape(outer, inner, radius), {
        depth,
        bevelEnabled: bevel > 0,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelSegments: 3,
        curveSegments: 8,
      });
      g.rotateX(-Math.PI / 2);
      g.translate(0, y, 0);
      return g;
    };
    return {
      body: build(HALF + RIM - 0.03, INNER + 0.0, 0.52, -0.52, 0.03, 0.3),
      trim: build(HALF + 0.045, HALF, 0.016, TOP, 0, 0.03),
      bodyMaterial: new MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.1 }),
      trimMaterial: new MeshStandardMaterial({ color: '#f1b43a', roughness: 0.28, metalness: 0.9 }),
    };
  }, [color]);
  return (
    <>
      <mesh geometry={body} material={bodyMaterial} castShadow receiveShadow />
      <mesh geometry={trim} material={trimMaterial} receiveShadow />
    </>
  );
}

/** Arcos por los que el río pasa bajo el tablero. */
function Culverts({ river }: { river: River }) {
  const { hole, stone } = useMemo(() => {
    const arch = (half: number, height: number) => {
      const s = new Shape();
      s.moveTo(-half, -0.6);
      s.lineTo(half, -0.6);
      s.lineTo(half, height - 0.14);
      s.quadraticCurveTo(half * 0.92, height, 0, height);
      s.quadraticCurveTo(-half * 0.92, height, -half, height - 0.14);
      s.closePath();
      return new ShapeGeometry(s, 10);
    };
    return { hole: arch(0.5, -0.07), stone: arch(0.6, -0.035) };
  }, []);
  const sides = [
    ...river
      .crossings(HALF)
      .map(({ x, z, out }): [number, number, number] => [
        x + out[0] * (RIM + 0.004),
        z + out[1] * (RIM + 0.004),
        Math.atan2(out[0], out[1]),
      ]),
    ...river
      .crossings(INNER)
      .map(({ x, z, out }): [number, number, number] => [
        x - out[0] * 0.034,
        z - out[1] * 0.034,
        Math.atan2(-out[0], -out[1]),
      ]),
  ];
  return sides.map(([x, z, ry], i) => (
    <group key={i} position={[x, 0, z]} rotation-y={ry}>
      <mesh geometry={stone}>
        <meshStandardMaterial color="#d8c9a4" roughness={0.9} />
      </mesh>
      <mesh geometry={hole} position-z={0.004}>
        <meshBasicMaterial color="#071d24" />
      </mesh>
    </group>
  ));
}

/** Caras superiores de las casillas. */
function Tiles({
  map,
  px,
  onTile: pick,
}: {
  map: MapId;
  px: number;
  onTile?: ((id: number) => void) | undefined;
}) {
  const gl = useThree((s) => s.gl);
  const [strips, setStrips] = useState<Strip[]>([]);
  useEffect(() => {
    let live = true;
    let made: Strip[] = [];
    paintBoard(map, px, Math.min(16, gl.capabilities.getMaxAnisotropy())).then((result) => {
      made = result;
      if (live) setStrips(result);
      else for (const s of result) s.texture.dispose();
    });
    return () => {
      live = false;
      for (const s of made) s.texture.dispose();
    };
  }, [map, px, gl]);
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!pick || e.delta > 6) return;
    e.stopPropagation();
    let best = 0;
    let distance = Number.POSITIVE_INFINITY;
    for (let id = 0; id < 40; id++) {
      const t = tilePose(id);
      const d = Math.max(Math.abs(e.point.x - t.x) / t.w, Math.abs(e.point.z - t.z) / t.d);
      if (d < distance) [best, distance] = [id, d];
    }
    pick(best);
  };
  return strips.map((s) => (
    <mesh
      key={s.side}
      position={[s.x, TOP + 0.006, s.z]}
      rotation-x={-Math.PI / 2}
      receiveShadow
      onClick={click}
    >
      <planeGeometry args={[s.w, s.d]} />
      <meshStandardMaterial map={s.texture} roughness={0.55} />
    </mesh>
  ));
}

/** Placa del color del dueño en el borde exterior: se distingue desde el sofá. */
function OwnerPlates() {
  const ref = useRef<InstancedMesh>(null);
  const deeds = useStage((s) => s.game?.deeds);
  const players = useStage((s) => s.game?.players);
  const scales = useRef(new Float32Array(OWNABLE_TILES.length));
  const target = useMemo(() => OWNABLE_TILES.map((id) => (deeds?.[id]?.owner ? 1 : 0)), [deeds]);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const c = new Color();
    OWNABLE_TILES.forEach((id, i) => {
      const deed = deeds?.[id];
      const owner = players?.find((p) => p.id === deed?.owner);
      if (!owner) return;
      c.set(colorHex(owner.color));
      if (deed?.mortgaged) c.lerp(new Color('#39464b'), 0.65);
      mesh.setColorAt(i, c);
    });
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [deeds, players]);
  const work = useMemo(
    () => ({ m: new Matrix4(), p: new Vector3(), q: new Quaternion(), s: new Vector3() }),
    [],
  );
  useFrame((_, dt) => {
    const mesh = ref.current;
    if (!mesh) return;
    OWNABLE_TILES.forEach((id, i) => {
      const now = MathUtils.damp(scales.current[i]!, target[i]!, 7, dt);
      scales.current[i] = now;
      const [x, z] = onTile(id, 0, 0.8 + RIM / 2 + 0.01);
      const { out } = tilePose(id);
      work.p.set(x, now < 0.01 ? -0.3 : TOP + 0.03, z);
      // Nunca escala cero: daría normales nulas y píxeles no válidos.
      const long = Math.max(0.002, 0.92 * now);
      work.s.set(out[0] === 0 ? long : 0.19, Math.max(0.002, 0.1 * now), out[0] === 0 ? 0.19 : long);
      mesh.setMatrixAt(i, work.m.compose(work.p, work.q, work.s));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, undefined, OWNABLE_TILES.length]}
      castShadow
      frustumCulled={false}
    >
      <boxGeometry />
      <meshStandardMaterial roughness={0.35} metalness={0.15} />
    </instancedMesh>
  );
}

/** Entrada con caída y rebote, por tiempo real. */
export function Pop({
  children,
  position,
  height = 1.1,
  scale = 1,
}: {
  children: ReactNode;
  position: [number, number, number];
  height?: number;
  scale?: number;
}) {
  const ref = useRef<Group>(null);
  const age = useRef(0);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g || age.current > 1.4) return;
    age.current += Math.min(dt, 0.05);
    const t = Math.min(1, age.current / 0.95);
    // Rebote amortiguado: cae, bota dos veces y se asienta.
    const bounce =
      t < 0.42 ? 1 - (t / 0.42) ** 2 : Math.abs(Math.sin(((t - 0.42) / 0.58) * Math.PI * 2)) * 0.2 * (1 - t);
    const squash = t < 0.42 ? 0 : Math.sin(((t - 0.42) / 0.58) * Math.PI * 4) * 0.16 * (1 - t);
    g.position.y = position[1] + bounce * height;
    const s = scale * Math.min(1, t * 5);
    g.scale.set(s * (1 + squash * 0.6), s * (1 - squash), s * (1 + squash * 0.6));
  });
  return (
    <group ref={ref} position={position} scale={0.0001}>
      {children}
    </group>
  );
}

/** Los edificios dan la fachada hacia fuera, igual que los rótulos. */
const facing = (id: number) => Math.atan2(...tilePose(id).out);

function Constructions() {
  const deeds = useStage((s) => s.game?.deeds);
  const players = useStage((s) => s.game?.players);
  if (!deeds) return null;
  return Object.values(GROUPS)
    .flatMap((g) => g.tiles)
    .map((id) => {
      const level = deeds[id]?.level ?? 0;
      const owner = players?.find((p) => p.id === deeds[id]?.owner);
      if (level === 0 || !owner) return null;
      if (level === 5) {
        const [x, z] = onTile(id, 0, -0.62);
        return (
          <Pop key={`${id}-hotel`} position={[x, TOP, z]} height={1.8} scale={0.95}>
            <group rotation-y={facing(id)}>
              <Model url={propUrl('hotel')} />
            </group>
          </Pop>
        );
      }
      return Array.from({ length: level }, (_, i) => {
        const [x, z] = onTile(id, (i - 1.5) * 0.235, -0.63);
        return (
          <Pop key={`${id}-${i}`} position={[x, TOP, z]} scale={0.95}>
            <group rotation-y={facing(id)}>
              <Model url={propUrl('casa')} />
            </group>
          </Pop>
        );
      });
    });
}

function Flags({ show }: { show: boolean }) {
  const deeds = useStage((s) => s.game?.deeds);
  const players = useStage((s) => s.game?.players);
  if (!deeds || !show) return null;
  return OWNABLE_TILES.map((id) => {
    const owner = players?.find((p) => p.id === deeds[id]?.owner);
    if (!owner) return null;
    const [x, z] = onTile(id, 0.42, 0.8 + RIM / 2);
    return (
      <Pop key={`${id}-${owner.id}`} position={[x, TOP + 0.06, z]} scale={0.62}>
        <Model url={propUrl('bandera_propiedad')} tint={{ material: 'tela', color: colorHex(owner.color) }} />
      </Pop>
    );
  });
}

/** Velo sobre las propiedades hipotecadas. */
function Mortgages() {
  const deeds = useStage((s) => s.game?.deeds);
  if (!deeds) return null;
  return OWNABLE_TILES.filter((id) => deeds[id]?.mortgaged).map((id) => {
    const { x, z, w, d } = tilePose(id);
    return (
      <group key={id} position={[x, TOP + 0.012, z]} rotation-x={-Math.PI / 2}>
        <mesh>
          <planeGeometry args={[w * 0.98, d * 0.98]} />
          <meshBasicMaterial color="#1b2f37" transparent opacity={0.58} depthWrite={false} />
        </mesh>
        <mesh position-z={0.004} rotation-z={0.5}>
          <planeGeometry args={[Math.min(w, d) * 0.9, 0.05]} />
          <meshBasicMaterial color="#e23a4b" transparent opacity={0.92} depthWrite={false} />
        </mesh>
      </group>
    );
  });
}

/** Marco luminoso de la casilla que importa ahora. */
function Highlight() {
  const ref = useRef<Mesh>(null);
  const game = useStage((s) => s.game);
  const current = game?.players.find((p) => p.id === game.turn.playerId);
  const moving = useStage((s) => s.current?.event.type === 'moved' || s.current?.event.type === 'jailed');
  const tile = game?.auction?.tile ?? (game?.result || moving ? null : current?.position);
  const color = game?.auction ? '#ff4d5e' : current ? colorHex(current.color) : '#ffc23c';
  const geometry = useMemo(() => {
    if (tile === null || tile === undefined) return null;
    const { w, d } = tilePose(tile);
    const shape = new Shape();
    const [a, b] = [w / 2 + 0.02, d / 2 + 0.02];
    shape.moveTo(-a, -b);
    shape.lineTo(a, -b);
    shape.lineTo(a, b);
    shape.lineTo(-a, b);
    shape.closePath();
    const hole = new Path();
    const [c, e] = [a - 0.065, b - 0.065];
    hole.moveTo(-c, -e);
    hole.lineTo(-c, e);
    hole.lineTo(c, e);
    hole.lineTo(c, -e);
    hole.closePath();
    shape.holes.push(hole);
    return new ShapeGeometry(shape);
  }, [tile]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  useFrame(({ clock }) => {
    if (ref.current)
      (ref.current.material as MeshBasicMaterial).opacity = 0.72 + Math.sin(clock.elapsedTime * 4.2) * 0.28;
  });
  if (!geometry || tile === null || tile === undefined) return null;
  const { x, z } = tilePose(tile);
  return (
    <mesh ref={ref} geometry={geometry} position={[x, TOP + 0.018, z]} rotation-x={-Math.PI / 2}>
      <meshBasicMaterial
        color={new Color(color).multiplyScalar(1.6)}
        transparent
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

/** Montón de monedas del Aparcamiento, según el tamaño del bote. */
function Pot() {
  const pot = useStage((s) => (s.game?.config.rules.bote ? s.game.pot : 0));
  const parts = useParts(propUrl('moneda'));
  const count = Math.min(28, Math.ceil(pot / 40));
  const { x, z } = tilePose(20);
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion();
    for (let i = 0; i < count; i++) {
      const stack = i % 4;
      const level = Math.floor(i / 4);
      m.compose(
        new Vector3(
          x - 0.36 - (stack % 2) * 0.3 + Math.sin(i * 7) * 0.012,
          TOP + 0.03 + level * 0.034,
          z - 0.3 - Math.floor(stack / 2) * 0.27,
        ),
        q.setFromAxisAngle(new Vector3(0, 1, 0), i * 1.3),
        new Vector3(0.8, 0.8, 0.8),
      );
      mesh.setMatrixAt(i, m.multiply(parts[0]!.matrix));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [count, parts, x, z]);
  if (count === 0) return null;
  return (
    <instancedMesh
      key={count}
      ref={ref}
      args={[parts[0]!.geometry, parts[0]!.material, count]}
      castShadow
      dispose={null}
      frustumCulled={false}
    />
  );
}

export function Ring({
  map,
  q,
  onTile: pick,
}: {
  map: MapId;
  q: QualitySettings;
  onTile?: ((id: number) => void) | undefined;
}) {
  return (
    <group>
      <Slab color={SITES[map].frame} />
      <Culverts river={SITES[map].river} />
      <Tiles map={map} px={q.boardPx} onTile={pick} />
      <OwnerPlates />
      <Flags show={q.surroundings > 0.5} />
      <Constructions />
      <Mortgages />
      <Highlight />
      <Pot />
    </group>
  );
}
