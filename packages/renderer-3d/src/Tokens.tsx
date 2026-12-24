import type { Player } from '@fp/game-engine';
import { colorHex } from '@fp/shared';
import { useStage } from '@fp/ui';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { type Group, MathUtils, Vector3 } from 'three';
import { hopPhase, tilePose, tokenSlot } from './layout.ts';
import { Model, tokenUrl } from './models.tsx';
import { TOP } from './Ring.tsx';

/** Posición en vivo de cada ficha; la cámara y los efectos la siguen. */
export const tokenPositions = new Map<string, Vector3>();

function slotOf(players: readonly Player[], p: Player, tile = p.position, jail = p.inJail) {
  const here = players.filter(
    (o) => !o.bankrupt && (o.id === p.id || (o.position === tile && (tile !== 10 || o.inJail === jail))),
  );
  return tokenSlot(
    tile,
    here.findIndex((o) => o.id === p.id),
    here.length,
    jail,
  );
}

const HOP = 0.62;

function Token({ player }: { player: Player }) {
  const ref = useRef<Group>(null);
  const body = useRef<Group>(null);
  const live = useMemo(() => {
    const v = new Vector3();
    tokenPositions.set(player.id, v);
    return { pos: v, from: new Vector3(), eventN: -1, ready: false, scale: 1, heading: 0, gone: 0 };
  }, [player.id]);

  useFrame((_, rawDt) => {
    const g = ref.current;
    const b = body.current;
    const { game, current } = useStage.getState();
    const p = game?.players.find((x) => x.id === player.id);
    if (!g || !b || !game || !p) return;
    const dt = Math.min(rawDt, 0.1);

    if (p.bankrupt) {
      live.gone = Math.min(1, live.gone + dt * 0.8);
      g.position.y = TOP - live.gone * 0.9;
      b.rotation.z = live.gone * 1.2;
      g.visible = live.gone < 1;
      return;
    }
    live.gone = 0;
    g.visible = true;
    b.rotation.z = 0;

    const slot = slotOf(game.players, p);
    const e = current?.event;
    let targetHeading = 0;
    let lift = 0;
    let squash = 0;

    if (e && 'player' in e && e.player === p.id && (e.type === 'moved' || e.type === 'jailed')) {
      if (live.eventN !== e.n) {
        live.eventN = e.n;
        live.from.copy(live.pos);
      }
      const progress = MathUtils.clamp((performance.now() - current.start) / current.duration, 0, 1);
      if (e.type === 'moved') {
        const steps = e.steps;
        const dir = Math.sign(steps) || 1;
        const { index, t, done } = hopPhase(progress, steps);
        const last = Math.abs(steps) - 1;
        const a = tilePose(e.from + index * dir);
        const c = tilePose(e.from + (index + 1) * dir);
        const end = slotOf(game.players, p, e.to, false);
        const sx = index === 0 ? live.from.x : a.x;
        const sz = index === 0 ? live.from.z : a.z;
        const ex = index === last ? end.x : c.x;
        const ez = index === last ? end.z : c.z;
        // Aceleración suave dentro de cada salto, sin parar del todo entre ellos.
        const k = MathUtils.lerp(t, t * t * (3 - 2 * t), 0.55);
        live.pos.x = MathUtils.lerp(sx, ex, k);
        live.pos.z = MathUtils.lerp(sz, ez, k);
        lift = done ? 0 : HOP * 4 * t * (1 - t) * (index === last ? 1.15 : 1);
        squash = done ? 0 : t < 0.12 ? (0.12 - t) / 0.12 : t > 0.9 ? (t - 0.9) / 0.1 : 0;
        targetHeading = Math.atan2(ex - sx, ez - sz);
        live.scale = MathUtils.damp(live.scale, index === last && t > 0.5 ? end.scale : 1, 8, dt);
      } else {
        const t = MathUtils.smootherstep(progress, 0.06, 0.72);
        live.pos.x = MathUtils.lerp(live.from.x, slot.x, t);
        live.pos.z = MathUtils.lerp(live.from.z, slot.z, t);
        lift = Math.sin(t * Math.PI) * 2.6;
        targetHeading = t * Math.PI * 4;
        live.heading = targetHeading;
        live.scale = MathUtils.damp(live.scale, slot.scale, 5, dt);
      }
      live.ready = true;
    } else if (!live.ready) {
      live.pos.set(slot.x, TOP, slot.z);
      live.scale = slot.scale;
      live.ready = true;
    } else {
      // Recolocación suave cuando otra ficha llega o se va.
      live.pos.x = MathUtils.damp(live.pos.x, slot.x, 7, dt);
      live.pos.z = MathUtils.damp(live.pos.z, slot.z, 7, dt);
      live.scale = MathUtils.damp(live.scale, slot.scale, 7, dt);
    }

    let turn = targetHeading - live.heading;
    turn = ((((turn + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
    live.heading += turn * (1 - Math.exp(-11 * dt));
    live.pos.y = TOP + lift;

    const active = game.turn.playerId === p.id && !game.result;
    const breathe = active && lift === 0 ? Math.sin(performance.now() / 260) * 0.012 : 0;
    g.position.copy(live.pos);
    g.scale.setScalar(live.scale * 1.12);
    b.rotation.y = live.heading;
    b.rotation.x = lift > 0 ? 0.12 * Math.min(1, lift / HOP) : 0;
    b.scale.set(1 + squash * 0.1, 1 - squash * 0.16 + breathe, 1 + squash * 0.1);
  });

  return (
    <group ref={ref}>
      <mesh position-y={0.012} receiveShadow>
        <cylinderGeometry args={[0.335, 0.335, 0.02, 40]} />
        <meshStandardMaterial color={colorHex(player.color)} roughness={0.4} />
      </mesh>
      <group ref={body} position-y={0.02}>
        <Model url={tokenUrl(player.token)} />
      </group>
    </group>
  );
}

export function Tokens() {
  const players = useStage((s) => s.game?.players);
  return players?.map((p) => <Token key={p.id} player={p} />);
}
