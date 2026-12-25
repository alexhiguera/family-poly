import type { Dice as DiceValue } from '@fp/game-engine';
import { type Body, Vec3 } from 'cannon-es';
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  type Flight,
  type Frame,
  HZ,
  MODEL_SIZE,
  makeTable,
  type Pair,
  poseOf,
  record,
  relabel,
  relabelBoth,
  SIZE,
  type Table,
  topFace,
} from './dicePhysics.ts';

export interface TrayEvents {
  /** El dedo ha soltado los dados con impulso: toca pedir la tirada al servidor. */
  onThrow(): void;
  onHit(power: number): void;
}
interface Playing {
  flight: Flight;
  start: number;
  rate: number;
  /** null mientras no se sabe el resultado. */
  turn: Pair<Quaternion> | null;
  turnAt: number;
  nextImpact: number;
}

const PITCH = 0.36;
const FOV = 28;
/** Sin respuesta en este tiempo, los dados terminan de caer con el resultado anterior. */
const PATIENCE_MS = 4000;
const IDENTITY = new Quaternion();
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Bandeja de dados del móvil. El dedo los arrastra con física en vivo; al soltarlos se calcula la caída
 * y, cuando llega el resultado del servidor, se gira el modelo en pleno vuelo para que acabe enseñándolo.
 */
