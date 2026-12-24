import { Environment, Lightformer, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { ACESFilmicToneMapping } from 'three';
import { Model, tokenUrl } from './models.tsx';

/** Vitrina giratoria: se puede rotar y ampliar la ficha. */
export function TokenShowcase({ token }: { token: string }) {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ alpha: true, antialias: true, toneMapping: ACESFilmicToneMapping }}
      camera={{ fov: 30, position: [0, 0.75, 2.35] }}
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[-2, 4, 3]} intensity={2.2} />
      <Suspense fallback={null}>
        <group position-y={-0.37}>
          <Model url={tokenUrl(token)} />
        </group>
        <Environment resolution={256} frames={1}>
          <color attach="background" args={['#6d98a5']} />
          <Lightformer
            form="rect"
            intensity={5}
            position={[-3, 3, 3]}
            scale={[2.5, 4, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={3}
            color="#ffe0b0"
            position={[4, 1, 2]}
            scale={[1, 5, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer form="ring" intensity={3} position={[0, 5, -3]} scale={2} target={[0, 0, 0]} />
        </Environment>
      </Suspense>
      <OrbitControls
        autoRotate
        autoRotateSpeed={3}
        enablePan={false}
        minDistance={1.3}
        maxDistance={3.2}
        maxPolarAngle={1.7}
      />
    </Canvas>
  );
}
