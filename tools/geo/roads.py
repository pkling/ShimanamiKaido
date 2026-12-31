"""Side roads near the route. Where the route is a shared road it stands in for the mapped one; beside a cycle path the
mapped road is moved over just enough for both to fit, and roads that cross it run on beneath it unbroken.

Run on its own to renew only the road layer of scenery.bin: needs raw/segment.parquet and the baked route.bin."""
import gzip
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
from common import *

RC = dict(primary=1, trunk=1, secondary=2, tertiary=3, unclassified=4, residential=5, service=6, living_street=5, track=7)
HALF = [0, 3.4, 3.1, 2.8, 2.2, 1.9, 1.6, 1.3]  # SIDE_HALF in src/render/road.ts
GAP = .5     # kerb between the two, m (ours)
JOIN = 16.   # how far a road runs on under the shared road it turns into, m
def smooth_path(path):
    """Share of cycle path, eased from one width to the other: as Route.share in src/core/geo.ts."""
    a = path.astype(float); k = np.ones(7) / 7
    for _ in range(2): a = np.convolve(np.pad(a, 3, mode="edge"), k, "valid")
    return a
def dense(q, step=3.):
    out = [q[:1]]
    for a, b in zip(q, q[1:]): n = max(1, int(np.ceil(np.hypot(*(b - a)) / step))); out.append(a + (b - a) * (np.arange(1, n + 1) / n)[:, None])
    return np.concatenate(out)
def runs(m): i = np.where(m)[0]; return [r for r in np.split(i, np.where(np.diff(i) > 1)[0] + 1) if len(r)]

