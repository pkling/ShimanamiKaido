"""Shared projection: local transverse Mercator, metres. x = east, y = north (game z = -y)."""
import os
import numpy as np, pyarrow.parquet as pq, shapely
from pyproj import Transformer
RAW = os.environ.get("SHIMANAMI_RAW", os.path.join(os.path.dirname(__file__), "raw"))
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "public", "data")
CRS = "+proj=tmerc +lat_0=34.23 +lon_0=133.1 +k=1 +ellps=WGS84 +units=m"
fwd = Transformer.from_crs(4326, CRS, always_xy=True).transform
inv = Transformer.from_crs(CRS, 4326, always_xy=True).transform
# World rectangle in metres (west, south, east, north)
W, S, E, N = -15360.0, -24576.0, 19456.0, 24576.0
def load(name, cols=None): return pq.read_table(f"{RAW}/{name}.parquet", columns=cols).to_pylist()
def geom(r): return shapely.transform(shapely.from_wkb(r["geometry"]), lambda a: np.array(fwd(a[:, 0], a[:, 1])).T)
def pname(r): return ((r.get("names") or {}) or {}).get("primary") or ""
def poly_bytes(items):  # items: (class byte, coords Nx2 or Nx3) -> packed
    hdr = np.array([len(items)], "<i4").tobytes()
    cls = np.array([i[0] for i in items], "uint8").tobytes(); cnt = np.array([len(i[1]) for i in items], "<u2").tobytes()
    xyz = np.concatenate([np.c_[i[1], np.zeros(len(i[1]))] if i[1].shape[1] == 2 else i[1] for i in items]).astype("<f4")
    return hdr + cls + cnt + xyz.T.tobytes()
