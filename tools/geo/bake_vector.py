"""Bake route.bin, scenery.bin and world.json from raw layers + terrain.npz."""
import gzip, json, math, os
from scipy import sparse
from scipy.sparse.linalg import spsolve
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree
from common import *
from bridges import BRIDGES, frame, deck
from landmarks import LANDMARKS

Z = np.load(f"{RAW}/terrain.npz"); H = Z["h"]; SD = Z["sd"]
def samp(a, q, g): return map_coordinates(a, [(N - q[:, 1]) / g - .5, (q[:, 0] - W) / g - .5], order=1, mode="nearest")
def resample(p, step, extra=None):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; k = np.r_[True, np.diff(d) > 1e-6]; p, d = p[k], d[k]
    s = np.arange(0, d[-1], step); out = np.c_[np.interp(s, d, p[:, 0]), np.interp(s, d, p[:, 1])]
    return (out, s) if extra is None else (out, s, [np.asarray(e)[k][np.minimum(np.searchsorted(d, s), len(d) - 1)] for e in extra])
def smooth_profile(target, weight, step, lam):
    n = len(target); D = sparse.diags([1., -2., 1.], [0, 1, 2], shape=(n - 2, n), dtype=float) / step**2
    return spsolve((sparse.diags(weight) + lam * D.T @ D).tocsc(), weight * target)
def limit_grade(z, fixed, step, g):
    lo = np.where(fixed, z, -1e9); hi = np.where(fixed, z, 1e9)
    zz = z.copy()
    for _ in range(3):
        for i in range(1, len(zz)):
            if not fixed[i]: zz[i] = min(max(zz[i], zz[i-1] - g * step), zz[i-1] + g * step)
        for i in range(len(zz) - 2, -1, -1):
            if not fixed[i]: zz[i] = min(max(zz[i], zz[i+1] - g * step), zz[i+1] + g * step)
    return zz

def profile(p, isbr, step, lateral, gmax, lam, soft=None):
    """Snap to bridge frames and solve a smooth elevation profile. lateral: fn(b)->offset or None (keep own)."""
    fixed = np.zeros(len(p), bool); bid = np.zeros(len(p), "uint8"); t = samp(H, p, 32)
    # median ground across the road, so kerbside cuttings do not dominate
    tan = np.gradient(p, axis=0); tan /= np.maximum(np.hypot(*tan.T), 1e-6)[:, None]; nrm = np.c_[-tan[:, 1], tan[:, 0]]
    t = np.median([samp(H, p + nrm * o, 32) for o in (-14, 0, 14)], axis=0)
    t = np.maximum(t, 2.6); w = np.where(isbr, 1e-7, 1.0)
    if soft is not None: w = np.where(soft & ~isbr, .03, w)  # purpose-built ramps: even gradient beats noisy DEM
    P = p.copy()
    for k, b in enumerate(BRIDGES):
        m, u, n, A, B = frame(b); d = p - m; tt = d @ u; ll = d @ n; off = lateral(b)
        near = np.abs(ll - (off if off is not None else 0)) < 45
        along = np.abs(tan @ u) > .9
        main = (tt >= A - 4) & (tt <= B + 4) & near & along
        # the approach spirals pass beneath the deck, so keep only the longest unbroken run
        ii = np.where(main)[0]
        if len(ii) == 0: continue
        r_ = max(np.split(ii, np.where(np.diff(ii) > 4)[0] + 1), key=len); main[:] = False; main[r_] = True
        if main.sum() * step < .5 * (B - A): continue
        if off is not None:
            i = np.arange(len(p)); a, e = i[main].min(), i[main].max(); core = (i >= a) & (i <= e)
            f = np.clip(1 - np.maximum(a - i, i - e) * step / 40, 0, 1); f = np.where(core, 1, f); f = f * f * (3 - 2 * f)
            P += (n * ((off - ll) * f)[:, None]); main = core
        dz = b.get("road_dz", 0) if off is None else 0
        t[main] = deck(b, tt[main]) + (9.5 if (off is None and b.get("lower")) else 0); w[main] = 1e4; fixed |= main; bid[main] = k + 1
    z = smooth_profile(t, w, step, lam); z = limit_grade(z, fixed, step, gmax)
    z = np.where(fixed, z, np.maximum(gaussian_filter1d(z, 24 / step), 2.4)); z = np.where(fixed, z, gaussian_filter1d(z, 8 / step))
    return P, z, bid, fixed

