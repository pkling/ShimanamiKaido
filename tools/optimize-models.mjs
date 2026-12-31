// build/models/*.glb (raw Blender export) -> public/models/*.glb (quantised, meshopt-compressed)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, reorder, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readdirSync, mkdirSync, statSync } from 'node:fs';
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const src = 'build/models', dst = 'public/models'; mkdirSync(dst, { recursive: true });
let a = 0, b = 0;
for (const f of readdirSync(src).filter((f) => f.endsWith('.glb')).sort()) {
  const doc = await io.read(`${src}/${f}`);
  // Bikes are posed at runtime: quantised positions would move node pivots, so they stay float.
  const posed = f.startsWith('bike_');
  if (posed) {
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute('POSITION'), v = a.getArray(); for (let i = 0; i < v.length; i++) v[i] = Math.round(v[i] * 8192) / 8192; a.setArray(v); }  // an eighth of a millimetre: the spare bits pack away
    await doc.transform(dedup(), prune({ keepLeaves: true, keepExtras: true, keepAttributes: true /* leaf UVs: the texture is applied at runtime */ }), weld(), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: /^(NORMAL|TEXCOORD|COLOR)/, quantizeNormal: 10, quantizeColor: 8 }));
    doc.createExtension(KHRMeshQuantization).setRequired(true); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  } else if (/^(rider|passenger)_/.test(f)) {
    // Riders carry their joint positions in extras, so the skin itself can be quantised.
    await doc.transform(dedup(), prune({ keepLeaves: true, keepExtras: true, keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10, quantizeColor: 8, quantizeTexcoord: 12, quantizeWeight: 8 }));
  } else await doc.transform(dedup(), prune({ keepLeaves: true, keepExtras: true, keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: f.startsWith('bridge') ? 16 : 14, quantizeNormal: 10, quantizeColor: 8, quantizeTexcoord: 12 }));
  await io.write(`${dst}/${f}`, doc);
  const s0 = statSync(`${src}/${f}`).size, s1 = statSync(`${dst}/${f}`).size; a += s0; b += s1;
  console.log(f.padEnd(28), (s0 / 1e3).toFixed(0).padStart(6), '->', (s1 / 1e3).toFixed(0).padStart(5), 'kB');
}
console.log('total', (a / 1e6).toFixed(1), '->', (b / 1e6).toFixed(1), 'MB');
