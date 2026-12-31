import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/core/quality';
import { lightFrame } from '../../src/render/close-shadow';
import { FAR_REACH } from '../../src/render/far-shadow';
import { info } from '../helpers';
const inside = (m: THREE.Matrix4, p: THREE.Vector3) => { const q = p.clone().applyMatrix4(m); return q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1 && q.z > 0 && q.z < 1; };
describe('shade of the great bridges', () => {
  it('reaches far beyond the near shadow at every quality, so no beam changes as the rider comes up', () => { for (const [n, p] of Object.entries(PRESETS)) expect(FAR_REACH, n).toBeGreaterThan(p.shadowR * 3); });
  it('covers a deck overhead from first sight, also between redraws and with a low sun', () => {
    const b = info.bridges.find((q) => q.id === 'innoshima')!; for (const sun of [[0.4, 0.8, 0.2], [0.9, 0.25, -0.3], [-0.5, 0.5, 0.6]]) for (const ahead of [-200, -100, 0, 100, 200]) for (const late of [0, 60]) for (const h of [0, 9.5, 85]) {
      const at = new THREE.Vector3(1000, 50, -2000), d = new THREE.Vector3(...sun).normalize(), cam = at.clone().add(new THREE.Vector3(b.u[0] * late, 2, -b.u[1] * late)), m = lightFrame(at, d, cam, FAR_REACH).toMap, p = new THREE.Vector3(at.x + b.u[0] * (ahead + late), at.y + h, at.z - b.u[1] * (ahead + late)); // shader positions are relative to the camera
      expect(inside(m, p.sub(cam)), `${sun} ${ahead} ${late} ${h}`).toBe(true);
    }
  });
});
