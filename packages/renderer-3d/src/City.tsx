import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DataTexture,
  ExtrudeGeometry,
  type Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  MeshStandardMaterial,
  RepeatWrapping,
  RGBAFormat,
  Shape,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { bridgeAt, INNER, RIVER_SAMPLES, WATER_Y } from './layout.ts';
import { cityUrl, Instances, Model } from './models.tsx';
import { CITY, PLAZA, TREES } from './placements.ts';
import type { QualitySettings } from './quality.ts';
import { heightAt, scatterSurroundings, terrainGeometry } from './terrain.ts';

const ROAD = 4.17;

// ─── Suelo ─────────────────────────────────────────────────────────────────

function bankPoints(sign: 1 | -1): [number, number][] {
  const inside = RIVER_SAMPLES.map((s): [number, number] => [
    s.x + s.nx * s.half * sign,
    s.z + s.nz * s.half * sign,
  ]).filter(([x, z]) => Math.abs(x) <= INNER && Math.abs(z) <= INNER);
  inside[0]![0] = -INNER;
  inside[inside.length - 1]![1] = -INNER;
  return inside;
}

function slab(points: [number, number][]): ExtrudeGeometry {
  const shape = new Shape();
  points.forEach(([x, z], i) => {
    if (i === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  const g = new ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, -0.6, 0);
  return g;
}

/** Plano de la ciudad: aceras, calzadas, césped, plaza y vías, pintado en coordenadas del mundo. */
function paintGround(px: number, anisotropy: number): Texture {
  const size = INNER * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * px);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(px, px);
  ctx.translate(INNER, INNER);
  ctx.fillStyle = '#d8cfb9';
  ctx.fillRect(-INNER, -INNER, size, size);
  ctx.strokeStyle = 'rgba(120,105,75,0.16)';
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  for (let i = -INNER; i <= INNER; i += 0.12) {
    ctx.moveTo(i, -INNER);
    ctx.lineTo(i, INNER);
    ctx.moveTo(-INNER, i);
    ctx.lineTo(INNER, i);
  }
  ctx.stroke();
  const lawn = (x: number, z: number, w: number, d: number) => {
    ctx.fillStyle = '#86b55a';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, z - d / 2, w, d, 0.12);
    ctx.fill();
    ctx.strokeStyle = '#f0e7cd';
    ctx.lineWidth = 0.025;
    ctx.stroke();
  };
  for (const [x, z, w, d] of [
    [-1.9, 3.66, 0.62, 0.42],
    [-3.0, 2.5, 0.28, 1.4],
    [0.32, -0.4, 1.25, 1.35],
    [1.34, -2.5, 0.95, 1.1],
    [-2.25, 1.88, 0.75, 0.62],
    [0.92, -1.62, 0.7, 0.34],
    [-0.9, -2.2, 0.9, 0.24],
    [2.98, -2.4, 1.3, 0.85],
    [1.5, 3.68, 0.2, 0.3],
    [3.1, 1.85, 0.4, 0.5],
    [2.6, -0.95, 0.4, 0.3],
  ] as const)
    lawn(x, z, w, d);

  // Vía del tranvía sobre hierba, siguiendo la orilla.
  const track = (offset: number, width: number, style: string, dash: number[] = []) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    for (const s of RIVER_SAMPLES) ctx.lineTo(s.x + s.nx * offset, s.z + s.nz * offset);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  track(TRAM_OFFSET, 0.23, '#7cae52');
  track(TRAM_OFFSET, 0.13, 'rgba(90,75,55,0.5)', [0.025, 0.05]);
  track(TRAM_OFFSET - 0.045, 0.014, '#5d666b');
  track(TRAM_OFFSET + 0.045, 0.014, '#5d666b');
  for (const side of [1, -1]) track(side * 0.5, 0.05, '#f3ead2');

  // Calzada perimetral.
  const ring = (r: number, width: number, style: string, dash: number[] = []) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.roundRect(-r, -r, r * 2, r * 2, 0.42);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  ring(ROAD, 0.52, '#efe6cf');
  ring(ROAD, 0.44, '#59656b');
  ring(ROAD, 0.014, '#f7f3e4', [0.1, 0.09]);
  ctx.fillStyle = '#f4f0e2';
  for (const [x, z, vertical] of [
    [0, ROAD, 1],
    [-ROAD, 1.6, 0],
    [ROAD, 1.0, 0],
    [-1.6, -ROAD, 1],
    [2.1, ROAD, 1],
    [ROAD, -2.7, 0],
  ] as const)
    for (let k = -3; k <= 3; k++)
      if (vertical) ctx.fillRect(x + k * 0.055 - 0.016, z - 0.2, 0.032, 0.4);
      else ctx.fillRect(x - 0.2, z + k * 0.055 - 0.016, 0.4, 0.032);

  // Plaza de los dados: rosa de los vientos en dos piedras.
  const { x, z, w, d } = PLAZA;
  ctx.save();
  ctx.translate(x, z);
  ctx.fillStyle = '#ecdfc0';
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 0.1, -d / 2 - 0.06, w + 0.2, d + 0.12, 0.16);
  ctx.fill();
  ctx.strokeStyle = '#b4583f';
  ctx.lineWidth = 0.035;
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 ? '#e2cfa4' : '#d9b98a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.ellipse(0, 0, 0.98, 0.52, 0, (i * Math.PI) / 6, ((i + 1) * Math.PI) / 6);
    ctx.fill();
  }
  ctx.strokeStyle = '#b4583f';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.98, 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.repeat.set(1 / size, 1 / size);
  texture.offset.set(0.5, 0.5);
  return texture;
}

