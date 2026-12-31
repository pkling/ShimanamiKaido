"""Where the cycle route crosses beneath an expressway deck, make sure it really is beneath it: the profile is lowered
until a rider clears the underside, with approaches no steeper than the ramps elsewhere. bake_vector.py calls pass_under();
then meet_decks() makes each approach arrive exactly at the height of its bridge, and long_spans() carries viaducts
clear of the route's own lower turns.
Run on its own, this file applies the same steps to the route.bin already in public/data."""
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
def meet_decks(z, flag, step, reach=100.):
    """An approach that ends a little above or below its deck would leave a kink at the joint: spread the difference over the approach."""
    z = z.copy(); on = (flag > 0) & (flag < 100); m = int(reach / step)
    for i in np.where(on[1:] != on[:-1])[0]:
        d = 1 if on[i + 1] else -1                                                        # the way onto the deck
        if on[max(0, min(len(z) - 1, i - d * 8))]: continue                               # deck to deck
        k = np.arange(i - 3, i + 5); kink = (z[k + 1] - z[k]) - (z[k] - z[k - 1] + z[k + 2] - z[k + 1]) / 2; j = k[np.abs(kink).argmax()]; gap = kink[np.abs(kink).argmax()] * d
        if abs(gap) < .1: continue
        q = np.arange(m + 1); f = 1 - q / m; f = f * f * (3 - 2 * f); z[(j if d > 0 else j + 1) - d * q] += gap * f; print("deck joint at", j * step, "approach raised by", round(float(gap), 2), "m")
    return z
def long_spans(P, z, flag, step, reach=24., drop=3.5):
    """A viaduct goes on until it is clear of the lower road it crosses, and of a road beside that one: otherwise its embankment lies across them."""
    flag = flag.copy(); n = len(z); low = lambda i: bool(np.any((np.hypot(*(P - P[i]).T) < reach) & (np.abs(np.arange(n) - i) > 25) & (z < z[i] - drop) & (flag == 0)))
    for d in (1, -1):
        for i in [i for i in range(1, n - 1) if flag[i] == 100 and flag[i + d] == 0]:
            j = i + d
            while 0 < j < n - 1 and flag[j] == 0 and low(j): flag[j] = 100; j += d
            if j != i + d: print("viaduct at", i * step, "carried on to", (j - d) * step)
    return flag
if __name__ == "__main__":
    f = os.path.join(os.path.dirname(__file__), "..", "..", "public", "data", "route.bin"); b = gzip.open(f).read(); n, step = np.frombuffer(b[:8], "<f4"); n = int(n)
    q = np.frombuffer(b[8:8 + 12 * n], "<f4").reshape(3, n); flag = np.frombuffer(b[8 + 12 * n:8 + 13 * n], "u1"); z = pass_under(q[:2].T.astype(float), q[2].astype(float), flag, step); z = meet_decks(z, flag, step); flag = long_spans(q[:2].T.astype(float), z, flag, step)
    i = np.where(np.abs(z - q[2]) > .01)[0]; print("changed s", i[0] * step if len(i) else None, i[-1] * step if len(i) else None, "by up to", np.abs(z - q[2]).max().round(2), "m; steepest there", (np.abs(np.diff(z)) / step)[i[0]:i[-1]].max().round(3) if len(i) else 0)
    open(f, "wb").write(gzip.compress(b[:8 + 8 * n] + z.astype("<f4").tobytes() + flag.astype("u1").tobytes() + b[8 + 13 * n:], 9, mtime=0))
