import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, Color, type DirectionalLight, Fog, ShaderMaterial, Vector3 } from 'three';
import { setNight } from './models.tsx';
import type { QualitySettings, TimeOfDay } from './quality.ts';

interface Mood {
  sun: [number, number, number];
  sunColor: string;
  sunPower: number;
  sky: string;
  horizon: string;
  ground: string;
  fill: number;
  fog: string;
  env: number;
  night: number;
  /** Cielo que reflejan los metales; de noche es más claro que el visible. */
  mirror: string;
  clouds: string;
  exposure: number;
}

export const MOODS: Record<TimeOfDay, Mood> = {
  dia: {
    sun: [-8, 14, 9],
    sunColor: '#fff1d6',
    sunPower: 2.9,
    sky: '#3f94cf',
    horizon: '#d7edf2',
    ground: '#8aa56b',
    fill: 0.32,
    fog: '#cfe6ea',
    env: 0.4,
    night: 0,
    mirror: '#5aa2d3',
    clouds: '#ffffff',
    exposure: 0.92,
  },
  atardecer: {
    sun: [-13, 6.2, 5],
    sunColor: '#ffb36b',
    sunPower: 3.6,
    sky: '#3d5f9e',
    horizon: '#ffc690',
    ground: '#7d6a58',
    fill: 0.42,
    fog: '#f1bf9b',
    env: 0.42,
    night: 0.55,
    mirror: '#5a78b0',
    clouds: '#ffdcc0',
    exposure: 1.05,
  },
  noche: {
    sun: [7, 12, 6],
    sunColor: '#9fc0ff',
    sunPower: 1.7,
    sky: '#0a1a3c',
    horizon: '#31517f',
    ground: '#2b4055',
    fill: 0.7,
    fog: '#1d3354',
    env: 1.15,
    night: 1,
    mirror: '#3f63a3',
    clouds: '#46618c',
    exposure: 1.35,
  },
};

const SKY_VERTEX =
  'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FRAGMENT = `
varying vec3 vDir; uniform vec3 uSky; uniform vec3 uHorizon; uniform vec3 uCloud; uniform vec3 uSun; uniform vec3 uSunColor; uniform float uTime; uniform float uNight;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*noise(p); p = p*2.03+7.1; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uSky, pow(smoothstep(0.0, 0.55, h), 0.7));
  float s = max(dot(d, normalize(uSun)), 0.0);
  col += uSunColor * (pow(s, 380.0) * 2.2 + pow(s, 12.0) * 0.16);
  vec2 q = d.xz / (h + 0.16);
  float c = smoothstep(0.48, 0.82, fbm(q * 1.15 + uTime * 0.006)) * smoothstep(0.02, 0.24, h);
  col = mix(col, uCloud, c * mix(0.72, 0.4, uNight));
  float star = step(0.9975, hash(floor(d.xz / (h + 0.35) * 170.0))) * uNight * smoothstep(0.1, 0.5, h) * (1.0 - c);
  gl_FragColor = vec4(col + star * 0.8, 1.0);
  #include <colorspace_fragment>
}`;

export function Atmosphere({ time, q }: { time: TimeOfDay; q: QualitySettings }) {
  const mood = MOODS[time];
  const { scene, gl } = useThree();
  const light = useRef<DirectionalLight>(null);
  const sky = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: BackSide,
        depthWrite: false,
        toneMapped: false,
        fog: false,
        uniforms: {
          uSky: { value: new Color() },
          uHorizon: { value: new Color() },
          uCloud: { value: new Color() },
          uSun: { value: new Vector3() },
          uSunColor: { value: new Color() },
          uTime: { value: 0 },
          uNight: { value: 0 },
        },
      }),
    [],
  );
  useEffect(() => () => sky.dispose(), [sky]);

  useEffect(() => {
    const u = sky.uniforms;
    (u.uSky!.value as Color).set(mood.sky);
    (u.uHorizon!.value as Color).set(mood.horizon);
    (u.uCloud!.value as Color).set(mood.clouds);
    (u.uSun!.value as Vector3).set(...mood.sun);
    (u.uSunColor!.value as Color).set(mood.sunColor);
    u.uNight!.value = mood.night > 0.9 ? 1 : 0;
    scene.fog = new Fog(mood.fog, 26, 62);
    scene.environmentIntensity = mood.env;
    gl.toneMappingExposure = mood.exposure;
    setNight(mood.night);
    return () => {
      scene.fog = null;
    };
  }, [mood, scene, gl, sky]);

  // Cambiar el tamaño del mapa obliga a recrearlo.
  useEffect(() => {
    const shadow = light.current?.shadow;
    shadow?.map?.dispose();
    if (shadow) shadow.map = null;
  }, [q.shadows]);

  useFrame((_, dt) => {
    sky.uniforms.uTime!.value += Math.min(dt, 0.1);
  });

  return (
    <>
      <mesh material={sky} scale={70} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[1, 40, 24]} />
      </mesh>
      <hemisphereLight args={[mood.horizon, mood.ground, mood.fill]} />
      <directionalLight
        ref={light}
        position={mood.sun}
        color={mood.sunColor}
        intensity={mood.sunPower}
        castShadow={q.shadows > 0}
        shadow-mapSize-width={q.shadows || 512}
        shadow-mapSize-height={q.shadows || 512}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
        shadow-camera-near={1}
        shadow-camera-far={42}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      {/* Estudio de reflejos para los metales; se calcula una sola vez por momento del día. */}
      <Environment key={time} resolution={256} frames={1}>
        <color attach="background" args={[mood.horizon]} />
        <mesh scale={20}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshBasicMaterial color={mood.mirror} side={BackSide} />
        </mesh>
        <mesh position={[0, -6, 0]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[19, 32]} />
          <meshBasicMaterial color={mood.ground} />
        </mesh>
        <Lightformer
          form="rect"
          intensity={5}
          color={mood.sunColor}
          position={[-7, 6, 5]}
          scale={[6, 5, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.4}
          color="#ffffff"
          position={[8, 5, 3]}
          scale={[2, 8, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="ring"
          intensity={2.2}
          color={mood.horizon}
          position={[2, 9, -6]}
          scale={4}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={1.6}
          color="#ffe2b8"
          position={[0, 1.5, 9]}
          scale={[12, 1.2, 1]}
          target={[0, 0, 0]}
        />
      </Environment>
    </>
  );
}
