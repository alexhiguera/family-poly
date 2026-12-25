import type { Dice as DiceValue } from '@fp/game-engine';
import { seededRng } from '@fp/game-engine';
import { useStage } from '@fp/ui';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { type Group, MathUtils } from 'three';
import { type Flight, MODEL_SIZE, makeTable, record, relabelBoth, SIZE, topFace } from './dicePhysics.ts';
import { Model, propUrl } from './models.tsx';
import { PLAZA } from './placements.ts';

function simulate(seed: number): Flight | null {
  const rng = seededRng(seed);
  const r = (a: number, b: number) => a + (rng.int(1000) / 1000) * (b - a);
  const hw = PLAZA.w / 2;
  const table = makeTable(hw, PLAZA.d / 2);
  table.dice.forEach((body, i) => {
    body.position.set(hw - 0.35 - i * 0.12, 1.5 + i * 0.62, (i ? -0.24 : 0.24) + r(-0.04, 0.04));
    body.quaternion.setFromEuler(r(0, 6), r(0, 6), r(0, 6));
    body.velocity.set(r(-5.2, -3.6), r(-0.5, 1.2), r(-1.4, 1.4));
    body.angularVelocity.set(r(-15, 15), r(-10, 10), r(9, 20));
  });
  return record(table, 3);
}

/**
 * Lanza los dados con física real y los etiqueta después: como el cubo es simétrico, basta con girar
 * el modelo para que la cara que queda arriba sea el resultado del servidor.
 */
export function throwDice(seed: number, value: DiceValue): Flight {
  let result: Flight | null = null;
  for (let k = 0; !result && k < 40; k++) result = simulate(seed * 101 + k);
  if (!result) throw new Error('Los dados no se han asentado');
  const turn = relabelBoth(result, value);
  result.frames.forEach((frames, i) => {
    for (const f of frames) f.q.multiply(turn[i as 0 | 1]);
  });
  return result;
}

export function Dice() {
  const group = useRef<Group>(null);
  const roll = useRef<{ key: number; data: Flight | null }>({ key: -1, data: null });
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
