// Fotografía GLB en Chromium con three.js y MeshoptDecoder local (sin red). Sirve para verificar y crear miniaturas.
// Uso: node foto.mjs [--lado 256] [--giro 28] [--alto 16] [--fondo '#dfe5ea'|none] salidaDir modelo.glb...
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const tools = process.env.FP_TOOLS ?? path.join(os.homedir(), '.cache/family-poly-tools');
const sharp = createRequire(path.join(tools, 'package.json'))('sharp');

const opts = { lado: '256', giro: '28', alto: '16', fondo: 'none' };
const args = process.argv.slice(2);
while (args[0]?.startsWith('--')) opts[args.shift().slice(2)] = args.shift();
const [outDir, ...models] = args;
fs.mkdirSync(outDir, { recursive: true });

const PAGE = `<!doctype html><script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const size = ${Number(opts.lado) * 2};
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(size, size); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
// Estudio: paneles luminosos sobre fondo oscuro para que el metal tenga reflejos definidos.
const studio = new THREE.Scene(); studio.background = new THREE.Color(0.42, 0.44, 0.48);
const panel = (w, h, x, y, z, i, c = '#ffffff') => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m);
};
panel(8, 5, 0, 8, 1, 5); panel(3, 6, -8, 3, 4, 5, '#fff1dc'); panel(1.6, 6, 8, 2, 3, 4.5, '#dcebff'); panel(6, 1, 0, 1, 9, 1.6); panel(5, 5, 4, 3, -8, 3);
const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 32), new THREE.MeshBasicMaterial({ color: '#77716a' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -3; studio.add(ground);
const env = new THREE.PMREMGenerator(renderer).fromScene(studio, 0.015).texture;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
window.shoot = async (url) => {
  const scene = new THREE.Scene(); scene.environment = env;
  const key = new THREE.DirectionalLight('#fff3e0', 1.6); key.position.set(-3, 5, 4); scene.add(key);
  const { scene: model } = await loader.loadAsync(url); scene.add(model);
  const box = new THREE.Box3().setFromObject(model); const c = box.getCenter(new THREE.Vector3());
  const a = ${Number(opts.giro)} * Math.PI / 180, e = ${Number(opts.alto)} * Math.PI / 180;
  const dir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
  const cam = new THREE.PerspectiveCamera(22, 1, 0.05, 50); cam.position.copy(c).addScaledVector(dir, 5); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  // Ajuste exacto: proyecta los vértices y centra/escala el encuadre.
  const lo = new THREE.Vector2(9, 9), hi = new THREE.Vector2(-9, -9), v = new THREE.Vector3(); let tris = 0, meshes = 0; const mats = new Set();
  model.updateMatrixWorld(true);
  model.traverse((o) => { if (!o.isMesh) return; meshes++; mats.add(o.material.name); tris += o.geometry.index.count / 3; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).project(cam); lo.min(v); hi.max(v); } });
  const half = Math.max(hi.x - lo.x, hi.y - lo.y) / 2 * 1.06, cx = (hi.x + lo.x) / 2, cy = (hi.y + lo.y) / 2, k = size / 2;
  cam.setViewOffset(size, size, (cx - half) * k + k, (-cy - half) * k + k, half * size, half * size);
  renderer.render(scene, cam);
  return { png: renderer.domElement.toDataURL('image/png'), tris, meshes, mats: [...mats], min: box.min.toArray(), max: box.max.toArray() };
};
window.ready = true;
</script>`;
const types = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = http
  .createServer((req, res) => {
    if (req.url === '/') return res.setHeader('content-type', 'text/html').end(PAGE);
    const file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(root) || !fs.existsSync(file)) return res.writeHead(404).end();
    res.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  })
  .listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));

const browser = await chromium.launch({
  channel: process.env.FP_CANAL ?? 'chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage();
page.on(
  'console',
  (m) =>
    ['error', 'warning'].includes(m.type()) &&
    !/GPU stall|swiftshader/i.test(m.text()) &&
    console.log('consola:', m.text()),
);
page.on('pageerror', (e) => console.log('error:', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction('window.ready');
for (const model of models) {
  const r = await page.evaluate((u) => window.shoot(u), `/${path.relative(root, path.resolve(model))}`);
  const name = path.basename(model, '.glb');
  const size = Number(opts.lado);
  let img = sharp(Buffer.from(r.png.split(',')[1], 'base64')).resize(size, size, { kernel: 'lanczos3' });
  if (opts.fondo !== 'none') img = img.flatten({ background: opts.fondo });
  await img.webp({ quality: 88, alphaQuality: 95 }).toFile(path.join(outDir, `${name}.webp`));
  const f = (a) => a.map((n) => n.toFixed(2)).join(',');
  console.log(`${name}: ${r.tris} tris, ${r.meshes} mallas [${r.mats}] caja ${f(r.min)} .. ${f(r.max)}`);
}
await browser.close();
server.close();
