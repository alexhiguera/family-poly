import type { Dice as DiceValue } from '@fp/game-engine';
import { seededRng } from '@fp/game-engine';
import { useStage } from '@fp/ui';
import { useFrame } from '@react-three/fiber';
import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from 'cannon-es';
import { useRef } from 'react';
import { type Group, MathUtils, Quaternion, Vector3 } from 'three';
import { Model, propUrl } from './models.tsx';
import { PLAZA } from './placements.ts';

const SIZE = 0.52;
const MODEL_SIZE = 0.34;
/** Cara del modelo que lleva cada número (ejes glTF). */
const FACE: Record<number, Vector3> = {
  1: new Vector3(0, 1, 0),
  6: new Vector3(0, -1, 0),
  2: new Vector3(0, 0, 1),
  5: new Vector3(0, 0, -1),
  3: new Vector3(1, 0, 0),
  4: new Vector3(-1, 0, 0),
};

interface Frame {
  p: Vector3;
  q: Quaternion;
}
export interface Throw {
  frames: [Frame[], Frame[]];
}

const HZ = 60;
const AXES = [1, 2, 3, 4, 5, 6].map((n) => FACE[n]!);

/** Eje del cubo que ha quedado hacia arriba y cuánto se aparta de la vertical. */
function upAxis(q: Quaternion): { axis: Vector3; dot: number } {
  const up = new Vector3(0, 1, 0).applyQuaternion(q.clone().invert());
  let best = AXES[0]!;
  for (const a of AXES) if (a.dot(up) > best.dot(up)) best = a;
  return { axis: best, dot: best.dot(up) };
}

function simulate(seed: number): Throw | null {
  const rng = seededRng(seed);
  const r = (a: number, b: number) => a + (rng.int(1000) / 1000) * (b - a);
  const world = new World({ gravity: new Vec3(0, -26, 0), allowSleep: true });
  world.defaultContactMaterial.friction = 0.25;
  const dieMaterial = new Material('dado');
  const floorMaterial = new Material('plaza');
  world.addContactMaterial(
    new ContactMaterial(dieMaterial, floorMaterial, { friction: 0.32, restitution: 0.42 }),
  );
  world.addContactMaterial(
    new ContactMaterial(dieMaterial, dieMaterial, { friction: 0.1, restitution: 0.4 }),
  );
  const plane = (x: number, y: number, z: number, axis: Vec3, angle: number) => {
    const body = new Body({ mass: 0, material: floorMaterial, shape: new Plane() });
    body.position.set(x, y, z);
    body.quaternion.setFromAxisAngle(axis, angle);
    world.addBody(body);
  };
  const [hw, hd] = [PLAZA.w / 2, PLAZA.d / 2];
  plane(0, 0, 0, new Vec3(1, 0, 0), -Math.PI / 2);
  plane(-hw, 0, 0, new Vec3(0, 1, 0), Math.PI / 2);
  plane(hw, 0, 0, new Vec3(0, 1, 0), -Math.PI / 2);
  plane(0, 0, -hd, new Vec3(0, 1, 0), 0);
  plane(0, 0, hd, new Vec3(0, 1, 0), Math.PI);
  const dice = [0, 1].map((i) => {
    const body = new Body({
      mass: 1,
      material: dieMaterial,
      shape: new Box(new Vec3(SIZE / 2, SIZE / 2, SIZE / 2)),
      allowSleep: true,
      sleepSpeedLimit: 0.25,
      sleepTimeLimit: 0.12,
      angularDamping: 0.12,
      linearDamping: 0.05,
    });
    body.position.set(hw - 0.35 - i * 0.12, 1.5 + i * 0.62, (i ? -0.24 : 0.24) + r(-0.04, 0.04));
    body.quaternion.setFromEuler(r(0, 6), r(0, 6), r(0, 6));
    body.velocity.set(r(-5.2, -3.6), r(-0.5, 1.2), r(-1.4, 1.4));
    body.angularVelocity.set(r(-15, 15), r(-10, 10), r(9, 20));
    world.addBody(body);
    return body;
  });
  const frames: [Frame[], Frame[]] = [[], []];
  for (let step = 0; step < 3 * HZ * 2; step++) {
    world.step(1 / (HZ * 2));
    if (step % 2 === 0)
      dice.forEach((d, i) => {
        frames[i as 0 | 1].push({
          p: new Vector3(d.position.x, d.position.y, d.position.z),
          q: new Quaternion(d.quaternion.x, d.quaternion.y, d.quaternion.z, d.quaternion.w),
        });
      });
    if (dice.every((d) => d.sleepState === Body.SLEEPING)) break;
  }
  const flat = frames.every((f) => {
    const last = f.at(-1)!;
    return upAxis(last.q).dot > 0.995 && Math.abs(last.p.y - SIZE / 2) < 0.03;
  });
  return flat ? { frames } : null;
}

/**
 * Lanza los dados con física real y los etiqueta después: como el cubo es simétrico, basta con girar
 * el modelo para que la cara que queda arriba sea el resultado del servidor.
 */
export function throwDice(seed: number, value: DiceValue): Throw {
  let result: Throw | null = null;
  for (let k = 0; !result && k < 40; k++) result = simulate(seed * 101 + k);
  if (!result) throw new Error('Los dados no se han asentado');
  result.frames.forEach((frames, i) => {
    const { axis } = upAxis(frames.at(-1)!.q);
    const relabel = new Quaternion().setFromUnitVectors(FACE[value[i as 0 | 1]]!, axis);
    for (const f of frames) f.q.multiply(relabel);
  });
  return result;
}

/** Número que queda arriba al final; lo usan las pruebas. */
export function topFace(q: Quaternion): number {
  const { axis } = upAxis(q);
  return Number(Object.entries(FACE).find(([, v]) => v.dot(axis) > 0.9)![0]);
}

export function Dice() {
  const group = useRef<Group>(null);
  const roll = useRef<{ key: number; data: Throw | null }>({ key: -1, data: null });
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const { game, current } = useStage.getState();
    const dice = game?.turn.lastDice;
    g.visible = Boolean(dice) && !game?.result;
    if (!dice || !game) return;
    const e = current?.event;
    const rolling = e?.type === 'diceRolled';
    if (rolling && roll.current.key !== e.n) roll.current = { key: e.n, data: throwDice(e.n, e.dice) };
    else if (!rolling) {
      // Al entrar a mitad de partida los dados ya están posados.
      const shown = roll.current.data;
      const matches = shown?.frames.every((f, i) => topFace(f.at(-1)!.q) === dice[i as 0 | 1]);
      if (!matches) roll.current = { key: -2, data: throwDice(game.turn.number + 1, dice) };
    }
    const { data } = roll.current;
    if (!data) return;
    const share = 0.74;
    const t = rolling
      ? MathUtils.clamp((performance.now() - current!.start) / (current!.duration * share), 0, 1)
      : 1;
    data.frames.forEach((frames, i) => {
      const at = t * (frames.length - 1);
      const k = Math.floor(at);
      const a = frames[k]!;
      const b = frames[Math.min(frames.length - 1, k + 1)]!;
      const die = g.children[i]!;
      die.position.lerpVectors(a.p, b.p, at - k);
      die.quaternion.slerpQuaternions(a.q, b.q, at - k);
    });
  });
  return (
    <group ref={group} position={[PLAZA.x, 0.012, PLAZA.z]}>
      {[0, 1].map((i) => (
        <group key={i}>
          <group scale={SIZE / MODEL_SIZE}>
            <Model url={propUrl('dado')} />
          </group>
        </group>
      ))}
    </group>
  );
}
