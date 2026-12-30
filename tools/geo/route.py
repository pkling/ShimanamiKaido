"""Trace the blue-line route over real road centrelines (Overture/OSM) with Dijkstra between
published waypoints, and write the raw plan-view route to raw/route.json."""
import json, re, math
import numpy as np, networkx as nx
from scipy.spatial import cKDTree
from common import *

WAY = [  # lon, lat - in Onomichi -> Imabari order
 ("Mukaishima pier",133.19734,34.39983),
 ("Mukaishima west coast",133.1745,34.3765),
 ("Innoshima Bridge ramp, Mukaishima",133.19293,34.36080),
 ("Shigei west coast",133.1405,34.3420),
 ("Setoda Kosanji front",133.0896,34.3057),
 ("Setoda Sunset Beach",133.0737,34.2807),
 ("Tatara Shimanami Park",133.0544,34.2551),
 ("Marine Oasis Hakata",133.0755,34.2030),
 ("Yoshiumi rose park",133.0420,34.1536),
 ("Yoshiumi Ikiiki-kan",133.0220,34.1274),
 ("Sunrise Itoyama",132.97755,34.1106),
 ("Imabari Station",132.9937,34.0664),
]
OK = {"cycleway":.55,"path":1.5,"footway":2.2,"track":3,"residential":1.35,"unclassified":1.05,"tertiary":1,"secondary":1,"primary":1.0,"trunk":1.15,"service":1.6,"pedestrian":1.6,"living_street":1.2}
G = nx.Graph(); geoms = {}
def flagged(r, v): return [f.get("between") or [0,1] for f in (r["road_flags"] or []) if v in f["values"]]
for i, r in enumerate(load("segment")):
    if r["subtype"] != "road" or r["class"] not in OK: continue
    g = geom(r); L = g.length; n = pname(r)
    c = OK[r["class"]]
    if re.search("自転車道|サイクリング", n): c = min(c, .55)
    if g.length < .01: continue
    a = sorted((x["at"], x["connector_id"]) for x in r["connectors"])
    br = flagged(r, "is_bridge"); tn = flagged(r, "is_tunnel")
    # a long bridge has no junctions mid-span: a shared node there is a road passing underneath
    long_ = [x for x in br if (x[1] - x[0]) * L > 250]
    a = [(t, c_ + "#" + str(i) if any(x[0] + 15 / L < t < x[1] - 15 / L for x in long_) else c_) for t, c_ in a]
    for (t0, c0), (t1, c1) in zip(a, a[1:]):
        if t1 - t0 < 1e-9: continue
        tm = (t0 + t1) / 2
        from shapely.ops import substring
        p = substring(g, t0 * L, t1 * L)
        w = p.length * c
        d = dict(w=w, xy=list(p.coords), a=c0, br=any(x[0] <= tm <= x[1] for x in br), tn=any(x[0] <= tm <= x[1] for x in tn), n=n, cls=r["class"])
        if not G.has_edge(c0, c1) or G[c0][c1]["w"] > w: G.add_edge(c0, c1, **d)
big = max(nx.connected_components(G), key=len)
ids = list(big); pos = {}
for u, v, d in G.edges(big, data=True):
    A, B = d["xy"][0], d["xy"][-1]
    if d["a"] == u: pos[u], pos[v] = A, B
    else: pos[v], pos[u] = A, B
P = np.array([pos[k][:2] for k in ids]); T = cKDTree(P)
stops = []
for n, lon, lat in WAY:
    d, i = T.query(fwd(lon, lat)); stops.append(ids[i]); print(f"{n:32s} snap {d:6.1f} m")
# One node chain through every waypoint, then fold away out-and-back spurs (a waypoint that sits just off the
# through road would otherwise make the rider turn round on the spot).
chain = [stops[0]]
for k in range(len(stops) - 1):
    for v in nx.dijkstra_path(G, stops[k], stops[k+1], weight="w")[1:]:
        if len(chain) > 1 and chain[-2] == v: chain.pop()
        else: chain.append(v)
pts, tags, dist, nm = [], [], 0, {}
for u, v in zip(chain, chain[1:]):
    d = G[u][v]; xy = d["xy"] if d["a"] == u else d["xy"][::-1]
    l = sum(math.dist(a, b) for a, b in zip(xy, xy[1:])); dist += l; nm[(d["n"] or d["cls"])[:18]] = nm.get((d["n"] or d["cls"])[:18], 0) + l
    s = 0 if not pts else 1
    pts += [tuple(p[:2]) for p in xy[s:]]; tags += [(int(d["br"]), int(d["tn"]), d["n"], d["cls"])] * len(xy[s:])
print("total", round(dist), sorted(((round(v), k) for k, v in nm.items()), reverse=True)[:8])
json.dump(dict(pts=pts, tags=tags), open(f"{RAW}/route.json", "w"), ensure_ascii=False)