STEP = 4.0
R = json.load(open(f"{RAW}/route.json")); pts = np.array(R["pts"])
import re
ramp = [int(bool(re.search('しまなみ海道サイクリング|自転車道', t[2]))) for t in R["tags"]]
def ride(line, ds=.5, look=7.0, rmin=5.5):
    """Follow a polyline the way a bicycle would (pure pursuit with a minimum turning radius). Straights are
    kept exactly; junction corners and ramp hairpins become curves. Returns points and the source index of each."""
    n = len(line); k = int(look / ds); p = line[0].copy(); d = line[min(k, n - 1)] - p; a = math.atan2(d[1], d[0]); i = 0; out = [p.copy()]; src = [0]
    while i < n - 2 and len(out) < 2 * n:
        w = line[i:i + int(6 / ds)]; i += int(np.argmin(((w - p) ** 2).sum(1))); t = line[min(i + k, n - 1)] - p; D = math.hypot(*t)
        if D < ds: break
        c = 2 * math.sin(max(-math.pi / 2, min(math.pi / 2, (math.atan2(t[1], t[0]) - a + math.pi) % (2 * math.pi) - math.pi))) / D
        a += ds * max(-1 / rmin, min(1 / rmin, c)); p = p + ds * np.array([math.cos(a), math.sin(a)]); out.append(p); src.append(i)
    return np.array(out), np.array(src)
q, s, (br, tn, ramp) = resample(pts, .5, [[t[0] for t in R["tags"]], [t[1] for t in R["tags"]], ramp]); raw_len = s[-1]
e, src = ride(q); br, tn, ramp = br[src], tn[src], ramp[src]
off = cKDTree(q).query(e)[0]; q, s, (br, tn, ramp) = resample(e, STEP, [br, tn, ramp])
u = np.diff(q, axis=0); u /= np.hypot(*u.T)[:, None]; turn = np.degrees(np.arccos(np.clip((u[1:] * u[:-1]).sum(1), -1, 1)))
print(f"traced {raw_len:.0f} m as {s[-1]:.0f} m; off the mapped line by {off.mean():.2f} m on average, {off.max():.1f} m at most; sharpest 4 m step {turn.max():.0f} deg")
P, z, bid, fixed = profile(q, br > 0, STEP, lambda b: b["off"], .065, 3e5, ramp > 0)
P = np.c_[gaussian_filter1d(P[:, 0], 1.0), gaussian_filter1d(P[:, 1], 1.0)]
L = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
P3, S2, (br, tn, bid, ramp) = resample(P, STEP, [br, tn, bid, ramp]); z = np.interp(S2, L, z)
ground = samp(H, P3, 32)
flag = bid.copy(); flag[(bid == 0) & (br > 0)] = np.where(z[(bid == 0) & (br > 0)] - ground[(bid == 0) & (br > 0)] > 1.5, 100, 0)
flag[(flag == 0) & (z - ground > 9)] = 100
from underpass import pass_under
z = pass_under(P3, z, flag, STEP)
grade = np.diff(z) / STEP
i_ = np.argsort(-np.abs(grade))[:1]; print("steepest at", S2[i_], flag[i_])
print(f"route {S2[-1]/1000:.2f} km, elev {z.min():.1f}..{z.max():.1f}, max grade {np.abs(grade).max()*100:.1f}%, climb {np.clip(np.diff(z),0,None).sum():.0f} m, viaduct {np.sum(flag==100)*STEP:.0f} m")
bs = {}
for k, b in enumerate(BRIDGES):
    i = np.where(flag == k + 1)[0]; bs[b["id"]] = (float(S2[i[0]]), float(S2[i[-1]])); print(b["id"], bs[b["id"]], "expected", sum(b["spans"]))