function Ground({ q }: { q: QualitySettings }) {
  const { geometries, materials } = useMemo(() => {
    const north: [number, number][] = [...bankPoints(-1), [-INNER, -INNER]];
    const south: [number, number][] = [...bankPoints(1), [INNER, -INNER], [INNER, INNER], [-INNER, INNER]];
    const top = new MeshStandardMaterial({ map: paintGround(Math.min(420, q.boardPx), 8), roughness: 0.92 });
    const wall = new MeshStandardMaterial({ color: '#b9ab8c', roughness: 0.95 });
    return { geometries: [slab(north), slab(south)], materials: [top, wall] };
  }, [q.boardPx]);
  useEffect(
    () => () => {
      for (const g of geometries) g.dispose();
      materials[0]!.map?.dispose();
      for (const m of materials) m.dispose();
    },
    [geometries, materials],
  );
  return geometries.map((g, i) => <mesh key={i} geometry={g} material={materials} receiveShadow />);
}

// ─── Agua ──────────────────────────────────────────────────────────────────

/** Mapa de normales que casa en los bordes, sumando ondas de periodo entero. */
function waterNormals(size = 256): DataTexture {
  const waves = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.399;
    const k = 2 + (i % 9);
    return { kx: Math.round(Math.cos(a) * k), ky: Math.round(Math.sin(a) * k), phase: i * 1.7, amp: 1 / k };
  });
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let dx = 0;
      let dy = 0;
      for (const w of waves) {
        const c = Math.cos(((w.kx * x + w.ky * y) / size) * Math.PI * 2 + w.phase) * w.amp;
        dx += c * w.kx;
        dy += c * w.ky;
      }
      const n = Math.hypot(dx * 0.16, dy * 0.16, 1);
      data.set(
        [((-dx * 0.16) / n) * 127 + 128, ((-dy * 0.16) / n) * 127 + 128, (1 / n) * 127 + 128, 255],
        (y * size + x) * 4,
      );
    }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