def side_roads(segments, P, path, flag, step):
    tree = cKDTree(P); near = lambda g: float(tree.query(shapely.get_coordinates(g)[:, :2])[0].min())
    T = np.gradient(P, axis=0); T /= np.hypot(*T.T)[:, None]; N_ = np.c_[-T[:, 1], T[:, 0]]; share = smooth_path(path); wide = 3.5 - 2 * share
    ground = flag == 0; stands_in = np.zeros(len(P), bool)
    for r in runs(ground & (path == 0)): j = int(JOIN / step); a = r[0] + (j if r[0] > 0 else 0); b = r[-1] - (j if r[-1] < len(P) - 1 else 0); stands_in[a:b + 1] = True
    cut = shapely.unary_union([shapely.LineString(P[r]).buffer(3.3) for r in runs(stands_in) if len(r) > 1]); shapely.prepare(cut)
    on_ground = np.where(ground)[0]; low = cKDTree(P[on_ground])  # not the ramp overhead
    # full shift beside a cycle path, none where the road and the route are one
    shared = np.where(path == 0)[0]; away = np.abs(cKDTree(shared[:, None]).query(np.arange(len(P))[:, None])[0]) * step; ease = np.clip((away - 8) / 32, 0, 1); ease = ease * ease * (3 - 2 * ease)
    def split_own(q):
        """Take out the stretches where this line is the cycle path itself, or the bridge that carries the route. Roads that pass beneath run on."""
        d, i = tree.query(q); u = np.gradient(q, axis=0); u /= np.maximum(np.hypot(*u.T), 1e-9)[:, None]; own = (d < 2.4) & (np.abs((u * T[i]).sum(1)) > .85) & (~ground[i] | (path[i] == 1)); gone = np.zeros(len(q), bool)
        for r in runs(own):
            if len(r) > 4 and np.median(np.abs(((q[r] - P[i[r]]) * N_[i[r]]).sum(1))) < 1.2: gone[r[(away[i[r]] > JOIN) | ~ground[i[r]]]] = True
        return [q[r] for r in runs(~gone) if len(r) > 1]
    out = []
    for r in segments:
        k = RC.get(r["class"])
        if not k: continue
        g = geom(r); d = near(g)
        if d >= (900 if k < 6 else 350): continue
        g = g.simplify(.8)
        if d >= 30: out.append((k, np.array(g.coords)[:, :2], False)); continue
        for h in shapely.get_parts(g.difference(cut) if cut.intersects(g) else g):
            if h.geom_type != "LineString" or h.length < .5: continue
            for q in split_own(dense(np.array(h.coords)[:, :2])):
                if (cut.intersects(g) or len(q) < 3) and np.hypot(*np.diff(q, axis=0).T).sum() < (12 if cut.intersects(g) else .5): continue
                out.append((k, q, True))
    # move over: worked out per line, then shared by every line that meets at a point so that no junction comes apart
    moves, at = [], {}
    for k, q, close in out:
        m = np.zeros(len(q))[:, None] * [0., 0.]
        if close and len(q) > 1:
            d, i = low.query(q); i = on_ground[i]; u = np.gradient(q, axis=0); u /= np.maximum(np.hypot(*u.T), 1e-9)[:, None]; al = np.clip((np.abs((u * T[i]).sum(1)) - .8) / .15, 0, 1); lat = ((q - P[i]) * N_[i]).sum(1); need = wide[i] + HALF[k] + GAP
            for r in runs((d < need + 2) & (al > 0) & ground[i]):
                side = np.where(lat[r] < 0, -1, 1); flip = np.where(np.diff(side) != 0)[0] + .5  # where it crosses to the other side, it is left alone
                far = np.abs(np.arange(len(r))[:, None] - flip).min(1) * 3 if len(flip) else np.full(len(r), 99.); calm = np.clip((far - 4) / 24, 0, 1); calm = calm * calm * (3 - 2 * calm)
                x = need[r] - np.abs(lat[r]); v = np.maximum((x + np.sqrt(x * x + .25)) / 2 - .06, 0); m[r] = N_[i[r]] * (v * al[r] * ease[i[r]] * calm * side)[:, None]
            if len(q) > 6:
                s = np.c_[gaussian_filter1d(m[:, 0], 1.5, mode="nearest"), gaussian_filter1d(m[:, 1], 1.5, mode="nearest")]; m = np.where(np.hypot(*m.T)[:, None] > 0, np.where(np.hypot(*s.T)[:, None] > np.hypot(*m.T)[:, None], s, m), s)
        moves.append(m)
        for p, v in zip(q, m):
            key = (round(p[0], 1), round(p[1], 1)); o = at.get(key)
            if np.hypot(*v) > (np.hypot(*o) if o is not None else 0): at[key] = v
    done = []
    for (k, q, close), m in zip(out, moves):
        if close or any((round(p[0], 1), round(p[1], 1)) in at for p in (q[0], q[-1])):
            q = q + np.array([at.get((round(p[0], 1), round(p[1], 1)), (0., 0.)) for p in q]); q = np.array(shapely.LineString(q).simplify(.08).coords)
        done.append((k, q))
    return done

if __name__ == "__main__":
    b = gzip.decompress(open(f"{OUT}/route.bin", "rb").read()); n, step = np.frombuffer(b, "<f4", 2); n = int(n); f = np.frombuffer(b, "<f4", 3 * n, 8).reshape(3, n)
    new = side_roads(load("segment"), f[:2].T.astype(float), np.frombuffer(b, "u1", n, 8 + 13 * n), np.frombuffer(b, "u1", n, 8 + 12 * n), float(step))
    s = gzip.decompress(open(f"{OUT}/scenery.bin", "rb").read()); a = 4 + 13 * int(np.frombuffer(s, "<i4", 1)[0]); c = int(np.frombuffer(s, "<i4", 1, a)[0]); e = a + 4 + 3 * c + 12 * int(np.frombuffer(s, "<u2", c, a + 4 + c).sum())
    raw = s[:a] + poly_bytes(new) + s[e:]; open(f"{OUT}/scenery.bin", "wb").write(gzip.compress(raw, 9, mtime=0)); print("roads", c, "->", len(new), "points", sum(len(q) for _, q in new))