export class DiceTray {
  /** Se pueden coger con el dedo. */
  grabbable = false;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.1, 60);
  private readonly dice: Pair<Group> = [new Group(), new Group()];
  private readonly sun = new DirectionalLight('#fff4dc', 2.6);
  private readonly observer: ResizeObserver;
  private values: DiceValue = [3, 4];
  private poses: Pair<Frame>;
  private area = { hw: 1.6, hd: 0.8 };
  private table: Table | null = null;
  private playing: Playing | null = null;
  private pointer: {
    id: number;
    x: number;
    z: number;
    far: number;
    trail: [number, number, number][];
  } | null = null;
  private frame = 0;
  private last = 0;
  private gone = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: TrayEvents,
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.scene.add(new HemisphereLight('#ffffff', '#6d98a5', 2.4), this.sun, ...this.dice);
    this.sun.position.set(-2.4, 5, 1.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.radius = 5;
    const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.34 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.poses = [this.resting(0), this.resting(1)];
    new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .loadAsync('/models/props/dado.glb')
      .then(({ scene }) => {
        if (this.gone) return;
        scene.traverse((o) => {
          o.castShadow = true;
          o.receiveShadow = true;
        });
        scene.scale.multiplyScalar(SIZE / MODEL_SIZE);
        this.dice[0].add(scene);
        this.dice[1].add(scene.clone());
        this.canvas.parentElement!.dataset.listo = '';
        this.wake();
      })
      .catch((e: unknown) => console.warn('No se ha podido cargar el dado:', e));
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas.parentElement!);
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.up);
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.move);
    this.canvas.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('pointercancel', this.up);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  /** Enseña un resultado ya conocido, sin tirada. */
  show(values: DiceValue) {
    this.values = values;
    if (this.playing) {
      if (!this.playing.turn) this.settle(values);
      return;
    }
    if (this.table) return;
    for (const i of [0, 1] as const) {
      const { q } = this.poses[i];
      if (topFace(q) !== values[i]) q.multiply(relabel(q, values[i]));
    }
    this.wake();
  }

  /** Tirada del servidor. Si los dados ya van por el aire, solo les da el resultado. */
  roll(values: DiceValue, ms: number) {
    this.values = values;
    this.drop();
    if (!this.playing || this.playing.turn) {
      const { hw, hd } = this.area;
      this.launch((body) => {
        // Hacia el centro de la bandeja y hacia arriba.
        body.velocity.set(
          -body.position.x * 3 + rand(-hw, hw) * 2,
          2 + hd * 2.4 + rand(0, 1),
          rand(-hd, hd) * 3,
        );
        const spin = () => rand(10, 18) * (Math.random() < 0.5 ? -1 : 1);
        body.angularVelocity.set(spin(), rand(-8, 8), spin());
      });
    }
    const p = this.playing!;
    const done = this.at(p);
    this.settle(values);
    // Si la animación de la tele es más corta que la caída, se acelera lo que falta.
    const left = ((p.flight.frames[0].length - done) / HZ) * 1000;
    p.rate = Math.max(1, left / (ms * 0.85));
    p.start = performance.now() - ((done / HZ) * 1000) / p.rate;
  }

  /** La tirada no se ha aceptado: los dados caen como estaban. */
  cancel() {
    if (this.playing && !this.playing.turn) this.settle(this.values);
  }

  // ── Dedo ────────────────────────────────────────────────────────────────

  private floorPoint(e: PointerEvent): Vector3 {
    const r = this.canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(
      new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2),
      this.camera,
    );
    const point = new Vector3();
    ray.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -0.6), point);
    const { hw, hd } = this.area;
    point.x = MathUtils.clamp(point.x, SIZE - hw, hw - SIZE);
    point.z = MathUtils.clamp(point.z, 0.3 - hd, hd - 0.3);
    return point;
  }

  private readonly down = (e: PointerEvent) => {
    if (!this.grabbable || this.pointer || (this.playing && !this.playing.turn)) return;
    this.canvas.setPointerCapture(e.pointerId);
    const { x, z } = this.floorPoint(e);
    this.pointer = { id: e.pointerId, x, z, far: 0, trail: [[e.timeStamp, x, z]] };
    this.playing = null;
    this.table = this.setTable();
    for (const d of this.table.dice)
      d.addEventListener('collide', (hit: { contact: { getImpactVelocityAlongNormal(): number } }) => {
        const power = Math.abs(hit.contact.getImpactVelocityAlongNormal());
        if (power > 1.5) this.events.onHit(power * 0.6);
      });
    this.last = performance.now();
    this.wake();
  };

  private readonly move = (e: PointerEvent) => {
    const { pointer } = this;
    if (pointer?.id !== e.pointerId) return;
    const { x, z } = this.floorPoint(e);
    pointer.far += Math.hypot(x - pointer.x, z - pointer.z);
    Object.assign(pointer, { x, z });
    pointer.trail = [
      ...pointer.trail.filter(([t]) => e.timeStamp - t < 90),
      [e.timeStamp, x, z] as [number, number, number],
    ];
  };

  private readonly up = (e: PointerEvent) => {
    const { pointer } = this;
    if (pointer?.id !== e.pointerId) return;
    const [t0, x0, z0] = pointer.trail[0]!;
    const dt = Math.max(16, e.timeStamp - t0) / 1000;
    const v = new Vector3((pointer.x - x0) / dt, 0, (pointer.z - z0) / dt);
    // Un toque sin arrastre no cuenta como tirada.
    const thrown = this.grabbable && pointer.far > 0.45 && e.type === 'pointerup';
    this.drop();
    const speed = v.length();
    if (speed < 0.5) v.set(rand(-1, 1), 0, rand(-1, 1));
    v.setLength(thrown ? MathUtils.clamp(speed, 6, 15) : 0.4);
    const spin = thrown ? 9 + v.length() : 1;
    const middle = this.poses[0].p.clone().add(this.poses[1].p).multiplyScalar(0.5);
    this.launch((body) => {
      // Además del impulso, se juntan un poco: chocan entre sí antes de rebotar en los bordes.
      const pull = thrown ? 5 : 0;
      body.velocity.set(
        v.x + (middle.x - body.position.x) * pull,
        thrown ? rand(1.5, 3) : 0,
        v.z + (middle.z - body.position.z) * pull,
      );
      body.angularVelocity.set(
        (v.z / v.length()) * spin + rand(-4, 4),
        rand(-5, 5),
        (-v.x / v.length()) * spin + rand(-4, 4),
      );
    });
    if (thrown) this.events.onThrow();
    else this.settle(this.values);
  };

  private drop() {
    this.pointer = null;
    this.table = null;
  }

  // ── Movimiento ──────────────────────────────────────────────────────────

  private resting(i: 0 | 1): Frame {
    const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), i ? -0.35 : 0.25);
    return {
      p: new Vector3(i ? 0.48 : -0.48, SIZE / 2, i ? 0.08 : -0.06),
      q: q.multiply(relabel(q, this.values[i])),
    };
  }

  private setTable(): Table {
    const table = makeTable(this.area.hw, this.area.hd);
    table.dice.forEach((body, i) => {
      const { p, q } = this.poses[i as 0 | 1];
      body.position.set(p.x, p.y, p.z);
      body.quaternion.set(q.x, q.y, q.z, q.w);
    });
    return table;
  }

  /** Calcula la caída desde donde están los dados. Si alguno queda de canto, varía un poco el impulso. */
  private launch(push: (body: Body) => void) {
    let flight: Flight | null = null;
    for (let k = 0; k < 12 && !flight; k++) {
      const table = this.setTable();
      table.dice.forEach(push);
      flight = record(table, 2.4);
    }
    // Nunca se ha visto fallar doce veces; en ese caso vuelven a su sitio.
    flight ??= {
      frames: [
        [this.poses[0], this.resting(0)],
        [this.poses[1], this.resting(1)],
      ],
      impacts: [],
    };
    const now = performance.now();
    this.playing = { flight, start: now, rate: 1, turn: null, turnAt: now, nextImpact: 0 };
    this.wake();
  }

  private settle(values: DiceValue) {
    if (!this.playing) return;
    this.playing.turn = relabelBoth(this.playing.flight, values);
    this.playing.turnAt = performance.now();
  }

  /** Fotograma del vuelo por el que va. A mitad de camino espera al resultado. */
  private at({ flight, start, rate, turn }: Playing): number {
    const end = flight.frames[0].length - 1;
    const at = ((performance.now() - start) / 1000) * HZ * rate;
    return Math.min(at, turn ? end : end * 0.55);
  }

  private wake() {
    if (this.frame === 0 && !this.gone) this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = () => {
    this.frame = 0;
    if (this.table) this.drag(this.table);
    else if (this.playing) this.fly(this.playing);
    for (const i of [0, 1] as const) {
      this.dice[i].position.copy(this.poses[i].p);
      this.dice[i].quaternion.copy(this.poses[i].q);
    }
    this.renderer.render(this.scene, this.camera);
    // En reposo no se gasta batería.
    if (this.table || this.playing) this.wake();
  };

  private drag(table: Table) {
    const now = performance.now();
    const steps = Math.min(8, Math.max(1, Math.round(((now - this.last) / 1000) * HZ * 2)));
    this.last = now;
    const { x, z } = this.pointer!;
    for (let n = 0; n < steps; n++) {
      table.dice.forEach((body, i) => {
        body.wakeUp();
        const side = i ? 0.33 : -0.33;
        const to = new Vec3(x + side, 0.78 + i * 0.1, z + side * 0.3);
        const v = to.vsub(body.position).scale(13);
        const speed = v.length();
        if (speed > 22) v.scale(22 / speed, v);
        body.velocity.copy(v);
        // Ruedan en el sentido del arrastre y se calman al parar el dedo.
        const w = body.angularVelocity;
        w.x += (v.z * 1.6 - w.x) * 0.08;
        w.z += (-v.x * 1.6 - w.z) * 0.08;
        w.y *= 0.97;
      });
      table.world.step(1 / (HZ * 2));
    }
    this.poses = [poseOf(table.dice[0]), poseOf(table.dice[1])];
  }

  private fly(p: Playing) {
    const { flight } = p;
    const now = performance.now();
    if (!p.turn && now - p.start > PATIENCE_MS) {
      this.settle(this.values);
      p.start = now - (flight.frames[0].length * 0.55 * 1000) / HZ;
    }
    const at = this.at(p);
    const k = Math.floor(at);
    const share = p.turn ? Math.min(1, (now - p.turnAt) / 180) : 0;
    for (const i of [0, 1] as const) {
      const a = flight.frames[i][k]!;
      const b = flight.frames[i][Math.min(k + 1, flight.frames[i].length - 1)]!;
      const q = a.q.clone().slerp(b.q, at - k);
      if (p.turn) q.multiply(IDENTITY.clone().slerp(p.turn[i], share));
      this.poses[i] = { p: a.p.clone().lerp(b.p, at - k), q };
    }
    while (p.nextImpact < flight.impacts.length && flight.impacts[p.nextImpact]!.frame <= at)
      this.events.onHit(flight.impacts[p.nextImpact++]!.power);
    if (p.turn && share === 1 && at >= flight.frames[0].length - 1) this.playing = null;
  }

  // ── Encuadre ────────────────────────────────────────────────────────────

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (w === 0 || h === 0) return;
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setSize(w, h, false);
    // El dado mide siempre lo mismo en pantalla; lo que cambia es cuánta bandeja se ve.
    const die = MathUtils.clamp(Math.min(w * 0.19, h * 0.34), 32, 78);
    const distance = (h * SIZE) / die / (2 * Math.tan(MathUtils.degToRad(FOV / 2)));
    this.camera.aspect = w / h;
    this.camera.position.set(0, Math.cos(PITCH) * distance, Math.sin(PITCH) * distance);
    this.camera.lookAt(0, SIZE / 2, 0);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const ray = new Raycaster();
    const top = new Plane(new Vector3(0, 1, 0), -SIZE);
    const see = (x: number, y: number) => {
      ray.setFromCamera(new Vector2(x, y), this.camera);
      return ray.ray.intersectPlane(top, new Vector3()) ?? new Vector3();
    };
    const near = see(1, -1);
    const far = see(1, 1);
    this.area = {
      hw: Math.max(0.9, Math.min(near.x, far.x) - 0.04),
      hd: Math.max(0.5, Math.min(near.z, -far.z) - 0.04),
    };
    const reach = Math.max(this.area.hw, this.area.hd) + 1;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    this.sun.shadow.camera.updateProjectionMatrix();
    if (!this.playing && !this.table)
      for (const { p } of this.poses) {
        p.x = MathUtils.clamp(p.x, 0.4 - this.area.hw, this.area.hw - 0.4);
        p.z = MathUtils.clamp(p.z, 0.4 - this.area.hd, this.area.hd - 0.4);
      }
    // Cambiar de tamaño borra el lienzo: se repinta ya, sin esperar al siguiente fotograma.
    cancelAnimationFrame(this.frame);
    this.tick();
  }
}
