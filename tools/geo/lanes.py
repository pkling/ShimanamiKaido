"""Shipping lanes and shipyards -> src/core/sealanes.json

Lanes: the cheapest way over mapped water between waypoints, keeping off the shore and passing bridges through their main
spans. The waypoints (which channels are used) follow the main fairways; the lines themselves are computed, not charted.
Yards: cranes and a hull in build stand on flat shore within reach of shipyards named in Overture places 2026-12-16.
Reads the baked public/data, so it can be run without any downloads.
"""
import gzip, heapq, json, math, os, struct, sys
import numpy as np
from scipy.ndimage import map_coordinates
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
D = os.path.join(ROOT, "public", "data"); info = json.load(open(f"{D}/world.json")); raw = gzip.decompress(open(f"{D}/terrain.bin", "rb").read())
nw, nh, cw, ch = struct.unpack("<4i", raw[:16]); n = nw * nh; b = np.frombuffer(raw, "u1", offset=16)
dh = (b[:n].astype(int) | (b[n:2 * n].astype(int) << 8)).reshape(nh, nw); H = np.cumsum(dh, 1).astype("i2") / 10
coast = np.cumsum(b[2 * n:2 * n + cw * ch].reshape(ch, cw).astype(int), 1).astype("u1").astype(float)
W, N0 = info["bounds"][0], -info["bounds"][3]
def grid(a, c, x, z):
    v = map_coordinates(a, [np.atleast_1d((np.asarray(z) - N0) / c - .5), np.atleast_1d((np.asarray(x) - W) / c - .5)], order=1, mode="nearest"); return v if np.ndim(x) else v[0]
def shore(x, z):
    q = (grid(coast, 16, x, z) - 128) / 127; m = np.minimum(abs(q), .995); return np.sign(q) * 100 * m / (1 - m)      # metres, + on land; saturates far out
G = 64; gw, gh = int(cw * 16 // G), int(ch * 16 // G); X = W + (np.arange(gw) + .5) * G; Z = N0 + (np.arange(gh) + .5) * G; XX, ZZ = np.meshgrid(X, Z)
S = shore(XX, ZZ); ROCK = np.max([shore(XX + a, ZZ + b) for a in (-16, 0, 16) for b in (-16, 0, 16)], axis=0) > -26                             # an islet anywhere in a cell closes it
# true distance to land, beyond the 100 m or so in which the baked field is accurate
from scipy.ndimage import distance_transform_edt
OFF = np.maximum(distance_transform_edt(S < 0) * G - G / 2, np.where(S < 0, -S, 0).clip(0, 90))
bar = np.zeros_like(S, bool); way = bar.copy()                                                                                           # bridge lines, open only in the middle of the main span
for q in info["bridges"]:
    mx, mz, ux, uz = q["mid"][0], -q["mid"][1], q["u"][0], -q["u"][1]; dx, dz = XX - mx, ZZ - mz; along, across = dx * ux + dz * uz, dx * -uz + dz * ux
    bar |= (abs(across) < 70) & (abs(along) < sum(q["spans"]) / 2 + 900); way |= (abs(across) < 80) & (abs(along) < max(q["spans"]) * .27)
bar &= ~way
B = {q["id"]: (q["mid"][0], -q["mid"][1]) for q in info["bridges"]}; L = {q["en"]: (q["x"], -q["y"]) for q in info["landmarks"]}
def cell(p): return int(np.clip((p[1] - N0) // G, 0, gh - 1)), int(np.clip((p[0] - W) // G, 0, gw - 1))
def float_off(p):                                                                                                      # nearest open water to a place on a quay
    d = np.hypot(XX - p[0], ZZ - p[1]) + np.where((S < -25) & ~bar, 0, 1e9); r, c = np.unravel_index(d.argmin(), d.shape); return X[c], Z[r]
def leg(a, c, want, least):
    s, t = cell(a), cell(c); near = lambda i, j, p: math.hypot(X[j] - p[0], Z[i] - p[1]); best = {s: 0.}; frm = {}; hp = [(0., s)]
    while hp:
        d, u = heapq.heappop(hp)
        if u == t: break
        if d > best[u]: continue
        for i, j in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1), (1, 2), (2, 1), (-1, 2), (-2, 1), (1, -2), (2, -1), (-1, -2), (-2, -1)):
            v = (u[0] + i, u[1] + j)
            if not (0 <= v[0] < gh and 0 <= v[1] < gw) or bar[v] or ((ROCK[v] or ROCK[u[0] + int(i / 2), u[1] + int(j / 2)] or ROCK[v[0] - int(i / 2), v[1] - int(j / 2)]) and least > 30 and min(near(*v, a), near(*v, c)) > 700): continue
            o = OFF[v]; lim = min(least, max(25, min(near(*v, a), near(*v, c)) * .5))
            if o < lim: continue
            k = d + math.hypot(i, j) * G * (1 + 3 * max(0, 1 - o / want) ** 2)
            if k < best.get(v, 1e18): best[v] = k; frm[v] = u; heapq.heappush(hp, (k, v))
    if t not in frm: raise SystemExit(f"no water between {a} and {c}")
    p = [t]
    while p[-1] != s: p.append(frm[p[-1]])
    return [(X[j], Z[i]) for i, j in p[::-1]]
def curve(P, m=16):                                                                                                    # the spline the game sails, sampled
    P = np.array(P, float); q = np.vstack([P[:1], P, P[-1:]]); t = np.linspace(0, 1, m, endpoint=False)[:, None]; o = []
    for i in range(len(P) - 1): p0, p1, p2, p3 = q[i:i + 4]; o.append(p1 + .5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0))))
    return np.vstack(o + [P[-1:]])
