import { execFileSync } from 'node:child_process';

/** Compila la versión que se va a probar en su propia carpeta. */
export default function prepare() {
  execFileSync(process.execPath, ['scripts/build.mjs'], {
    env: { ...process.env, FP_DIST: 'test-results/dist' },
    stdio: 'inherit',
  });
}
