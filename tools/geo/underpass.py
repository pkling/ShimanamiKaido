"""Where the cycle route crosses beneath an expressway deck, make sure it really is beneath it: the profile is lowered
until a rider clears the underside, with approaches no steeper than the ramps elsewhere. bake_vector.py calls pass_under();
run on its own, this file applies the same step to the route.bin already in public/data."""
import gzip, os, sys
import numpy as np
from bridges import BRIDGES, deck, frame
CLEAR, GRADE, DEPTH = 2.8, .058, {"tatara": 4.4}   # headroom and approach gradient; girder depth as modelled in tools/blender/bridges.py
def pass_under(P, z, flag, step):
    """P: plan points, z: road height, flag: as in route.bin. Returns the new heights."""
    z0 = z; s = np.arange(len(z)) * step; cap = np.full(len(z), 1e9)
    for b in BRIDGES:
        if b["id"] not in DEPTH: continue
        mid, u, left, A, E = frame(b); d = P - mid; t, x = d @ u, d @ left; dz = np.array([deck(b, q) for q in t])
        i = np.where((t > A - 6) & (t < E + 6) & (np.abs(x) < b["width"] / 2 + 3.5) & (flag != BRIDGES.index(b) + 1) & (z < dz - 1.2))[0]
        cap[i] = np.minimum(cap[i], dz[i] - DEPTH[b["id"]] - CLEAR); print(b["id"], "passes under at", s[i])
    for k in np.where(cap < z)[0]: z = np.minimum(z, cap[k] + GRADE * np.maximum(0, np.abs(s - s[k]) - 6))
    on = (flag > 0) & (flag < 100); assert np.allclose(z[on], z0[on], atol=.02), "no room to descend from the bridge"
    ch = np.convolve((z != z0).astype(float), np.ones(9), "same") > 0; pad = np.pad(z, 3, mode="edge"); sm = sum(pad[3 + k:len(z) + 3 + k] for k in (-2, -1, 0, 1, 2)) / 5   # round the crests
    return np.where(ch & ~on, sm, z)
if __name__ == "__main__":
    f = os.path.join(os.path.dirname(__file__), "..", "..", "public", "data", "route.bin"); b = gzip.open(f).read(); n, step = np.frombuffer(b[:8], "<f4"); n = int(n)
    q = np.frombuffer(b[8:8 + 12 * n], "<f4").reshape(3, n); flag = np.frombuffer(b[8 + 12 * n:8 + 13 * n], "u1"); z = pass_under(q[:2].T.astype(float), q[2].astype(float), flag, step)
    i = np.where(np.abs(z - q[2]) > .01)[0]; print("changed s", i[0] * step if len(i) else None, i[-1] * step if len(i) else None, "by up to", np.abs(z - q[2]).max().round(2), "m; steepest there", (np.abs(np.diff(z)) / step)[i[0]:i[-1]].max().round(3) if len(i) else 0)
    open(f, "wb").write(gzip.compress(b[:8 + 8 * n] + z.astype("<f4").tobytes() + b[8 + 12 * n:], 9, mtime=0))