def gz(name, raw): open(f"{OUT}/{name}", "wb").write(gzip.compress(raw, 9, mtime=0)); print(name, len(raw), os.path.getsize(f"{OUT}/{name}"))
n = len(P3)
gz("route.bin", np.array([n, STEP], "<f4").tobytes() + P3.astype("<f4").T.tobytes() + z.astype("<f4").tobytes() + flag.astype("uint8").tobytes() + ((ramp > 0) | ((flag > 0) & (flag < 100))).astype("uint8").tobytes())

# --- everything else is selected by distance to the route
tree = cKDTree(P3)
line = shapely.LineString(P3).simplify(15); shapely.prepare(line)
rng = np.random.default_rng(3)
def NEAR(g):  # cheap distance: nearest route point to the geometry's vertices
    return float(tree.query(shapely.get_coordinates(g)[:, :2])[0].min())
def poly_bytes(items):  # items: (class byte, coords Nx2 or Nx3) -> packed
    hdr = np.array([len(items)], "<i4").tobytes()
    cls = np.array([i[0] for i in items], "uint8").tobytes(); cnt = np.array([len(i[1]) for i in items], "<u2").tobytes()
    xyz = np.concatenate([np.c_[i[1], np.zeros(len(i[1]))] if i[1].shape[1] == 2 else i[1] for i in items]).astype("<f4")
    return hdr + cls + cnt + xyz.T.tobytes()
RC = dict(primary=1, trunk=1, secondary=2, tertiary=3, unclassified=4, residential=5, service=6, living_street=5, track=7)
roads, mways, rails = [], [], []
corridor = shapely.unary_union([shapely.LineString(P3[i:i+26]).buffer(2.8) for i in range(0, len(P3) - 1, 25)]); shapely.prepare(corridor)

for r in load("segment"):
    g = geom(r)
    fl = r["road_flags"] or []
    if r["subtype"] == "rail" and r["class"] == "standard_gauge" and NEAR(g) < 2500: rails.append((0, np.array(g.simplify(1).coords)[:, :2]))
    if r["class"] == "motorway" and NEAR(g) < 3000 and g.length > 60:
        isb = np.zeros(len(g.coords)); p0 = np.array(g.coords)[:, :2]; p, s0 = resample(p0, 8.0)
        if len(p) < 6: continue
        T = s0 / s0[-1]; b_ = np.zeros(len(p), bool); t_ = np.zeros(len(p), bool)
        for f in fl:
            a, e = f["between"] or (0, 1)
            if "is_bridge" in f["values"]: b_ |= (T >= a) & (T <= e)
            if "is_tunnel" in f["values"]: t_ |= (T >= a) & (T <= e)
        Pm, zm, bm, fx = profile(p, b_ | t_, 8.0, lambda b: None, .05, 1e6)
        c = np.where(bm > 0, 2, np.where(t_, 3, 1))  # 2: main bridge (mesh from Blender), 3: tunnel
        cut = np.r_[0, np.where(np.diff(c))[0] + 1, len(c)]
        for a, e in zip(cut, cut[1:]):
            if c[a] == 1 and e - a > 2: mways.append((1, np.c_[Pm, zm][a:min(e + 1, len(c))]))
    k = RC.get(r["class"])
    if k and NEAR(g) < (900 if k < 6 else 350):
        g2 = g.simplify(.8)
        if NEAR(g) < 10: g2 = shapely.intersection(g2, g2) if not corridor.intersects(g2) else g2.difference(corridor)
        for h in getattr(g2, "geoms", [g2]):
            if h.length > 12: roads.append((k, np.array(h.coords)[:, :2]))
