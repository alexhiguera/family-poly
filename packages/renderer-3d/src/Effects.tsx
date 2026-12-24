import type { GameEvent } from '@fp/game-engine';
import { number } from '@fp/shared';
import { stage } from '@fp/ui';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  CanvasTexture,
  Color,
  DoubleSide,
  type Group,
  type InstancedMesh,
  MathUtils,
  Matrix4,
  type Mesh,
  type MeshBasicMaterial,
  Quaternion,
  type Sprite,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { tilePose } from './layout.ts';
import { Model, propUrl, tokenUrl, useParts } from './models.tsx';
import { PLAZA } from './placements.ts';
import { tokenPositions } from './Tokens.tsx';

const BANK = new Vector3(PLAZA.x, 0.5, PLAZA.z);
const spot = (id: string): Vector3 => {
  if (id === 'bote') {
    const { x, z } = tilePose(20);
    return new Vector3(x + 0.5, 0.4, z + 0.4);
  }
  return id === 'banco' ? BANK : (tokenPositions.get(id) ?? BANK);
};

interface Flight {
  from: Vector3;
  to: Vector3;
  start: number;
  duration: number;
  spin: number;
  side: number;
}
const MAX_COINS = 40;

/** Monedas que viajan de quien paga a quien cobra. */
function Coins() {
  const ref = useRef<InstancedMesh>(null);
  const part = useParts(propUrl('moneda'))[0]!;
  const flights = useRef<Flight[]>([]);
  useEffect(
    () =>
      stage.onEvent((e, ms) => {
        if (e.type !== 'money' || ms === 0) return;
        const now = performance.now();
        const count = MathUtils.clamp(Math.round(Math.sqrt(e.amount) * 0.8), 3, 16);
        const from = spot(e.from).clone();
        const to = spot(e.to).clone();
        for (let i = 0; i < count; i++)
          flights.current.push({
            from,
            to,
            start: now + (i / count) * ms * 0.45,
            duration: ms * 0.62 + 160,
            spin: i * 1.7,
            side: ((i % 5) - 2) * 0.12,
          });
        flights.current = flights.current.slice(-MAX_COINS);
      }),
    [],
  );
  const w = useMemo(
    () => ({
      m: new Matrix4(),
      p: new Vector3(),
      q: new Quaternion(),
      s: new Vector3(),
      axis: new Vector3(1, 0.4, 0.2).normalize(),
    }),
    [],
  );
  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const now = performance.now();
    flights.current = flights.current.filter((f) => now < f.start + f.duration);
    mesh.count = flights.current.length;
    mesh.visible = mesh.count > 0;
    flights.current.forEach((f, i) => {
      const t = MathUtils.clamp((now - f.start) / f.duration, 0, 1);
      const k = t * t * (3 - 2 * t);
      w.p.lerpVectors(f.from, f.to, k);
      w.p.y += 0.5 + Math.sin(t * Math.PI) * 1.5;
      w.p.x += f.side * Math.sin(t * Math.PI) * 2;
      w.q.setFromAxisAngle(w.axis, f.spin + t * 14);
      w.s.setScalar(now < f.start ? 0.0001 : 0.85 * Math.min(1, t * 6, (1 - t) * 6));
      mesh.setMatrixAt(i, w.m.compose(w.p, w.q, w.s).multiply(part.matrix));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      ref={ref}
      args={[part.geometry, part.material, MAX_COINS]}
      castShadow
      frustumCulled={false}
      dispose={null}
    />
  );
}

/** «+200 €» que sube desde la ficha. */
interface Label {
  key: number;
  text: string;
  color: string;
  at: Vector3;
}
function FloatingAmounts() {
  const [labels, setLabels] = useState<Label[]>([]);
  useEffect(
    () =>
      stage.onEvent((e, ms) => {
        if (e.type !== 'money' || ms === 0) return;
        const next: Label[] = [];
        const add = (id: string, sign: '+' | '−') => {
          if (id === 'banco' || id === 'bote') return;
          next.push({
            key: e.n * 2 + (sign === '+' ? 1 : 0),
            text: `${sign}${number(e.amount)} €`,
            color: sign === '+' ? '#7dffa8' : '#ff8d86',
            at: spot(id).clone(),
          });
        };
        add(e.from, '−');
        add(e.to, '+');
        setLabels((l) => [...l.slice(-5), ...next]);
      }),
    [],
  );
  return labels.map((l) => (
    <FloatingLabel
      key={l.key}
      label={l}
      onDone={() => setLabels((all) => all.filter((x) => x.key !== l.key))}
    />
  ));
}
function FloatingLabel({ label, onDone }: { label: Label; onDone: () => void }) {
  const ref = useRef<Sprite>(null);
  const start = useRef(performance.now());
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const ctx = canvas.getContext('2d')!;
    ctx.font = '700 104px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#06222b';
    ctx.lineWidth = 26;
    ctx.strokeText(label.text, 256, 84);
    ctx.fillStyle = label.color;
    ctx.fillText(label.text, 256, 84);
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    return t;
  }, [label]);
  useEffect(() => () => texture.dispose(), [texture]);
  useFrame(() => {
    const s = ref.current;
    if (!s) return;
    const t = (performance.now() - start.current) / 1700;
    if (t >= 1) {
      onDone();
      return;
    }
    s.position.set(label.at.x, label.at.y + 1.05 + (1 - (1 - t) ** 3) * 0.95, label.at.z);
    const pop = Math.min(1, t * 7) * (1 + Math.max(0, 0.22 - t) * 1.2);
    s.scale.set(1.75 * pop, 0.55 * pop, 1);
    s.material.opacity = Math.min(1, (1 - t) * 3.2);
  });
  return (
    <sprite ref={ref} renderOrder={20}>
      <spriteMaterial map={texture} transparent depthTest={false} toneMapped={false} />
    </sprite>
  );
}

