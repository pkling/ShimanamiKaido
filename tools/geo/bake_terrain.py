"""Bake terrain.bin: int16 height (32 m grid), uint8 coast distance + uint8 land cover (16 m grid)."""
import gzip, json
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_origin
from rasterio.features import rasterize
from scipy import ndimage as nd
from common import *

GH, GC = 32, 16
nh = (int((N - S) / GH), int((E - W) / GH)); nc = (nh[0] * 2, nh[1] * 2)

def warp(files, res, shape, rs, dtype="float32"):
    out = np.zeros(shape, dtype)
    for f in files:
        with rasterio.open(f"{RAW}/{f}") as d:
            tmp = np.zeros(shape, dtype)
            reproject(rasterio.band(d, 1), tmp, dst_transform=from_origin(W, N, res, res), dst_crs=CRS, resampling=rs, dst_nodata=0)
            out = np.maximum(out, tmp)
    return out

dem = warp(["dem_n34.tif", "dem_n34w.tif", "dem_n33.tif", "dem_n33w.tif"], GC, nc, Resampling.cubic_spline)
wc = warp(["wc.tif"], GC, nc, Resampling.mode, "uint8")
R = json.load(open(f"{RAW}/route.json")); p = np.array(R["pts"]); br = np.array([t[0] for t in R["tags"]])

# --- land mask at 8 m from the OSM coastline (+ the road bed itself), then a signed distance field
T8 = from_origin(W, N, 8, 8); s8 = (nc[0] * 2, nc[1] * 2)
land = [geom(r) for r in load("land") if r["subtype"] == "land" and r["class"] in ("land", "island", "islet")]
land = [g for g in land if g.geom_type in ("Polygon", "MultiPolygon")]
runs, cur = [], []
for q, b in zip(p, br):
    if b:
        if len(cur) > 1: runs.append(shapely.LineString(cur).buffer(9))
        cur = []
    else: cur.append(q)
runs.append(shapely.LineString(cur).buffer(9))
piers = [geom(r).buffer(4) for r in load("infrastructure") if r["class"] in ("breakwater", "pier") and shapely.from_wkb(r["geometry"]).geom_type != "Point"]
m8 = rasterize([(g, 1) for g in land + runs], s8, transform=T8, fill=0, dtype="uint8")
sd = (nd.distance_transform_edt(m8) - nd.distance_transform_edt(1 - m8)) * 8 - np.where(m8, 4, -4)
sd = nd.zoom(nd.uniform_filter(sd, 2, origin=-1)[::2, ::2], 1, order=0).astype("float32")

# --- land cover classes
C = dict(water=0, forest=1, shrub=2, grass=3, crop=4, built=5, rock=6, sand=7, orchard=8, wetland=9)
lc = np.zeros(nc, "uint8")
for k, v in {10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 6, 80: 0, 90: 9, 95: 9, 100: 3}.items(): lc[wc == k] = v
TC = from_origin(W, N, GC, GC)
def burn(name, sel, cls):
    gs = [geom(r) for r in load(name) if sel(r)]; gs = [(g, 1) for g in gs if g.geom_type in ("Polygon", "MultiPolygon")]
    m = rasterize(gs, nc, transform=TC, fill=0, dtype="uint8"); lc[(m == 1)] = cls
lu = lambda *c: (lambda r: r["class"] in c)
burn("land_use", lu("orchard", "vineyard"), C["orchard"]); burn("land", lu("bare_rock", "cliff"), C["rock"]); burn("land", lu("beach", "sand"), C["sand"])
# Citrus terraces: OSM maps few of them, WorldCover calls them crop / grass / shrub. On the lower
# island slopes that signature is overwhelmingly mikan & lemon groves.
gy, gx = np.gradient(nd.gaussian_filter(dem, 2), GC); slope = np.hypot(gx, gy)
yy, xx = np.mgrid[0:nc[0], 0:nc[1]]; X = W + (xx + .5) * GC; Y = N - (yy + .5) * GC
isl = (Y < 15500) & (Y > -13500) & (X > -13000)
lc[isl & np.isin(lc, (2, 3, 4)) & (slope > .07) & (slope < .55) & (dem > 6) & (dem < 170)] = C["orchard"]
# ... and the lower wooded slopes around the villages, in terrace-sized patches.
rng = np.random.default_rng(7); patch = nd.gaussian_filter(rng.standard_normal(nc).astype("float32"), 5); patch /= patch.std()
near = nd.distance_transform_edt(lc != 5) * GC < 260
lc[isl & (lc == 1) & near & (slope > .06) & (slope < .42) & (dem > 14) & (dem < 120) & (patch > .25)] = C["orchard"]
lc[(sd > 6) & (lc == 0) & (dem < 6)] = C["built"]
lc[sd < -4] = 0

# --- DSM -> approximate ground: strip canopy & roofs
tree = nd.gaussian_filter((lc == 1).astype("float32"), 2.0); town = nd.gaussian_filter((lc == 5).astype("float32"), 2)
g = dem - 7.5 * tree
low = nd.gaussian_filter(nd.percentile_filter(g[::2, ::2], 25, size=5), 1.2); low = nd.zoom(low, 2, order=1)
g = g * (1 - town) + np.minimum(low, g) * town
shore = np.clip(sd / 30, 0, 1)
g = np.where(sd > 0, np.maximum(g, .6 + 1.7 * shore) * (.15 + .85 * shore), 0)
g = np.where(sd <= 0, -np.minimum(38, .35 + np.abs(sd) * .085), g)
h = nd.uniform_filter(g, 2, origin=-1)[::2, ::2]
h[h > 0] = np.maximum(h[h > 0], .5)

H = np.round(h * 10).astype("<i2"); D = np.clip(np.round(128 + 127 * sd / (np.abs(sd) + 100)), 1, 255).astype("uint8")
np.savez(f"{RAW}/terrain.npz", h=h, sd=sd, lc=lc, dem=dem)
delta = np.diff(H, axis=1, prepend=0).astype("<i2")
raw = np.array([nh[1], nh[0], nc[1], nc[0]], "<i4").tobytes() + delta.view("uint8").reshape(-1, 2).T.tobytes() + np.diff(D, axis=1, prepend=0).astype("uint8").tobytes() + lc.tobytes()
open(f"{OUT}/terrain.bin", "wb").write(gzip.compress(raw, 9, mtime=0))
import os; print(nh, nc, os.path.getsize(f"{OUT}/terrain.bin") / 1e6, "MB max", h.max(), {k: round(float((lc == v).mean()), 3) for k, v in C.items()})
from PIL import Image
pal = np.array([[70,110,150],[50,90,50],[110,130,70],[140,160,80],[190,180,100],[170,165,160],[120,115,110],[230,215,170],[225,150,40],[90,140,130]], "uint8")
hs = np.clip(.75 + (gx - gy) * -1.2, .4, 1.3)[..., None]
Image.fromarray(np.clip(pal[lc] * hs, 0, 255).astype("uint8")[::3, ::3]).save(f"{RAW}/lc.png")