bl = load("building", ["geometry", "height", "class", "num_floors"])
G = shapely.from_wkb([r["geometry"] for r in bl]); G = shapely.transform(G, lambda a: np.array(fwd(a[:, 0], a[:, 1])).T)
c = shapely.get_coordinates(shapely.centroid(G)); d, _ = tree.query(c); ar = shapely.area(G)
sel = (ar > 14) & ((d < 1000) | ((d < 4500) & (ar > 70) & (rng.random(len(G)) < .55)) | ((d < 9000) & (ar > 900)))
sel[sel] = ~shapely.intersects(corridor, G[sel])
idx = np.where(sel)[0]; box = shapely.oriented_envelope(G[idx]); co = [np.array(b.exterior.coords)[:4] if b.geom_type == "Polygon" else None for b in box]
out = []
for i, q4 in zip(idx, co):
    if q4 is None: continue
    e1, e2 = q4[1] - q4[0], q4[2] - q4[1]; w_, d_ = np.hypot(*e1), np.hypot(*e2)
    if w_ < d_: e1, w_, d_ = e2, d_, w_
    fill = np.sqrt(np.clip(ar[i] / (w_ * d_), .5, 1)); rot = np.arctan2(e1[1], e1[0]) % np.pi
    h = bl[i]["height"] or ((bl[i]["num_floors"] or 0) * 3.2) or (3.2 if ar[i] < 40 else rng.choice([4.2, 6.2, 6.6]) if ar[i] < 260 else rng.uniform(6, 9) if ar[i] < 900 else rng.uniform(8, 14))
    ty = 0 if ar[i] < 40 else 1 if (ar[i] < 420 and h < 10) else 2 if h >= 10 and ar[i] < 1500 else 3
    cc = q4.mean(0); out.append((cc[0], cc[1], min(w_ * fill, 250), min(d_ * fill, 250), rot, min(h, 60), ty))
o = np.array(out); print("buildings", len(o))
lines = []
for r in load("infrastructure"):
    g = geom(r)
    if r["class"] in ("breakwater", "pier") and NEAR(g) < 4000:
        if g.geom_type == "LineString" and g.length > 12: lines.append((1 if r["class"] == "breakwater" else 2, np.array(g.simplify(1).coords)[:, :2]))
        elif g.geom_type == "Polygon": 
            e = np.array(g.oriented_envelope.exterior.coords); a, b_, c_ = e[0], e[1], e[2]
            if np.hypot(*(b_ - a)) < np.hypot(*(c_ - b_)): a, b_, c_ = b_, c_, e[3]
            if np.hypot(*(b_ - a)) > 12: lines.append((3 if r["class"] == "breakwater" else 4, np.array([(a + e[3]) / 2 if False else a + (c_ - b_) / 2, b_ + (c_ - b_) / 2])))
pw = np.array([geom(r).centroid.coords[0] for r in load("infrastructure") if r["class"] == "power_tower"]); pw = pw[tree.query(pw)[0] < 6000]
gz("scenery.bin",
   np.array([len(o)], "<i4").tobytes() + o[:, 0].astype("<f4").tobytes() + o[:, 1].astype("<f4").tobytes() + b"".join(np.round(v).clip(0, 255).astype("uint8").tobytes() for v in (o[:, 2], o[:, 3], o[:, 4] / np.pi * 255, o[:, 5] * 4, o[:, 6]))
   + poly_bytes(roads) + poly_bytes(mways) + poly_bytes(rails) + poly_bytes(lines) + np.array([len(pw)], "<i4").tobytes() + pw.astype("<f4").T.tobytes())
print("roads", len(roads), "mway", len(mways), "rails", len(rails), "lines", len(lines), "pylons", len(pw))
lm = []
for lon, lat, kind, en, jp, note in LANDMARKS:
    x, y = fwd(lon, lat); d, i = tree.query((x, y)); lm.append(dict(kind=kind, en=en, jp=jp, note=note, lon=lon, lat=lat, x=round(x, 1), y=round(y, 1), s=round(float(S2[i])), d=round(float(d))))
lm.sort(key=lambda a: a["s"])
for l in lm: print(l["s"], l["d"], l["en"])
json.dump(dict(bounds=[W, S, E, N], length=round(float(S2[-1]), 1), crs=CRS,
  bridges=[{**{k: v for k, v in b.items()}, "s": [round(v) for v in bs[b["id"]]]} for b in BRIDGES], landmarks=lm), open(f"{OUT}/world.json", "w"), ensure_ascii=False, indent=1)