/** Onda de color al comprar, ganar una subasta o construir. */
interface Wave {
  key: number;
  x: number;
  z: number;
  color: string;
}
function Waves() {
  const [waves, setWaves] = useState<Wave[]>([]);
  useEffect(
    () =>
      stage.onEvent((e: GameEvent) => {
        const tile =
          e.type === 'bought' || e.type === 'built' || (e.type === 'auctionEnded' && e.winner)
            ? e.tile
            : null;
        if (tile === null) return;
        const { x, z } = tilePose(tile);
        setWaves((w) => [
          ...w.slice(-3),
          { key: e.n, x, z, color: e.type === 'built' ? '#7dffa8' : '#ffd25e' },
        ]);
      }),
    [],
  );
  return waves.map((w) => <WaveRing key={w.key} wave={w} />);
}
function WaveRing({ wave }: { wave: Wave }) {
  const ref = useRef<Mesh>(null);
  const beam = useRef<Mesh>(null);
  const start = useRef(performance.now());
  const color = useMemo(() => new Color(wave.color).multiplyScalar(1.7), [wave.color]);
  useFrame(() => {
    const t = Math.min(1, (performance.now() - start.current) / 1300);
    const out = 1 - (1 - t) ** 3;
    if (ref.current) {
      ref.current.scale.setScalar(0.3 + out * 1.9);
      (ref.current.material as MeshBasicMaterial).opacity = (1 - t) * 0.9;
      ref.current.visible = t < 1;
    }
    if (beam.current) {
      beam.current.scale.set(1 - t * 0.6, 1, 1 - t * 0.6);
      (beam.current.material as MeshBasicMaterial).opacity = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.13;
      beam.current.visible = t < 1;
    }
  });
  return (
    <group position={[wave.x, 0.07, wave.z]}>
      <mesh ref={ref} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.94, 1, 64]} />
        <meshBasicMaterial color={color} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={beam} position-y={1.5}>
        <cylinderGeometry args={[0.55, 0.55, 3, 32, 1, true]} />
        <meshBasicMaterial
          color={color}
          transparent
          depthWrite={false}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

const CONFETTI = ['#d8293f', '#ffc23c', '#2fa266', '#2d9cdb', '#f472b6', '#fff7e4'];

