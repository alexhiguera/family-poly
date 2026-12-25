import type { Dice as DiceValue } from '@fp/game-engine';
import { Body, Box, ContactMaterial, Material, Plane, Vec3, World } from 'cannon-es';
import { Quaternion, Vector3 } from 'three';

/** Física de los dados, común a la plaza de la tele y a la bandeja del móvil. */
export const SIZE = 0.52;
export const MODEL_SIZE = 0.34;
export const GRAVITY = -26;
export const HZ = 60;

/** Cara del modelo que lleva cada número (ejes glTF). */
const FACE: Record<number, Vector3> = {
  1: new Vector3(0, 1, 0),
  6: new Vector3(0, -1, 0),
  2: new Vector3(0, 0, 1),
  5: new Vector3(0, 0, -1),
  3: new Vector3(1, 0, 0),
  4: new Vector3(-1, 0, 0),
};
const AXES = Object.values(FACE);

export interface Frame {
  p: Vector3;
  q: Quaternion;
}
export type Pair<T> = [T, T];
export interface Impact {
  frame: number;
  /** Velocidad del choque. */
  power: number;
}
export interface Flight {
  frames: Pair<Frame[]>;
  impacts: Impact[];
}

/** Eje del cubo que ha quedado hacia arriba y cuánto se aparta de la vertical. */
function upAxis(q: Quaternion): { axis: Vector3; dot: number } {
  const up = new Vector3(0, 1, 0).applyQuaternion(q.clone().invert());
  let best = AXES[0]!;
  for (const a of AXES) if (a.dot(up) > best.dot(up)) best = a;
  return { axis: best, dot: best.dot(up) };
}

/** Número que queda arriba. */
export function topFace(q: Quaternion): number {
  const { axis } = upAxis(q);
  return Number(Object.entries(FACE).find(([, v]) => v.dot(axis) > 0.9)![0]);
}

/** Giro propio que hay que dar al modelo para que, acabando en `last`, enseñe `value`. */
export const relabel = (last: Quaternion, value: number): Quaternion =>
  new Quaternion().setFromUnitVectors(FACE[value]!, upAxis(last).axis);

export const relabelBoth = (flight: Flight, value: DiceValue): Pair<Quaternion> => [
  relabel(flight.frames[0].at(-1)!.q, value[0]),
  relabel(flight.frames[1].at(-1)!.q, value[1]),
];

export const poseOf = (b: Body): Frame => ({
  p: new Vector3(b.position.x, b.position.y, b.position.z),
  q: new Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w),
});

export interface Table {
  world: World;
  dice: Pair<Body>;
}

/** Suelo y cuatro paredes de medio ancho `hw` y medio fondo `hd`, con dos dados. */
export function makeTable(hw: number, hd: number): Table {
  const world = new World({ gravity: new Vec3(0, GRAVITY, 0), allowSleep: true });
  world.defaultContactMaterial.friction = 0.25;
  const dieMaterial = new Material('dado');
  const floorMaterial = new Material('plaza');
  world.addContactMaterial(
    new ContactMaterial(dieMaterial, floorMaterial, { friction: 0.32, restitution: 0.42 }),
  );
  world.addContactMaterial(
    new ContactMaterial(dieMaterial, dieMaterial, { friction: 0.1, restitution: 0.4 }),
  );
  const plane = (x: number, z: number, axis: Vec3, angle: number) => {
    const body = new Body({ mass: 0, material: floorMaterial, shape: new Plane() });
    body.position.set(x, 0, z);
    body.quaternion.setFromAxisAngle(axis, angle);
    world.addBody(body);
  };
  plane(0, 0, new Vec3(1, 0, 0), -Math.PI / 2);
  plane(-hw, 0, new Vec3(0, 1, 0), Math.PI / 2);
  plane(hw, 0, new Vec3(0, 1, 0), -Math.PI / 2);
  plane(0, -hd, new Vec3(0, 1, 0), 0);
  plane(0, hd, new Vec3(0, 1, 0), Math.PI);
  const die = () => {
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
    world.addBody(body);
    return body;
  };
  return { world, dice: [die(), die()] };
}

/** Avanza hasta que los dados se paran y anota el recorrido; null si alguno no queda plano. */
export function record({ world, dice }: Table, seconds: number): Flight | null {
  const frames: Pair<Frame[]> = [[], []];
  const impacts: Impact[] = [];
  const hit = (e: { contact: { getImpactVelocityAlongNormal(): number } }) => {
    const power = Math.abs(e.contact.getImpactVelocityAlongNormal());
    const frame = frames[0].length;
    if (power > 0.8 && frame - (impacts.at(-1)?.frame ?? -9) > 2) impacts.push({ frame, power });
  };
  for (const d of dice) d.addEventListener('collide', hit);
  for (let step = 0; step < seconds * HZ * 2; step++) {
    if (step % 2 === 0) for (const i of [0, 1] as const) frames[i].push(poseOf(dice[i]));
    world.step(1 / (HZ * 2));
    if (dice.every((d) => d.sleepState === Body.SLEEPING)) break;
  }
  for (const i of [0, 1] as const) frames[i].push(poseOf(dice[i]));
  const flat = frames.every((f) => {
    const last = f.at(-1)!;
    return upAxis(last.q).dot > 0.995 && Math.abs(last.p.y - SIZE / 2) < 0.03;
  });
  return flat ? { frames, impacts } : null;
}
