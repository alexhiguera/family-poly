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
import { INNER, type River, ROAD, WATER_Y } from './layout.ts';
import { cityUrl, Instances, Model } from './models.tsx';
import { PLAZA } from './placements.ts';
import type { QualitySettings } from './quality.ts';
import type { Site } from './sites.ts';
import { heightAt, scatterSurroundings, terrainGeometry } from './terrain.ts';

// ─── Suelo ─────────────────────────────────────────────────────────────────

/** Vuelta al solar en sentido horario visto desde arriba, desde la esquina superior izquierda. */
const along = (x: number, z: number, [ox, oz]: [number, number]) =>
  (oz < 0 ? x : ox > 0 ? 2 * INNER + z : oz > 0 ? 4 * INNER - x : 6 * INNER - z) + INNER;
const CORNERS: [number, number][] = [
  [-INNER, -INNER],
  [INNER, -INNER],
  [INNER, INNER],
  [-INNER, INNER],
];

/** Suelo a un lado del río: su orilla y el borde del solar, de la salida del agua a la entrada. */
function bank(river: River, sign: 1 | -1): [number, number][] {
  const [enter, leave] = river.crossings(INNER);
  const inside = river.samples
    .map((s): [number, number] => [s.x + s.nx * s.half * sign, s.z + s.nz * s.half * sign])
    .filter(([x, z]) => Math.abs(x) <= INNER && Math.abs(z) <= INNER);
  for (const [p, { out }] of [
    [inside[0]!, enter],
    [inside.at(-1)!, leave],
  ] as const) {
    if (out[0]) p[0] = out[0] * INNER;
    else p[1] = out[1] * INNER;
  }
  const from = along(...inside.at(-1)!, leave.out);
  const to = along(...inside[0]!, enter.out);
  const lap = INNER * 8;
  const span = MathUtils.euclideanModulo((to - from) * sign, lap);
  const corners = CORNERS.map((corner, i) => ({
    corner,
    at: MathUtils.euclideanModulo((i * INNER * 2 - from) * sign, lap),
  }))
    .filter((c) => c.at < span)
    .sort((a, b) => a.at - b.at);
  return [...inside, ...corners.map((c) => c.corner)];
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
function paintGround(site: Site, px: number, anisotropy: number): Texture {
  const size = INNER * 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * px);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(px, px);
  ctx.translate(INNER, INNER);
  ctx.fillStyle = site.paving;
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
  for (const [x, z, w, d] of site.lawns) lawn(x, z, w, d);

  // Líneas paralelas a la orilla: vía del tranvía sobre hierba y pretiles.
  const track = (offset: number, width: number, style: string, dash: number[] = []) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash);
    ctx.beginPath();
    for (const s of site.river.samples) ctx.lineTo(s.x + s.nx * offset, s.z + s.nz * offset);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  if (site.tram) {
    track(TRAM_OFFSET, 0.23, '#7cae52');
    track(TRAM_OFFSET, 0.13, 'rgba(90,75,55,0.5)', [0.025, 0.05]);
    track(TRAM_OFFSET - 0.045, 0.014, '#5d666b');
    track(TRAM_OFFSET + 0.045, 0.014, '#5d666b');
  }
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
  for (const [x, z, vertical] of site.crosswalks)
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