/** Confeti en los grandes momentos: bote, grupo completo y victoria. */
function Confetti({ count }: { count: number }) {
  const ref = useRef<InstancedMesh>(null);
  const particles = useMemo(
    () =>
      Array.from({ length: count }, () => ({
        p: new Vector3(0, -9, 0),
        v: new Vector3(),
        spin: Math.random() * 6,
        rate: 4 + Math.random() * 9,
        life: 0,
      })),
    [count],
  );
  const active = useRef(false);
  useLayoutEffect(() => {
    const c = new Color();
    for (let i = 0; i < count; i++) ref.current?.setColorAt(i, c.set(CONFETTI[i % CONFETTI.length]!));
  }, [count]);
  useEffect(() => {
    const burst = (x: number, z: number, wide: boolean) => {
      active.current = true;
      for (const q of particles) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * (wide ? 5.5 : 0.4);
        q.p.set(x + Math.cos(a) * r, wide ? 5 + Math.random() * 5 : 0.4, z + Math.sin(a) * r);
        q.v.set(
          Math.cos(a) * (0.6 + Math.random() * 1.7),
          wide ? -0.4 : 3.6 + Math.random() * 3.4,
          Math.sin(a) * (0.6 + Math.random() * 1.7),
        );
        q.life = wide ? 9 : 3.4;
      }
    };
    return stage.onEvent((e) => {
      if (e.type === 'potCollected') {
        const { x, z } = tilePose(20);
        burst(x, z, false);
      } else if (e.type === 'built' && e.level === 5) {
        const { x, z } = tilePose(e.tile);
        burst(x, z, false);
      } else if (e.type === 'gameOver') burst(0, 0, true);
    });
  }, [particles]);
  const w = useMemo(
    () => ({ m: new Matrix4(), q: new Quaternion(), s: new Vector3(), axis: new Vector3() }),
    [],
  );
  useFrame((_, rawDt) => {
    const mesh = ref.current;
    if (!mesh) return;
    mesh.visible = active.current;
    if (!active.current) return;
    const dt = Math.min(rawDt, 0.05);
    let alive = false;
    particles.forEach((q, i) => {
      q.life -= dt;
      if (q.life > 0) {
        alive = true;
        q.v.y -= 5.2 * dt;
        q.v.multiplyScalar(Math.exp(-1.5 * dt));
        q.p.addScaledVector(q.v, dt);
        q.p.x += Math.sin(q.spin * 0.7) * 0.35 * dt;
        q.spin += q.rate * dt;
        if (q.p.y < 0.07) {
          q.p.y = 0.07;
          q.v.set(0, 0, 0);
          q.rate = 0;
        }
      }
      w.axis.set(Math.sin(i), 0.4, Math.cos(i)).normalize();
      w.q.setFromAxisAngle(w.axis, q.spin);
      w.s.setScalar(MathUtils.clamp(q.life * 2, 0, 1));
      mesh.setMatrixAt(i, w.m.compose(q.p, w.q, w.s));
    });
    mesh.instanceMatrix.needsUpdate = true;
    active.current = alive;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false} visible={false}>
      <planeGeometry args={[0.1, 0.06]} />
      <meshBasicMaterial side={DoubleSide} />
    </instancedMesh>
  );
}

/** Trofeo con la ficha ganadora girando sobre la plaza. */
export function WinnerShrine({ token }: { token: string }) {
  const ref = useRef<Group>(null);
  const age = useRef(0);
  useFrame((_, dt) => {
    age.current += Math.min(dt, 0.05);
    const t = Math.min(1, age.current / 1.6);
    const ease = 1 - (1 - t) ** 4;
    if (!ref.current) return;
    ref.current.position.y = 1.15 * ease + Math.sin(age.current * 1.2) * 0.05;
    ref.current.rotation.y = age.current * 0.7;
    ref.current.scale.setScalar(0.01 + ease * 1.55);
  });
  return (
    <group ref={ref}>
      <group position-x={-0.42}>
        <Model url={propUrl('trofeo')} />
      </group>
      <group position-x={0.42} scale={1.25}>
        <Model url={tokenUrl(token)} />
      </group>
    </group>
  );
}

export function Effects({ particles }: { particles: number }) {
  return (
    <>
      <Coins />
      <FloatingAmounts />
      <Waves />
      <Confetti count={particles} />
    </>
  );
}
