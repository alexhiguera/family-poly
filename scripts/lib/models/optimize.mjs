// Optimiza un GLB de Bob: quita cámara y luces, funde materiales en una paleta, simplifica, cuantiza y comprime con meshopt.
// Uso: node optimize.mjs entrada.glb salida.glb fuente.pipe
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tools = process.env.FP_TOOLS ?? path.join(os.homedir(), '.cache/family-poly-tools');
const require = createRequire(path.join(tools, 'package.json'));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { Logger, NodeIO } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const fn = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptSimplifier } = await load('meshoptimizer');

const [, , input, output, source] = process.argv;
const category = path.basename(path.dirname(output));
const declared = /^#\s*tris:\s*(\d+)/m.exec(fs.readFileSync(source, 'utf8'))?.[1];
const budget = Number(declared ?? { tokens: 12000, props: 3000 }[category] ?? 6000);
const KEEP_MATERIAL = /^(tela|agua|cristal|rotulo|luz|keep_)/;
const KEEP_NODE = /^mov_/;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
doc.setLogger(new Logger(Logger.Verbosity.WARN));
const root = doc.getRoot();
for (const camera of root.listCameras()) camera.dispose();
for (const ext of root.listExtensionsUsed()) if (ext.extensionName === 'KHR_lights_punctual') ext.dispose();
for (const node of root.listNodes()) {
  if (!node.getMesh() && node.listChildren().length === 0) node.dispose();
}

const primitives = () => root.listMeshes().flatMap((m) => m.listPrimitives());
const triangles = () => primitives().reduce((n, p) => n + (p.getIndices()?.getCount() ?? 0) / 3, 0);
const isSeparate = (m) =>
  KEEP_MATERIAL.test(m.getName()) ||
  m.listExtensions().length > 0 ||
  m.getAlpha() < 1 ||
  m.getEmissiveFactor().some((v) => v > 0) ||
  m.listParents().length === 0 ||
  m.getBaseColorTexture() !== null;

await doc.transform(fn.dedup(), fn.weld());
const before = triangles();
if (before > budget) {
  await MeshoptSimplifier.ready;
  await doc.transform(fn.simplify({ simplifier: MeshoptSimplifier, ratio: budget / before, error: 0.004 }));
}

// La paleta de gltf-transform no admite excepciones: se apartan los materiales que deben sobrevivir.
const aside = primitives()
  .filter((p) => p.getMaterial() && isSeparate(p.getMaterial()))
  .map((p) => [p, p.getMaterial()]);
for (const [p] of aside) p.setMaterial(null);
await doc.transform(fn.palette({ min: 2, blockSize: 4, cleanup: false }));
for (const [p, m] of aside) p.setMaterial(m);

await doc.transform(
  fn.join({ filter: (node) => !KEEP_NODE.test(node.getName()) }),
  fn.prune({ keepAttributes: false }),
  fn.dedup(),
);
await MeshoptEncoder.ready;
await doc.transform(
  fn.reorder({ encoder: MeshoptEncoder }),
  fn.quantize({
    quantizePosition: 14,
    quantizeNormal: category === 'tokens' ? 12 : 10,
    quantizeTexcoord: 12,
  }),
);
doc
  .createExtension(EXTMeshoptCompression)
  .setRequired(true)
  .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(output, doc);

const kb = fs.statSync(output).size / 1024;
const tris = triangles();
const flag = tris > budget * 1.15 ? '  ¡PASA DEL PRESUPUESTO!' : '';
console.log(
  `${category}/${path.basename(output)}  ${tris} tris (${before})  ${kb.toFixed(0)} KB  mallas=${primitives().length}` +
    `  materiales=[${root
      .listMaterials()
      .map((m) => m.getName())
      .join(', ')}]${flag}`,
);