function Ground({ site, q }: { site: Site; q: QualitySettings }) {
  const { geometries, materials } = useMemo(() => {
    const top = new MeshStandardMaterial({
      map: paintGround(site, Math.min(420, q.boardPx), 8),
      roughness: 0.92,
    });
    const wall = new MeshStandardMaterial({ color: '#b9ab8c', roughness: 0.95 });
    return { geometries: [slab(bank(site.river, -1)), slab(bank(site.river, 1))], materials: [top, wall] };
  }, [site, q.boardPx]);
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

function Water({ samples }: { samples: River['samples'] }) {
  const { geometry, material, second } = useMemo(() => {
    const n = samples.length;
    const position = new Float32Array(n * 6);
    const uv = new Float32Array(n * 4);
    const index: number[] = [];
    let length = 0;
    samples.forEach((s, i) => {
      const previous = samples[i - 1];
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
  }, [samples]);
  useFrame((_, dt) => {
    second.value = (second.value + Math.min(dt, 0.1)) % 1000;
  });
  return <mesh geometry={geometry} material={material} receiveShadow />;
}

/** Calzada que salva el río en el anillo de circulación. */
function RoadDecks({ river }: { river: River }) {
  const { deck, geometry } = useMemo(
    () => ({
      deck: new MeshStandardMaterial({ color: '#59656b', roughness: 0.9 }),
      geometry: new BoxGeometry(1, 0.09, 1),
    }),
    [],
  );
  return river
    .crossings(ROAD)
    .map(({ x, z, out, width }, i) => (
      <mesh
        key={i}
        geometry={geometry}
        material={deck}
        position={[x, -0.046, z]}
        scale={out[0] ? [0.46, 1, width + 0.16] : [width + 0.16, 1, 0.46]}
        receiveShadow
        castShadow
      />
    ));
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

function Vehicles({ models, count }: { models: readonly string[]; count: number }) {
  const group = useRef<Group>(null);
  const cars = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const forward = i % 2 === 0;
        const model = models[i % models.length]!;
        return {
          model,
          forward,
          r: forward ? ROAD + 0.105 : ROAD - 0.105,
          // Mismo ritmo por carril: así nunca se alcanzan.
          speed: forward ? 0.52 : 0.44,
          start: (i / count) * 32 + (i % 3) * 0.4,
          s: model.endsWith('bus') ? 0.82 : 0.95,
        };
      }),
    [models, count],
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

type Samples = River['samples'];
function sampleRiver(
  samples: Samples,
  u: number,
  offset: number,
  target: { x: number; z: number; ry: number },
) {
  const f = MathUtils.clamp(u, 0, 1) * (samples.length - 1);
  const i = Math.min(samples.length - 2, Math.floor(f));
  const a = samples[i]!;
  const b = samples[i + 1]!;
  const k = f - i;
  const nx = MathUtils.lerp(a.nx, b.nx, k);
  const nz = MathUtils.lerp(a.nz, b.nz, k);
  target.x = MathUtils.lerp(a.x, b.x, k) + nx * offset;
  target.z = MathUtils.lerp(a.z, b.z, k) + nz * offset;
  // La tangente es la normal girada 90°.
  target.ry = Math.atan2(nz, -nx);
}

/** Solo circula en Bilbao: sus paradas dependen de que la ría entre por la izquierda y salga por arriba. */
function Tram({ samples }: { samples: Samples }) {
  const [from, to] = useMemo(
    () => [
      samples.findIndex((s) => s.x > -3.35) / (samples.length - 1),
      samples.findIndex((s) => s.z < -3.25) / (samples.length - 1),
    ],
    [samples],
  ) as [number, number];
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
    sampleRiver(samples, MathUtils.lerp(from, to, travel), TRAM_OFFSET, pose.current);
    g.position.set(pose.current.x, 0, pose.current.z);
    g.rotation.y = pose.current.ry;
  });
  return (
    <group ref={ref} scale={0.82}>
      <Model url={cityUrl('tranvia_urbano')} />
    </group>
  );
}

function Boats({ site: { boats, river } }: { site: Site }) {
  const group = useRef<Group>(null);
  const pose = useRef({ x: 0, z: 0, ry: 0 });
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current?.children.forEach((child, i) => {
      const b = boats[i];
      if (!b) return;
      const u = (b.start + t / b.period) % 1;
      sampleRiver(river.samples, b.dir > 0 ? u : 1 - u, b.offset, pose.current);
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
      {boats.map((b, i) => (
        <group key={i} scale={b.s}>
          <Model url={cityUrl(b.model)} />
        </group>
      ))}
    </group>
  );
}

/** Funicular que sube a Artxanda por detrás del tablero. */
const FUNICULAR = { x: 7.4, from: -7.6, to: -11.1 };
function Funicular({ site }: { site: Site }) {
  const ref = useRef<Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const k = (Math.sin(clock.elapsedTime * 0.16) + 1) / 2;
    const z = MathUtils.lerp(FUNICULAR.from, FUNICULAR.to, MathUtils.smoothstep(k, 0.05, 0.95));
    g.position.set(FUNICULAR.x, heightAt(site, FUNICULAR.x, z) + 0.03, z);
  });
  return (
    <group ref={ref}>
      <Model url={cityUrl('funicular_vagon')} />
    </group>
  );
}

// ─── Alrededores ───────────────────────────────────────────────────────────

function Surroundings({ site, q, festive }: { site: Site; q: QualitySettings; festive: boolean }) {
  const terrain = useMemo(
    () => terrainGeometry(site, q.surroundings > 0.5 ? 190 : 110, festive),
    [site, q.surroundings, festive],
  );
  const items = useMemo(() => scatterSurroundings(site, q.surroundings), [site, q.surroundings]);
  useEffect(() => () => terrain.dispose(), [terrain]);
  return (
    <>
      <mesh geometry={terrain} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.96} />
      </mesh>
      {Object.entries(items).map(([name, list]) => (
        <Instances key={name} url={cityUrl(name)} items={list} castShadow={q.shadows > 1024} />
      ))}
      {Object.entries(site.far).map(([name, list]) => (
        <Instances
          key={name}
          url={cityUrl(name)}
          items={list.map((p) => ({ ...p, y: p.y ?? heightAt(site, p.x, p.z) - 0.04 }))}
        />
      ))}
      <Promenade baldosa={site.baldosa} />
    </>
  );
}

/** Losas del paseo; en Bilbao, su baldosa: roseta de cuatro pétalos con sus acanaladuras. */
function tileTexture(baldosa: boolean): CanvasTexture {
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
  if (baldosa) {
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
  }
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
function Promenade({ baldosa }: { baldosa: boolean }) {
  const texture = useMemo(() => tileTexture(baldosa), [baldosa]);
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

export function City({ site, q, festive = false }: { site: Site; q: QualitySettings; festive?: boolean }) {
  return (
    <group>
      <Ground site={site} q={q} />
      <Water samples={site.river.samples} />
      <RoadDecks river={site.river} />
      {Object.entries(site.items).map(([name, items]) => (
        <Instances key={name} url={cityUrl(name)} items={items} />
      ))}
      <Vehicles models={site.cars} count={q.vehicles} />
      {site.tram && <Tram samples={site.river.samples} />}
      <Boats site={site} />
      {site.funicular && <Funicular site={site} />}
      <Surroundings site={site} q={q} festive={festive} />
    </group>
  );
}
