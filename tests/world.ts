/** The real world, built without a browser: same map data, same models, same code as the game. */
import { readFileSync } from 'node:fs';
import type * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Assets } from '../src/render/assets';
export async function furnish(names: string[]) {
  (globalThis as { self?: unknown }).self ??= globalThis; const A = new Assets(), gl = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  await Promise.all(names.map(async (n) => { const f = readFileSync(`public/models/${n}.glb`); A.adopt(n, (await gl.parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.length) as ArrayBuffer, '')).scene as THREE.Group); })); return A;
}