function River() {
  const { geometry, material, second } = useMemo(() => {
    const n = RIVER_SAMPLES.length;
    const position = new Float32Array(n * 6);
    const uv = new Float32Array(n * 4);
    const index: number[] = [];
    let length = 0;
    RIVER_SAMPLES.forEach((s, i) => {
      const previous = RIVER_SAMPLES[i - 1];
      if (previous) length += Math.hypot(s.x - previous.x, s.z - previous.z);
      const half = s.half + 0.3;
      position.set(
        [s.x - s.nx * half, WATER_Y, s.z - s.nz * half, s.x + s.nx * half, WATER_Y, s.z + s.nz * half],
        i * 6,
      );
      uv.set([0, length * 0.55, half * 1.1, length * 0.55], i * 4);
      if (i < n - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(position, 3));
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    const normals = waterNormals();
    const shared = { value: 0 };
    const m = new MeshStandardMaterial({
      color: '#2b8c98',
      roughness: 0.13,
      metalness: 0.12,
      normalMap: normals,
    });
    m.normalScale.set(0.55, 0.55);
    // Segunda capa de ondas cruzadas para que el agua no parezca una textura que se desliza.
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = shared;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 w1 = texture2D(normalMap, vNormalMapUv + vec2(0.012, -0.05) * uTime).xyz * 2.0 - 1.0;
           vec3 w2 = texture2D(normalMap, vNormalMapUv.yx * 1.7 + vec2(-0.031, 0.018) * uTime).xyz * 2.0 - 1.0;
           vec3 mapN = normalize(vec3((w1.xy + w2.xy) * normalScale, w1.z + w2.z));
           normal = normalize(tbn * mapN);`,
        );
    };
    return { geometry: g, material: m, second: shared };
  }, []);
  useFrame((_, dt) => {
    second.value = (second.value + Math.min(dt, 0.1)) % 1000;
  });
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

/** Calzada que salva la ría en el anillo de circulación. */
function RoadDecks() {
  const { deck, geometry } = useMemo(
    () => ({
      deck: new MeshStandardMaterial({ color: '#59656b', roughness: 0.9 }),
      geometry: new BoxGeometry(1, 0.09, 1),
    }),
    [],
  );
  const left = bridgeAt(-ROAD, 0);
  const top = bridgeAt(2.8, -ROAD);
  return (
    <>
      <mesh
        geometry={geometry}
        material={deck}
        position={[-ROAD, -0.046, left.z]}
        scale={[0.46, 1, 1.12]}
        receiveShadow
        castShadow
      />
      <mesh
        geometry={geometry}
        material={deck}
        position={[top.x, -0.046, -ROAD]}
        scale={[1.16, 1, 0.46]}
        receiveShadow
        castShadow
      />
    </>
  );
}

// ─── Vida en la ciudad ─────────────────────────────────────────────────────

const TRAM_OFFSET = 0.62;

/** Recorrido cerrado de esquinas redondeadas; `s` en unidades de longitud. */
function loop(s: number, r: number, target: { x: number; z: number; ry: number }) {
  const c = 0.42;
  const straight = (r - c) * 2;
  const arc = (Math.PI / 2) * c;
  const total = 4 * (straight + arc);
  let d = MathUtils.euclideanModulo(s, total);
  let quarter = 0;
  while (d > straight + arc) {
    d -= straight + arc;
    quarter++;
  }
  let x: number;
  let z: number;
  let heading: number;
  if (d < straight) {
    x = -(r - c) + d;
    z = r;
    heading = Math.PI / 2;
  } else {
    const a = (d - straight) / c;
    x = r - c + Math.sin(a) * c;
    z = r - c + Math.cos(a) * c;
    heading = Math.PI / 2 + a;
  }
  for (let i = 0; i < quarter; i++) [x, z] = [z, -x];
  target.x = x;
  target.z = z;
  target.ry = heading + (quarter * Math.PI) / 2;
}

const CARS = ['coche_1', 'taxi', 'autobus', 'coche_2', 'coche_3', 'coche_1', 'coche_2', 'taxi'];

function Vehicles({ count }: { count: number }) {
  const group = useRef<Group>(null);
  const cars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const forward = i % 2 === 0;
        const model = CARS[i % CARS.length]!;
        return {
          model,
          forward,
          r: forward ? ROAD + 0.105 : ROAD - 0.105,
          // Mismo ritmo por carril: así nunca se alcanzan.
          speed: forward ? 0.52 : 0.44,
          start: (i / count) * 32 + (i % 3) * 0.4,
          s: model === 'autobus' ? 0.82 : 0.95,
        };
      }),
    [count],
  );
  const pose = useRef({ x: 0, z: 0, ry: 0 });
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current?.children.forEach((child, i) => {
      const car = cars[i];
      if (!car) return;
      const s = car.start + t * car.speed;
      loop(car.forward ? s : -s, car.r, pose.current);
      child.position.set(pose.current.x, 0.002, pose.current.z);
      child.rotation.y = pose.current.ry + (car.forward ? 0 : Math.PI);
    });
  });
  return (
    <group ref={group}>
      {cars.map((car, i) => (
        <group key={i} scale={car.s}>
          <Model url={cityUrl(car.model)} />
        </group>
      ))}
    </group>
  );
}

function sampleRiver(u: number, offset: number, target: { x: number; z: number; ry: number }) {
  const f = MathUtils.clamp(u, 0, 1) * (RIVER_SAMPLES.length - 1);
  const i = Math.min(RIVER_SAMPLES.length - 2, Math.floor(f));
  const a = RIVER_SAMPLES[i]!;
  const b = RIVER_SAMPLES[i + 1]!;
  const k = f - i;
  const nx = MathUtils.lerp(a.nx, b.nx, k);
  const nz = MathUtils.lerp(a.nz, b.nz, k);
  target.x = MathUtils.lerp(a.x, b.x, k) + nx * offset;
  target.z = MathUtils.lerp(a.z, b.z, k) + nz * offset;
  // La tangente es la normal girada 90°.
  target.ry = Math.atan2(nz, -nx);
}

const uAt = (test: (s: { x: number; z: number }) => boolean) =>
  RIVER_SAMPLES.findIndex(test) / (RIVER_SAMPLES.length - 1);
const TRAM_FROM = uAt((s) => s.x > -3.35);
const TRAM_TO = uAt((s) => s.z < -3.25);

function Tram() {
  const ref = useRef<Group>(null);
  const pose = useRef({ x: 0, z: 0, ry: 0 });
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    // Va y vuelve con parada en cada extremo.
    const period = 46;
    const phase = (clock.elapsedTime % period) / period;
    const half = phase < 0.5 ? phase * 2 : 2 - phase * 2;
    const travel = MathUtils.smootherstep(half, 0.08, 0.92);
    sampleRiver(MathUtils.lerp(TRAM_FROM, TRAM_TO, travel), TRAM_OFFSET, pose.current);
    g.position.set(pose.current.x, 0, pose.current.z);
    g.rotation.y = pose.current.ry;
  });
  return (
    <group ref={ref} scale={0.82}>
      <Model url={cityUrl('tranvia_urbano')} />
    </group>
  );
}

const BOATS = [
  { model: 'barco_ria', period: 150, start: 0.42, offset: 0.13, s: 0.78, dir: 1 },
  { model: 'gabarra', period: 210, start: 0.15, offset: -0.18, s: 0.7, dir: -1 },
  { model: 'trainera', period: 120, start: 0.66, offset: 0.02, s: 0.72, dir: 1 },
] as const;

function Boats() {
  const group = useRef<Group>(null);
  const pose = useRef({ x: 0, z: 0, ry: 0 });
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current?.children.forEach((child, i) => {
      const b = BOATS[i];
      if (!b) return;
      const u = (b.start + t / b.period) % 1;
      sampleRiver(b.dir > 0 ? u : 1 - u, b.offset, pose.current);
      child.position.set(pose.current.x, WATER_Y - 0.03 + Math.sin(t * 1.3 + i) * 0.008, pose.current.z);
      child.rotation.set(
        Math.sin(t * 0.9 + i) * 0.02,
        pose.current.ry + (b.dir > 0 ? 0 : Math.PI),
        Math.sin(t * 1.1 + i) * 0.03,
      );
    });
  });
  return (
    <group ref={group}>
      {BOATS.map((b) => (
        <group key={b.model} scale={b.s}>
          <Model url={cityUrl(b.model)} />
        </group>
      ))}
    </group>
  );
}

/** Funicular que sube a Artxanda por detrás del tablero. */
const FUNICULAR = { x: 7.4, from: -7.6, to: -11.1 };
function Funicular() {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const k = (Math.sin(clock.elapsedTime * 0.16) + 1) / 2;
    const z = MathUtils.lerp(FUNICULAR.from, FUNICULAR.to, MathUtils.smoothstep(k, 0.05, 0.95));
    g.position.set(FUNICULAR.x, heightAt(FUNICULAR.x, z) + 0.03, z);
  });
  return (
    <group ref={ref}>
      <Model url={cityUrl('funicular_vagon')} />
    </group>
  );
}

// ─── Alrededores ───────────────────────────────────────────────────────────

function Surroundings({ q, festive }: { q: QualitySettings; festive: boolean }) {
  const terrain = useMemo(
    () => terrainGeometry(q.surroundings > 0.5 ? 190 : 110, festive),
    [q.surroundings, festive],
  );
  const items = useMemo(() => scatterSurroundings(q.surroundings), [q.surroundings]);
  useEffect(() => () => terrain.dispose(), [terrain]);
  const far = bridgeAt(-8.4, -0.2);
  return (
    <>
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.96} />
      </mesh>
      {Object.entries(items).map(([name, list]) => (
        <Instances key={name} url={cityUrl(name)} items={list} castShadow={q.shadows > 1024} />
      ))}
      <Instances url={cityUrl('puente_colgante')} items={[{ ...far, y: -0.32, s: 1.1 }]} />
      <Instances
        url={cityUrl('caserio')}
        items={[
          { x: 8.2, z: -11.6, y: heightAt(8.2, -11.6) - 0.04, ry: 0.3 },
          { x: 6.5, z: -12, y: heightAt(6.5, -12) - 0.04, ry: -0.4 },
        ]}
      />
      <Promenade />
    </>
  );
}

/** Baldosa de Bilbao: roseta de cuatro pétalos con sus acanaladuras. */
function tileTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#d9cdb0';
  c.fillRect(0, 0, size, size);
  c.strokeStyle = '#b3a37d';
  c.lineWidth = 5;
  c.strokeRect(0, 0, size, size);
  c.lineWidth = 6;
  for (const [x, y] of [
    [44, 44],
    [84, 44],
    [44, 84],
    [84, 84],
  ] as const) {
    c.beginPath();
    c.arc(x, y, 19, 0, Math.PI * 2);
    c.stroke();
  }
  c.fillStyle = '#b3a37d';
  c.beginPath();
  c.arc(64, 64, 8, 0, Math.PI * 2);
  c.fill();
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(3.2, 3.2);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Paseo delante del tablero. */
const WALK = { z: 7, width: 13, depth: 0.86, y: -0.325 };
const PROMENADE = {
  farola: Array.from({ length: 9 }, (_, i) => ({ x: -6 + i * 1.5, z: 7.34, y: -0.33 })),
  banco: Array.from({ length: 4 }, (_, i) => ({ x: -4.5 + i * 3, z: 7.16, y: -0.32, ry: Math.PI })),
  arbol_1: [-5.25, -2.25, 0.75, 3.75].map((x, i) => ({ x, z: 7.12, y: -0.33, s: 0.62, ry: i })),
  arbol_2: [-3.75, -0.75, 2.25, 5.25].map((x, i) => ({ x, z: 7.12, y: -0.33, s: 0.58, ry: i * 2 })),
  arbusto: Array.from({ length: 8 }, (_, i) => ({ x: -5.25 + i * 1.5, z: 6.74, y: -0.33, s: 0.8, ry: i })),
};
function Promenade() {
  const texture = useMemo(tileTexture, []);
  const shape = useMemo(() => {
    const [w, r] = [WALK.width / 2, WALK.depth / 2];
    const s = new Shape();
    s.moveTo(-w + r, -r);
    s.lineTo(w - r, -r);
    s.absarc(w - r, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-w + r, r);
    s.absarc(-w + r, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    return s;
  }, []);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <>
      <mesh position={[0, WALK.y - 0.012, WALK.z]} rotation-x={-Math.PI / 2} scale={[1.012, 1.14, 1]}>
        <shapeGeometry args={[shape, 16]} />
        <meshStandardMaterial color="#a8966c" roughness={0.95} />
      </mesh>
      <mesh position={[0, WALK.y, WALK.z]} rotation-x={-Math.PI / 2} receiveShadow>
        <shapeGeometry args={[shape, 16]} />
        <meshStandardMaterial map={texture} roughness={0.95} />
      </mesh>
      {Object.entries(PROMENADE).map(([name, items]) => (
        <Instances key={name} url={cityUrl(name)} items={items} />
      ))}
    </>
  );
}

export function City({ q, festive = false }: { q: QualitySettings; festive?: boolean }) {
  return (
    <group>
      <Ground q={q} />
      <River />
      <RoadDecks />
      {Object.entries({ ...CITY, ...TREES }).map(([name, items]) => (
        <Instances key={name} url={cityUrl(name)} items={items} />
      ))}
      <Vehicles count={q.vehicles} />
      <Tram />
      <Boats />
      <Funicular />
      <Surroundings q={q} festive={festive} />
    </group>
  );
}
