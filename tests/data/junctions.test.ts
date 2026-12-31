import { describe, expect, it } from 'vitest';
import { Earthworks } from '../../src/core/geo';
import { corners, mouths, openAt, stopLine } from '../../src/core/junctions';
import { route as R, scenery, terrain } from '../helpers';
const S = scenery(), E = new Earthworks(R, terrain(), S.motorways, S.roads), M = mouths(R, E, 0, R.length);
describe('where side roads join', () => {
  it('every side road that reaches the shared road finds the edge open', () => {
    const l = S.roads, [X, , Z] = l.xyz, shut: string[] = []; let n = 0; // found from the ends of the mapped roads, not from the openings
    for (let k = 0; k < l.count; k++) for (const [i, j] of [[l.start[k], l.start[k] + 1], [l.start[k + 1] - 1, l.start[k + 1] - 2]]) { const g = E.nearest(X[i], Z[i], true); if (g.i < 0 || R.flag[g.i]) continue; const s = g.i * R.step, p = R.at(s), hw = R.widthAt(s) / 2, lat = (X[i] - p.x) * -p.tz + (Z[i] - p.z) * p.tx, dx = X[j] - X[i], dz = Z[j] - Z[i], L = Math.hypot(dx, dz), out = ((dx * -p.tz + dz * p.tx) / L) * Math.sign(lat); if (R.shareAt(s) > 0 || Math.sqrt(g.d2) > hw || out < 0.5 || L < 2) continue; n++; const at = s + (X[i] - p.x) * p.tx + (Z[i] - p.z) * p.tz; if (!openAt(M, at, Math.sign(lat))) shut.push(`s=${s} class ${l.cls[k]}`); }
    expect(n).toBeGreaterThan(400); expect(shut).toEqual([]);
  });
  it('but a road that only runs alongside does not open it', () => { let open = 0; for (const s of [39200, 41000, 43000]) for (let q = s; q < s + 100; q += 1) if (openAt(M, q, 1) && openAt(M, q, -1)) open++; expect(open).toBeLessThan(40); for (const m of M) expect(m.s1 - m.s0).toBeLessThan(80); });
  it('corners meet both roads and are not under the grass', () => {
    const bad: string[] = [], tris = M.flatMap((m) => corners(R, E, m).map((t) => ({ m, t }))); expect(tris.length).toBeGreaterThan(5000); let under = 0;
    for (const { m, t } of tris) { const [a, b, c] = t, ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) bad.push(`facing down s=${m.s0}`); if (Math.max(...t.map((v) => v[1])) - Math.min(...t.map((v) => v[1])) > 0.7) bad.push(`steep s=${m.s0.toFixed(0)}`); if (E.height((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3) > (a[1] + b[1] + c[1]) / 3) under++; }
    expect(bad.slice(0, 8)).toEqual([]); expect(under / tris.length).toBeLessThan(0.01);
  });
  it('stop lines lie across the left half of the way in, clear of the shared road', () => { let n = 0; for (const m of M) { const q = stopLine(R, E, m); if (!q) continue; n++; const cx = (q[0][0] + q[2][0]) / 2, cz = (q[0][2] + q[2][2]) / 2, g = E.nearest(cx, cz, true); expect(Math.sqrt(g.d2)).toBeGreaterThan(R.widthAt(g.i * R.step) / 2 + 0.3); const w = E.sideRoad(cx, cz, 0.3)!; /* seen by the driver coming in, right of the middle is -m.z, m.x turned round */ expect((cx - w.cx) * -m.z + (cz - w.cz) * m.x).toBeGreaterThan(-0.4); } expect(n).toBeGreaterThan(150); });
});
