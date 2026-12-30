"""Expressway lines with heights, solved as one connected network.

OSM splits carriageways into many pieces, also in the middle of bridges. Solved one by one, some pieces missed the deck they
lead to by up to 30 m. Here every piece shares its end points with its neighbours, and whatever lies on a main bridge is pinned to that
bridge's deck, so roads arrive at the height of the bridge and carry on smoothly.

As a script it replaces only the expressway in the committed scenery.bin; it needs segment.parquet (see fetch_overture.py).
Line class: 1, plus 2 where the first point is a tunnel mouth, plus 4 where the last one is.
"""
import gzip, os, struct
import numpy as np, shapely
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
from common import *
from bridges import BRIDGES, frame, deck
ROOM = 7.4                                                                                           # between the middle of a carriageway and the middle of the path
STEP, STEEP, CLEAR = 8.0, .06, 5.2                                                                  # CLEAR: carriageway above the cycle path, where the slab is 1.6 m deep
def motorways(rows, samp, route_xy, route_z, route_flag):
    """Every crossing of the cycle path is mapped with the expressway on top (a bridge, or a culvert below it), so it is held clear there."""
    tree = cKDTree(route_xy); segs = []; pid = {}; XY = []
    def node(p):
        k = (round(p[0] / .5), round(p[1] / .5))
        if k not in pid: pid[k] = len(XY); XY.append(p)
        return pid[k]
    for r in rows:
        if r["class"] != "motorway": continue
        g = geom(r); c = np.array(g.coords)[:, :2]
        if tree.query(c)[0].min() > 3000 or g.length < 1: continue
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]; n = max(2, round(d[-1] / STEP) + 1); s = np.linspace(0, d[-1], n); p = np.c_[np.interp(s, d, c[:, 0]), np.interp(s, d, c[:, 1])]; T = s / s[-1]; br = np.zeros(n, bool); tn = br.copy()
        for f in r["road_flags"] or []:
            a, e = f["between"] or (0, 1); br |= ("is_bridge" in f["values"]) & (T >= a) & (T <= e); tn |= ("is_tunnel" in f["values"]) & (T >= a) & (T <= e)
        ids = [node(p[0])]
        for q in p[1:-1]: ids.append(len(XY)); XY.append(q)
        ids.append(node(p[-1])); segs.append((np.array(ids), p, br, tn))
    P = np.array(XY); N = len(P); target = np.zeros(N); w = np.full(N, 1e-7); main = np.zeros(N, bool); I, J, V = [], [], []; row = 0; ends = {}; tun = np.zeros(N, bool)
    for ids, p, br, tn in segs:
        t = np.gradient(p, axis=0); t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]; nr = np.c_[-t[:, 1], t[:, 0]]; h = np.maximum(np.median([samp(p + nr * o) for o in (-14, 0, 14)], axis=0), 2.6)
        free = ~(br | tn); target[ids] = np.where(main[ids], target[ids], h); w[ids[free]] = np.maximum(w[ids[free]], 1.); tun[ids[1:-1]] = tn[1:-1]
        for b in BRIDGES:
            m, u, n, A, B = frame(b); d = p - m; tt = d @ u; ll = d @ n; k = (tt >= A - .5) & (tt <= B + .5) & (np.abs(ll) < b["width"] / 2 + 1) & (np.abs(t @ u) > .95)
            target[ids[k]] = deck(b, tt[k]) + (9.5 if b.get("lower") else 0); w[ids[k]] = 1e5; main[ids[k]] = True
        for a, i, c in zip(ids, ids[1:], ids[2:]): I += [row] * 3; J += [a, i, c]; V += [1, -2, 1]; row += 1
        for e, q, v in ((ids[0], ids[1], t[0]), (ids[-1], ids[-2], -t[-1])): ends.setdefault(e, []).append((q, v))
    for e, l in ends.items():                                                                        # carry the slope from one piece into the next
        for i, (q, v) in enumerate(l):
            for q2, v2 in l[i + 1:]:
                if v @ v2 < -.9: I += [row] * 3; J += [q, e, q2]; V += [1, -2, 1]; row += 1
    D = sparse.csr_matrix((V, (I, J)), (row, N)) / STEP ** 2; base = sparse.diags(w) + 6e5 * D.T @ D + 1e-9 * sparse.eye(N); z = spsolve(base.tocsc(), w * target)
    e0 = np.concatenate([i[0][:-1] for i in segs]); e1 = np.concatenate([i[0][1:] for i in segs]); L = np.maximum(np.hypot(*(P[e1] - P[e0]).T), .5); free = ~(main[e0] & main[e1]); hot = np.zeros(len(e0)); up = hot.copy()
    over = np.full(N, -1e9); deckside = np.zeros(len(route_z), bool)
    for i in np.nonzero((route_flag > 0) & (route_flag < 100))[0]: deckside[max(0, i - 12):i + 13] = True      # beside a main bridge the two run level
    rt = np.gradient(route_xy, axis=0); rt /= np.maximum(np.hypot(*rt.T), 1e-6)[:, None]
    def along(p): t = np.gradient(p, axis=0); return t / np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    for ids, p, br, tn in segs:
        d, j = tree.query(p); beside = np.abs((along(p) * rt[j]).sum(1)) > .86; k = (d < np.where(beside, 3, 13)) & ~deckside[j] & ~main[ids]; over[ids[k]] = np.maximum(over[ids[k]], route_z[j[k]] + CLEAR)
    low = np.zeros(N, bool)
    for _ in range(60):                                                                               # expressways climb gently: hold what is too steep at the limit and solve again
        g = (z[e1] - z[e0]) / L; new = free & (np.abs(g) > STEEP * 1.02) & (hot == 0); sag = ~low & (z < over - .05)
        if not (new.any() or sag.any()): break
        up[new] = np.sign(g[new]) * STEEP; hot[new] = 40.; k = np.nonzero(hot)[0]; r = np.arange(len(k)); G = sparse.csr_matrix((np.r_[1 / L[k], -1 / L[k]], (np.r_[r, r], np.r_[e1[k], e0[k]])), (len(k), N)); h = 1e4 * hot[k]; low |= sag; lw = np.where(low, 3e3, 0.); z = spsolve((base + G.T @ sparse.diags(h) @ G + sparse.diags(lw)).tocsc(), w * target + lw * np.where(low, over, 0) + G.T @ (h * up[k]))
    # where a carriageway runs beside the path at its height, it moves over until there is room for its barrier between the two
    move = np.zeros((N, 2)); size = np.zeros(N)
    for ids, p, br, tn in segs:
        d, j = tree.query(p); t = along(p); nr = np.c_[-t[:, 1], t[:, 0]]; side = np.sign(((p - route_xy[j]) * nr).sum(1)); k = (d < ROOM) & (np.abs(z[ids] - route_z[j]) < 4.6) & (np.abs((t * rt[j]).sum(1)) > .5)
        if not k.any(): continue
        sd = np.sign((side * np.clip(d, 0, 30))[max(0, np.nonzero(k)[0][0] - 8):np.nonzero(k)[0][-1] + 9].sum()) or 1; need = np.where(k, ROOM - side * sd * d, 0); s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        env = np.clip((need[None] - .14 * np.abs(s[:, None] - s[None])).max(1), 0, None); new = env > size[ids]; move[ids[new]] = (nr * (sd * env)[:, None])[new]; size[ids[new]] = env[new]
    segs = [(ids, p + move[ids], br, tn) for ids, p, br, tn in segs]
    out = []; grade = 0
    for ids, p, br, tn in segs:
        c = np.where(main[ids], 2, np.where(tn, 3, 1)); c[[0, -1]] = [2 if main[i] else 3 if t else 1 for i, t in ((ids[0], tn[0] and tn[1]), (ids[-1], tn[-1] and tn[-2]))]; a = 0
        while a < len(c):
            e = a
            while e + 1 < len(c) and c[e + 1] == c[a]: e += 1
            if c[a] == 1 or (c[a] == 2 and False):
                lo, hi = max(a - 1, 0), min(e + 1, len(c) - 1); q = np.c_[p, z[ids]][lo:hi + 1].copy()
                for k, inner, other in ((0, 1, lo), (-1, -2, hi)):                                    # stop exactly where the bridge model starts
                    if c[other] == 2 and len(q) > 1:
                        for b in BRIDGES:
                            m, u, _, A, B = frame(b); s0, s1 = (q[k, :2] - m) @ u, (q[inner, :2] - m) @ u
                            for E_ in (A, B):
                                if min(s0, s1) - .6 <= E_ <= max(s0, s1) + .6 and abs(s1 - s0) > 1 and abs((q[k, :2] - m) @ np.array([-u[1], u[0]])) < 30: f = np.clip((E_ - s1) / (s0 - s1), 0, 1); q[k] = q[inner] + (q[k] - q[inner]) * f
                if len(q) > 1 and np.hypot(*(q[-1] - q[0])[:2]) > 1: grade = max(grade, np.abs(np.diff(q[:, 2]) / np.maximum(np.hypot(*np.diff(q[:, :2], axis=0).T), 2)).max()); out.append((1 + 2 * (a > 0 and c[a - 1] == 3) + 4 * (e < len(c) - 1 and c[e + 1] == 3), q))
            a = e + 1
    print("expressway:", len(segs), "pieces,", len(out), "lines drawn, steepest", round(grade * 100, 1), "%"); return out
