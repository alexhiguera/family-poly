import { useGLTF } from '@react-three/drei';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  type BufferGeometry,
  Color,
  type InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Placement } from './placements.ts';

export const cityUrl = (name: string) => `/models/city/${name}.glb`;
export const propUrl = (name: string) => `/models/props/${name}.glb`;
export const tokenUrl = (name: string) => `/models/tokens/${name}.glb`;

/** Intensidad de las ventanas y farolas; la fija el momento del día. */
export const night = { value: 0 };
/** Nieve posada sobre lo que mira al cielo; común a todos los modelos de la ciudad. */
export const snow = { value: 0 };
const lit = new Map<Material, { color: Color; power: number }>();

export interface Part {
  geometry: BufferGeometry;
  material: Material;
  matrix: Matrix4;
  name: string;
}

const cache = new Map<string, Part[]>();

/** Piezas de un modelo con sus transformaciones aplicadas. Meshopt se decodifica en local; Draco queda desactivado. */
export function useParts(url: string): Part[] {
  const { scene } = useGLTF(url, false, true);
  return useMemo(() => {
    const known = cache.get(url);
    if (known) return known;
    scene.updateMatrixWorld(true);
    const parts: Part[] = [];
    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as MeshStandardMaterial;
      prepare(material);
      if (url.includes('/city/') && !url.includes('navidad')) snowy(material);
      parts.push({ geometry: mesh.geometry, material, matrix: mesh.matrixWorld.clone(), name: mesh.name });
    });
    cache.set(url, parts);
    return parts;
  }, [scene, url]);
}

function prepare(material: MeshStandardMaterial) {
  if (material.name.startsWith('ventanas')) {
    lit.set(material, { color: new Color('#ffcf7d'), power: 1.5 });
    material.roughness = 0.25;
  } else if (/^luz/.test(material.name)) {
    const color = material.name.includes('roja')
      ? '#ff5040'
      : material.name.includes('verde')
        ? '#4dff88'
        : '#ffd890';
    lit.set(material, { color: new Color(color), power: 3.2 });
  } else if (material.name.startsWith('rotulo'))
    lit.set(material, { color: new Color('#7fe7ff'), power: 1.6 });
  applyNight(material);
}

function snowy(material: MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = snow;
    shader.fragmentShader = `uniform float uSnow;\n${shader.fragmentShader}`.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      float snowed = uSnow * smoothstep(0.7, 0.97, inverseTransformDirection(normal, viewMatrix).y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.96), snowed);`,
    );
  };
  material.customProgramCacheKey = () => 'nieve';
}

function applyNight(material: Material) {
  const light = lit.get(material);
  if (!light) return;
  const m = material as MeshStandardMaterial;
  m.emissive.copy(light.color);
  m.emissiveIntensity = night.value * light.power;
}

export function setNight(value: number) {
  night.value = value;
  for (const material of lit.keys()) applyNight(material);
}

const UP = new Vector3(0, 1, 0);
export function placementMatrix({ x, z, y = 0, ry = 0, s = 1 }: Placement, target = new Matrix4()): Matrix4 {
  return target.compose(
    new Vector3(x, y, z),
    new Quaternion().setFromAxisAngle(UP, ry),
    new Vector3(s, s, s),
  );
}

/** Copias de un modelo dibujadas con instanciación: una llamada por pieza. */
export function Instances({
  url,
  items,
  castShadow = true,
}: {
  url: string;
  items: readonly Placement[];
  castShadow?: boolean;
}) {
  const parts = useParts(url);
  if (items.length === 0) return null;
  return parts.map((part, i) => <InstancedPart key={i} part={part} items={items} castShadow={castShadow} />);
}

function InstancedPart({
  part,
  items,
  castShadow,
}: {
  part: Part;
  items: readonly Placement[];
  castShadow: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    items.forEach((item, i) => {
      mesh.setMatrixAt(i, placementMatrix(item, m).multiply(part.matrix));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, part]);
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[part.geometry, part.material, items.length]}
      castShadow={castShadow && !(part.material as MeshStandardMaterial).transparent}
      receiveShadow
      dispose={null}
    />
  );
}

/** Un modelo suelto. `tint` sustituye el color del material indicado. */
export function Model({
  url,
  tint,
  castShadow = true,
}: {
  url: string;
  tint?: { material: string; color: string };
  castShadow?: boolean;
}) {
  const parts = useParts(url);
  const tinted = useMemo(() => {
    if (!tint) return null;
    const source = parts.find((p) => p.material.name.startsWith(tint.material))?.material;
    if (!source) return null;
    const material = (source as MeshStandardMaterial).clone();
    material.color = new Color(tint.color);
    return { source, material };
  }, [parts, tint?.material, tint?.color]);
  return parts.map((part, i) => (
    <mesh
      key={i}
      geometry={part.geometry}
      material={tinted && part.material === tinted.source ? tinted.material : part.material}
      matrix={part.matrix}
      matrixAutoUpdate={false}
      castShadow={castShadow}
      receiveShadow
      dispose={null}
    />
  ));
}

export const paint = (color: string, roughness = 0.85, metalness = 0) =>
  new MeshStandardMaterial({ color, roughness, metalness });