def thin(P, least):                                                                                                    # drop points while the curve stays clear and close
    P = [tuple(p) for p in P]; k = [P[0]] + P[4:-4:6] + [P[-1]]; full = np.array(P)
    def fine(Q):
        c = curve(Q); e = np.minimum(np.hypot(*(c - full[0]).T), np.hypot(*(c - full[-1]).T)); o = np.where(shore(*c.T) < 0, grid(OFF, G, *c.T), -9); o = np.where((shore(*c.T) > -30) & (e > 700) & (least > 30), -9, o); i = np.clip(((c[:, 1] - N0) // G).astype(int), 0, gh - 1), np.clip(((c[:, 0] - W) // G).astype(int), 0, gw - 1)
        return (o >= np.minimum(least * .85, np.maximum(12, e * .35))).all() and not bar[i].any()
    if not fine(k): k = P[::2] + [P[-1]]
    if not fine(k): k = P; print("  kept every point", fine(k))
    i = 1
    while i < len(k) - 1:
        t = k[:i] + k[i + 1:]
        if math.dist(k[i - 1], k[i + 1]) < 2600 and fine(t): k = t
        else: i += 1
    return k
def lane(model, pts, v, size, start, want=500, least=170, scale=1, **kw):
    P = [pts[0]]
    for a, c in zip(pts, pts[1:]): P += leg(a, c, want, least)[1:]
    q = thin(P, least); c = curve(q); print(f"{model:8} {np.hypot(*np.diff(c, axis=0).T).sum() / 1000:5.1f} km, {len(q):3} points, closest to land mid-way {grid(OFF, G, *c.T)[len(c) // 8:-len(c) // 8].min():4.0f} m")
    if not kw: q = [(x + math.copysign(6000, x) * (abs(x) > 15000), z) for x, z in q[:1]] + q + [(x + math.copysign(6000, x) * (abs(x) > 15000), z) for x, z in q[-1:]]          # open water beyond the map, so ships come and go out of sight
    return dict(model=model, path=[[round(float(x)), round(float(z))] for x, z in q], v=v, size=size, start=start, scale=scale, **kw)
E_, W_ = 19400, -15300
setoda = float_off((-900, -8800)); pier = float_off(L["Onomichi Station Pier"]); ikiiki = float_off(L["Yoshiumi Ikiiki-kan"])
rt = np.frombuffer(gzip.decompress(open(f"{D}/route.bin", "rb").read()), "<f4", 2); rn = int(rt[0]); xy = np.frombuffer(gzip.decompress(open(f"{D}/route.bin", "rb").read()), "<f4", 3 * rn, 8); mukai = float_off((xy[0], -xy[rn]))
k1, k2, k3 = B["kurushima1"], B["kurushima2"], B["kurushima3"]
lanes = [
    lane("cargo", [(W_, 7600), k3, (9000, 20500), (E_, 21500)], 5.2, 14, .36), lane("cargo", [(E_, 20300), (8000, 19300), k2, (W_, 7000)], 4.8, 14, .62, scale=.8),
    lane("cargo", [(W_, -7600), B["tatara"], (E_, 4000)], 4.6, 14, .45, scale=.7), lane("cargo", [(E_, -11300), B["innoshima"], (W_, -8800)], 4.5, 14, .5, least=100, scale=.75),
    lane("cruiser", [ikiiki, k1, k2, k3, k2, k1, ikiiki], 5.5, 8, .2, want=200, least=60, loop=True),                         # tidal-current sightseeing boats leave from Yoshiumi
    lane("cruiser", [pier, B["innoshima"], setoda], 8.5, 8, .4, want=250, least=60, shuttle=True), lane("ferry", [pier, mukai], 2.1, 6, .3, want=60, least=20, shuttle=True)]
# --- yards
sc = gzip.decompress(open(f"{D}/scenery.bin", "rb").read()); bn = struct.unpack("<i", sc[:4])[0]; bx = np.frombuffer(sc, "<f4", bn, 4); bz = -np.frombuffer(sc, "<f4", bn, 4 + 4 * bn); bw, bd, _r = (np.frombuffer(sc, "u1", bn, 4 + 8 * bn + k * bn).astype(float) for k in range(3))
YARDS = [("Naikai Zosen, Setoda", -554, -9038), ("Naikai Zosen, Innoshima", 8063, -5491), ("Hakata Zosen", 1319, 2800), ("Imabari Zosen", -11718, 13669), ("Onomichi Zosen", 11889, -20279), ("Mukaishima Dock", 8887, -18979)]
yards = []
for name, x0, z0 in YARDS:
    best = (1e9,)
    gx, gz = (a.ravel() for a in np.meshgrid(np.arange(x0 - 600, x0 + 601, 20), np.arange(z0 - 600, z0 + 601, 20))); sh = shore(gx, gz); k = (sh > 0) & (sh < 45)
    for x, z in zip(gx[k], gz[k]):
        e = 24; gx, gz = shore(x + e, z) - shore(x - e, z), shore(x, z + e) - shore(x, z - e); l = math.hypot(gx, gz)
        if l < 20: continue
        sx, sz = -gx / l, -gz / l                                                                                   # towards the sea: the dock's axis
        legs = [(x + a * sx - c * sz * .8, z + a * sz + c * sx * .8) for a in (-10, 10) for c in (-44, 44)]; lx, lz = np.array(legs).T
        if (shore(lx, lz) < 3).any() or (grid(H, 32, lx, lz) > 7).any() or shore(x + 75 * sx, z + 75 * sz) > -5 or OFF[cell((x + 330 * sx, z + 330 * sz))] < 40: continue
        r = np.maximum(bw, bd) / 2; near = np.hypot(bx - x, bz - z) < r * .8 + 50; hit = min(1.5, (np.minimum(bw, bd)[near]).sum() / 60)
        f = math.hypot(x - x0, z - z0) / 600 + hit
        if f < best[0]: best = (f, x, z, math.atan2(-sz, sx), hit)
    if best[0] > 1e8: print("no flat shore for", name); continue
    yards.append(dict(name=name, x=int(best[1]), z=int(best[2]), yaw=round(best[3], 2))); print(f"{name:26} {best[1]:.0f} {best[2]:.0f}  {math.hypot(best[1] - x0, best[2] - z0):.0f} m from the mapped place, built-over score {best[4]:.2f}")
json.dump(dict(licence="Derived from OpenStreetMap (ODbL 1.0) via Overture Maps, and Copernicus DEM GLO-30. Not under the MIT License: see public/THIRD-PARTY-NOTICES.txt", lanes=lanes, yards=yards), open(f"{ROOT}/src/core/sealanes.json", "w"), separators=(",", ":")); print(os.path.getsize(f"{ROOT}/src/core/sealanes.json"), "bytes")