def pack(items):
    xyz = np.concatenate([i[1] for i in items]).astype("<f4"); return np.array([len(items)], "<i4").tobytes() + np.array([i[0] for i in items], "u1").tobytes() + np.array([len(i[1]) for i in items], "<u2").tobytes() + xyz.T.tobytes()
if __name__ == "__main__":
    from scipy.ndimage import map_coordinates
    raw = gzip.decompress(open(f"{OUT}/terrain.bin", "rb").read()); nw, nh = struct.unpack("<2i", raw[:8]); b = np.frombuffer(raw, "u1", offset=16); n = nw * nh; H = np.cumsum((b[:n].astype(int) | (b[n:2 * n].astype(int) << 8)).reshape(nh, nw), 1).astype("i2") / 10
    samp = lambda q: map_coordinates(H, [(N - q[:, 1]) / 32 - .5, (q[:, 0] - W) / 32 - .5], order=1, mode="nearest")
    r = gzip.decompress(open(f"{OUT}/route.bin", "rb").read()); rn = int(np.frombuffer(r, "<f4", 1)[0]); xy = np.frombuffer(r, "<f4", 2 * rn, 8).reshape(2, rn).T; rz = np.frombuffer(r, "<f4", rn, 8 + 8 * rn).astype(float); rf = np.frombuffer(r, "u1", rn, 8 + 12 * rn)
    s = gzip.decompress(open(f"{OUT}/scenery.bin", "rb").read()); bn = struct.unpack("<i", s[:4])[0]; o = 4 + 13 * bn
    def skip(o): c = struct.unpack("<i", s[o:o + 4])[0]; m = int(np.frombuffer(s, "<u2", c, o + 4 + c).sum()); return o + 4 + 3 * c + 12 * m
    a = skip(o); e = skip(a); new = s[:a] + pack(motorways(load("segment", ["geometry", "class", "road_flags", "subtype"]), samp, xy, rz, rf)) + s[e:]
    open(f"{OUT}/scenery.bin", "wb").write(gzip.compress(new, 9, mtime=0)); print(len(s), "->", len(new))
