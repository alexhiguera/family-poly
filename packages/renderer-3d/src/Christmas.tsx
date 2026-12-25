import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  type InstancedMesh,
  Matrix4,
  type MeshBasicMaterial,
  ShaderMaterial,
} from 'three';
import { HALF } from './layout.ts';
import { cityUrl, Instances, snow } from './models.tsx';

const BOX = { x: 34, y: 13, z: 30 };

/** Copos que caen dentro de una caja alrededor del tablero; todo el movimiento va en el sombreador. */
function Snowfall({ count, still }: { count: number; still: boolean }) {
  const geometry = useMemo(() => {
    const seeds = new Float32Array(count * 3);
    // Reparto regular sin azar: sucesión aditiva de razones irracionales.
    for (let i = 0; i < count; i++)
      seeds.set([(i * 0.8191725) % 1, (i * 0.6710436) % 1, (i * 0.5497005) % 1], i * 3);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(seeds, 3));
    return g;
  }, [count]);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { uTime: { value: 0 }, uHeight: { value: 1080 } },
        vertexShader: `
uniform float uTime; uniform float uHeight; varying float vFade;
void main(){
  float speed = 0.55 + 0.5 * fract(position.x * 91.7);
  float y = fract(position.y - uTime * speed / ${BOX.y.toFixed(1)});
  float a = position.z * 40.0 + uTime * 0.7;
  vec3 p = vec3((position.x - 0.5) * ${BOX.x.toFixed(1)} + sin(a) * 0.25, y * ${BOX.y.toFixed(1)} - 0.2, (position.z - 0.5) * ${BOX.z.toFixed(1)} + cos(a * 0.8) * 0.25);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = 0.035 + 0.035 * fract(position.y * 57.3);
  gl_PointSize = min(size * projectionMatrix[1][1] * uHeight * 0.5 / -mv.z, uHeight * 0.012);
  vFade = smoothstep(0.0, 0.08, y) * smoothstep(1.0, 0.85, y) * smoothstep(1.5, 4.0, -mv.z);
}`,
        fragmentShader: `
varying float vFade;
void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.95), vFade * 0.8 * smoothstep(0.5, 0.2, d)); }`,
      }),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ gl }, dt) => {
    material.uniforms.uTime!.value += Math.min(dt, 0.1) * (still ? 0.4 : 1);
    material.uniforms.uHeight!.value = gl.domElement.height;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

const BULBS = ['#ff4a3d', '#ffc33d', '#46d17a', '#4aa8ff'] as const;
const PER_SIDE = 24;
const EDGE = HALF + 0.16;

/** Bombillas de colores en el marco del tablero, que se encienden por turnos. */
function Garland({ still }: { still: boolean }) {
  const materials = useRef<(MeshBasicMaterial | null)[]>([]);
  const spots = useMemo(
    () =>
      Array.from({ length: PER_SIDE * 4 }, (_, i) => {
        const side = Math.floor(i / PER_SIDE);
        const along = -EDGE + ((i % PER_SIDE) + 0.5) * ((EDGE * 2) / PER_SIDE);
        return side === 0
          ? [along, EDGE]
          : side === 1
            ? [EDGE, -along]
            : side === 2
              ? [-along, -EDGE]
              : [-EDGE, along];
      }),
    [],
  );
  const base = useMemo(() => BULBS.map((c) => new Color(c)), []);
  useFrame(({ clock }) => {
    materials.current.forEach((m, i) => {
      const wave = still ? 0.7 : 0.5 + 0.5 * Math.sin(clock.elapsedTime * 1.8 + (i * Math.PI) / 2);
      m?.color.copy(base[i]!).multiplyScalar(0.55 + 1.5 * wave);
    });
  });
  return BULBS.map((color, k) => (
    <Bulbs
      key={color}
      spots={spots.filter((_, i) => i % BULBS.length === k)}
      material={(m) => {
        materials.current[k] = m;
      }}
    />
  ));
}

function Bulbs({ spots, material }: { spots: number[][]; material: (m: MeshBasicMaterial | null) => void }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new Matrix4();
    spots.forEach(([x, z], i) => {
      ref.current!.setMatrixAt(i, m.makeTranslation(x!, 0.055, z!));
    });
    ref.current!.instanceMatrix.needsUpdate = true;
    ref.current!.computeBoundingSphere();
  }, [spots]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, spots.length]}>
      <sphereGeometry args={[0.042, 10, 8]} />
      <meshBasicMaterial ref={material} />
    </instancedMesh>
  );
}

export function Christmas({
  tree,
  flakes,
  still,
}: {
  tree: readonly [number, number];
  flakes: number;
  still: boolean;
}) {
  useEffect(() => {
    snow.value = 0.85;
    return () => {
      snow.value = 0;
    };
  }, []);
  const items = useMemo(() => [{ x: tree[0], z: tree[1], s: 1.35 }], [tree]);
  return (
    <>
      <Snowfall count={flakes} still={still} />
      <Garland still={still} />
      <Instances url={cityUrl('arbol_navidad')} items={items} />
    </>
  );
}
