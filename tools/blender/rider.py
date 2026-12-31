"""A rider for each bicycle, and a child who rides along on two of them: CC0 MakeHuman bodies in clothes draped by Blender's cloth solver.
Exported as skinned meshes 'head' and 'body' whose rest pose is the riding pose; joint positions go in the 'dims' extras.
  python tools/blender/rider.py cross ebike mamachari kids cargo +mamachari +cargo      (+: the child who rides along; needs MAKEHUMAN, see human.py, and the baked bikes)"""
import random
from lib import *
from bikes import curve, seat_path, SIT, WIDER
from cargo import BENCH
from mathutils.bvhtree import BVHTree
import human as H, pose, face
from human import rot
OUTBONES = ["hips", "waist", "chest", "neck", "head", "tail"] + [n + s for s in "LR" for n in ("clav", "uarm", "farm", "hand", "thigh", "shin", "foot")]
FAST = bool(os.environ.get("FAST"))
smile = lambda race, w: {f"expression/units/{race}/mouth-corner-puller": w}
# Three people share the bicycles. Their faces are painted once each, as face_<face>.webp.
BLOND = dict(face="blond", body=dict(sex=1, height=.565, muscle=.80, weight=.44, race={"caucasian": 1.}, extra=smile("caucasian", .3)), k=1.0, tone="#e2b397", lips="#b8756a", hair="#7d6239", iris="#5a89b0")
DARK = dict(face="dark", body=dict(sex=1, height=.55, muscle=.52, weight=.48, race={"asian": 1.}, extra=smile("asian", .35)), k=1.0, tone="#d5a27c", lips="#ad7060", hair="#0d0b0b", iris="#2b1710")
GIRL = dict(face="girl", body=dict(sex=.1, height=.68, ages={"baby": .36, "child": .64}, race={"caucasian": 1.}, extra={**smile("caucasian", .45), "eyes/*eye-scale-incr": .35, "cheek/*cheek-volume-incr": .3}), k=.68, tone="#f0c9b0", lips="#d08475", hair="#cfae7c", iris="#5c93bf", child=True)
WHO = dict(cross=BLOND, ebike=DARK, mamachari=DARK, kids=GIRL, cargo=BLOND)
# The child who rides along, by bicycle: how they sit, and how far their fingers close (round a bar, or flat on the knees).
ALONG = dict(mamachari=dict(lean=-.15, splay=.38), cargo=dict(lean=-.10, splay=.30, curl=(.30, .35, .25), look=.02))
class Part:
    """A mesh in the standing pose with skin weights, on its way to the riding pose."""
def groups(o, W):
    for i, n in enumerate(H.NAMES):
        g = o.vertex_groups.new(name=n); idx = np.nonzero(W[:, i] > .003)[0]
        for a in idx: g.add([int(a)], float(W[a, i]), "REPLACE")
def weights(o, names=None):
    names = names or [g.name for g in o.vertex_groups]; ix = {g.index: names.index(g.name) for g in o.vertex_groups if g.name in names}; W = np.zeros((len(o.data.vertices), len(names)))
    for v in o.data.vertices:
        for g in v.groups:
            if g.group in ix: W[v.index, ix[g.group]] = g.weight
    s = W.sum(1, keepdims=True); s[s == 0] = 1; return W / s
def co(o): a = np.zeros(len(o.data.vertices) * 3); o.data.vertices.foreach_get("co", a); return a.reshape(-1, 3)
def setco(o, a): o.data.vertices.foreach_set("co", np.asarray(a, float).ravel()); o.data.update()
def normals(o): a = np.zeros(len(o.data.vertices) * 3); o.data.vertices.foreach_get("normal", a); return a.reshape(-1, 3)
class Person:
    def __init__(s, name, along=False):
        s.w = GIRL if along else WHO[name]; s.k = s.w["k"]; s.v = H.body(**s.w["body"]); s.bike = pose.bench(name) if along else pose.bike(name); s.M, s.J, s.pole, s.info = pose.seat(s.v, s.bike, k=s.k, **(ALONG[name] if along else {})); s.j = {n: H.joint(s.v, H.RIG[n][0]) for n in H.NAMES}; s.j["uarmL"], s.j["uarmR"] = H.joint(s.v, "upperarm01.L"), H.joint(s.v, "upperarm01.R"); s.j["head"] = H.joint(s.v, "head")
        hands = [i for i, q in enumerate(H.NAMES) if q[:4] == "hand" or q[0] == "f" and q[1].isdigit()]; arms = hands + [H.NAMES.index(q) for q in ("uarmL", "uarmR", "farmL", "farmR")]; part = lambda ix: [[a for a, _ in f] for f in H.FACES["body"] if H.W[[a for a, _ in f]][:, ix].sum(1).mean() < .5]; s.nohands, s.noarms = part(hands), part(arms); s.lap = False
        s.posed = H.skin(s.v, H.W, s.M); s.faces = [[a for a, _ in f] for f in H.FACES["body"]]; s.objs = []; s.plain = {}
        s.wall = None if not along else BENCH if name == "cargo" else [(y + C_(math.radians(a)) * .026, z + S_(math.radians(a)) * .026, w * WIDER - .026, a, h) for y, z, w, h, a in seat_path(s.bike["hip"][1] - SIT[0], s.bike["hip"][2] - SIT[1])]
    def seated(s, c, gap, rounds=3):
        """Points pushed out of the seat, and in from its sides: cloth, hair and straps give way where the child leans on it."""
        if s.wall is None: return c
        c = np.array(c, float); P = np.array([q[:2] for q in s.wall]); A = np.radians([q[-2] if len(q) > 4 else q[3] for q in s.wall]); N = np.stack([np.cos(A), np.sin(A)], 1); hw = np.array([q[2] for q in s.wall]); hi = np.array([q[4] if len(q) > 4 else 0. for q in s.wall])
        for _ in range(rounds):
            best = np.full(len(c), 9.); D = np.zeros(len(c)); NN = np.zeros((len(c), 2)); W_ = np.zeros(len(c)); H_ = np.zeros(len(c))
            for i in range(len(P) - 1):
                d = P[i + 1] - P[i]; t = (c[:, 1:] - P[i]) @ d / (d @ d); ok = (t > (-.3 if i else 0.)) & (t < 1.3); t = np.clip(t, 0, 1); q = P[i] + t[:, None] * d; n = N[i] * (1 - t[:, None]) + N[i + 1] * t[:, None]; n /= np.linalg.norm(n, axis=1, keepdims=True); m = c[:, 1:] - q; dist = np.where(ok, np.linalg.norm(m, axis=1), 9.); near = dist < best
                best[near] = dist[near]; D[near] = (m * n).sum(1)[near]; NN[near] = n[near]; W_[near] = (hw[i] * (1 - t) + hw[i + 1] * t)[near]; H_[near] = (hi[i] * (1 - t) + hi[i + 1] * t)[near]
            on = (best < .12) & (np.abs(c[:, 0]) < W_ + .05) & (D < gap); c[on, 1:] += NN[on] * (gap - D[on])[:, None]
            side = (best < 1) & (D < H_) & (np.abs(c[:, 0]) > W_ - gap) & (H_ > 0); c[side, 0] = np.sign(c[side, 0]) * (W_ - gap)[side]
        return c
    def at(s, b, p): return s.M[b][0] @ np.asarray(p, float) + s.M[b][1]
    # ---- skin and tight clothing
    def base(s, name, keep, smooth_=0, off=0.0, faces=None):
        """Copy of part of the body (keep: bool per vertex), optionally relaxed and pushed outward."""
        F = [f for f in (faces or H.FACES["body"]) if all(keep[a] for a, _ in f)]; ids = np.unique([a for f in F for a, _ in f]); re = -np.ones(len(s.v), int); re[ids] = np.arange(len(ids))
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in s.v[ids]], [], [[int(re[a]) for a, _ in f] for f in F]); uv = me.uv_layers.new(name="UVMap"); uv.data.foreach_set("uv", [c for f in F for _, t in f for c in H.UV[t]])
        o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); groups(o, H.W[ids]); me.polygons.foreach_set("use_smooth", [True] * len(F)); me.update()
        if smooth_: modify(o, "SMOOTH", factor=.5, iterations=smooth_)
        if callable(off) or off: o.data.update(); setco(o, co(o) + normals(o) * (off(co(o))[:, None] if callable(off) else off))
        return o
    def cut(s, o, p, n, where=None, clear=True, m=None):
        """Trim along a plane (keeps the side n points away from), only for faces near `where` (a bone set)."""
        bm = bmesh.new(); bm.from_mesh(o.data)
        if where:
            W = weights(o); ns = [g.name for g in o.vertex_groups]; sel = W[:, [i for i, q in enumerate(ns) if q in where]].sum(1) > .5; bm.verts.ensure_lookup_table(); geom = [f for f in bm.faces if all(sel[v.index] for v in f.verts)]
        else: geom = list(bm.faces)
        g = set(geom); es = {e for f in g for e in f.edges}; vs = {v for f in g for v in f.verts}; r = bmesh.ops.bisect_plane(bm, geom=list(vs) + list(es) + list(g), plane_co=p, plane_no=n, clear_outer=clear); bm.to_mesh(o.data); bm.free(); o.data.update(); return o
    def fit(s, o): setco(o, H.skin(co(o), weights(o, H.NAMES), s.M)); return o
    def drape(s, o, pin, soft=.4, stiff=12., gap=.006, settle=26, slack=.05, ease=.010):
        """Let the garment settle on the rider. Its natural shape is the one cut for the standing body, so cloth gathers wherever a joint is bent.
        pin: per vertex, how firmly it keeps to the place skinning gives it."""
        sc = bpy.context.scene; me = bpy.data.meshes.new("dummy"); me.from_pydata([tuple(p) for p in s.posed[:13380]], [], s.noarms if s.lap else s.nohands); d = bpy.data.objects.new("dummy", me); sc.collection.objects.link(d)
        c0 = co(o); hp = weights(o, H.NAMES); s.fit(o); g = o.vertex_groups.new(name="bridge"); [g.add([i], float(x), "REPLACE") for i, x in enumerate(np.clip(hp[:, 0] * 1.6 * (co(o)[:, 1] < s.J["hips"][1]), 0, 1)) if x > .05]; modify(o, "SMOOTH", factor=.6, iterations=16, vertex_group="bridge"); o.vertex_groups.remove(o.vertex_groups["bridge"]); s.outside(o, gap); o.shape_key_add(name="worn"); k = o.shape_key_add(name="cut"); k.data.foreach_set("co", c0.ravel()); k.value = 0
        g = o.vertex_groups.new(name="pin"); [g.add([i], float(x), "REPLACE") for i, x in enumerate(pin) if x > 0]
        d.modifiers.new("c", "COLLISION"); d.collision.thickness_outer = gap; d.collision.thickness_inner = .02; d.collision.cloth_friction = 12
        m = o.modifiers.new("cloth", "CLOTH"); q = m.settings; q.quality = 7; q.mass = .18; q.tension_stiffness = q.compression_stiffness = stiff; q.shear_stiffness = stiff * .4; q.bending_stiffness = soft; q.tension_damping = q.compression_damping = 8; q.air_damping = 2; q.vertex_group_mass = "pin"; q.pin_stiffness = 1; q.shrink_min = -slack; q.rest_shape_key = k; m.collision_settings.collision_quality = 3; m.collision_settings.distance_min = gap; m.point_cache.frame_start = 1; m.point_cache.frame_end = settle; sc.frame_end = settle; sc.gravity = (0, 0, -9.8)
        for f in range(1, settle + 1): sc.frame_set(f)
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = np.zeros(len(o.data.vertices) * 3); e.data.vertices.foreach_get("co", r); r = r.reshape(-1, 3).copy(); o.modifiers.remove(m); o.shape_key_clear(); o.vertex_groups.remove(o.vertex_groups["pin"]); bpy.data.objects.remove(d); sc.frame_set(1); setco(o, r); s.press(o, ease); return o
    def press(s, o, gap, over=None, rounds=2):
        """Iron out the small creases: only the broad hang of the cloth is left, and it stays clear of what is beneath."""
        for i in range(rounds): modify(o, "SMOOTH", factor=.5, iterations=8); s.outside(o, gap, over)
        modify(o, "SMOOTH", factor=.5, iterations=5); s.outside(o, gap * .6, over)
    def bridge(s, o):
        """Trousers span the seat instead of following it: hollows behind are filled, nothing is drawn in."""
        a = co(o); N = normals(o); w = np.clip(weights(o, H.NAMES)[:, [H.NAMES.index(q) for q in ("hips", "thighL", "thighR")]].sum(1) * 1.4 - .4, 0, 1) * np.clip((s.J["hips"][1] - a[:, 1]) / (.05 * s.k) + .5, 0, 1); modify(o, "SMOOTH", factor=.5, iterations=60); d = np.maximum(((co(o) - a) * N).sum(1), 0) * w; setco(o, a + N * d[:, None]); modify(o, "SMOOTH", factor=.5, iterations=3)
    def hang(s, o):
        """An easy shirt falls straight from the chest: hollows in front are filled, nothing is drawn in."""
        a = co(o); N = normals(o); w = np.clip(weights(o, H.NAMES)[:, [H.NAMES.index(q) for q in ("chest", "waist")]].sum(1) * 1.6 - .5, 0, 1) * np.clip(N[:, 1] * 2, 0, 1); modify(o, "SMOOTH", factor=.5, iterations=70); d = np.maximum(((co(o) - a) * N).sum(1), 0) * w; setco(o, a + N * d[:, None]); modify(o, "SMOOTH", factor=.5, iterations=6)
    def tuck(s, o, over, gap=.007, again=3, bones=("hips", "waist", "chest", "neck", "clavL", "clavR", "thighL", "thighR")):
        """What is worn underneath (the part that follows these bones) stays underneath. An arm beside the cloth is none of its business."""
        b = s.plain.get(over.name) or BVHTree.FromPolygons([tuple(p) for p in co(over)], [list(f.vertices) for f in over.data.polygons]); c = co(o); mine = weights(o, H.NAMES)[:, [H.NAMES.index(q) for q in bones]].sum(1) > .5
        for i, p in enumerate(c):
            if not mine[i]: continue
            q, n, _, dist = b.find_nearest(Vector(p))
            if q is None or dist > .035: continue
            d = Vector(p) - q
            if dist > .002 and abs(d.dot(n)) < .8 * dist: continue                                  # beyond the hem
            if d.dot(n) > -gap: c[i] = np.array(q - n * gap)
        setco(o, c)
        if again: modify(o, "SMOOTH", factor=.5, iterations=5); s.tuck(o, over, gap, again - 1, bones)
    def bvh(s):
        """The body for clothes to lie on. Without the hands, and for trousers without the arms: resting on a thigh, they would lift the cloth over themselves."""
        if s.lap:
            if not hasattr(s, "_l"): s._l = BVHTree.FromPolygons([tuple(p) for p in s.posed[:13380]], s.noarms)
            return s._l
        if not hasattr(s, "_b"): s._b = BVHTree.FromPolygons([tuple(p) for p in s.posed[:13380]], s.nohands)
        return s._b
    def outside(s, o, gap, over=None):
        c = co(o); b = BVHTree.FromPolygons([tuple(p) for p in co(over)], [list(f.vertices) for f in over.data.polygons]) if over else s.bvh()
        for i, p in enumerate(c):
            q, n, _, dist = b.find_nearest(Vector(p))
            if q is not None and dist < (.06 if not over else .03):
                e = (Vector(p) - q).dot(n)
                if e < gap: c[i] = np.array(Vector(p) + n * (gap - e))
        setco(o, c)
    def under(s, o, *over):
        """Skin draws back a little wherever cloth lies over it, so that bending a joint does not bring it through."""
        for q in over: s.tuck(o, q, .0045, 0, ("uarmL", "uarmR", "clavL", "clavR", "chest") if q.name.split(".")[0] in TOPS else ("thighL", "thighR", "shinL", "shinR", "hips"))
        legs = weights(o, H.NAMES)[:, [H.NAMES.index(q) for q in ("thighL", "thighR", "hips")]].sum(1) > .5; c = co(o); setco(o, np.where(legs[:, None], s.seated(c, .009), c)); return o
    def hem(s, o, depth=.007, collar=None):
        """Turn the open edges in, so cloth has a thickness where it ends. A collar (above this height) turns in as far as the neck, or one could look past it into the shirt."""
        s.plain[o.name] = BVHTree.FromPolygons([tuple(p) for p in co(o)], [list(f.vertices) for f in o.data.polygons]); bm = bmesh.new(); bm.from_mesh(o.data); be = [e for e in bm.edges if e.is_boundary]; bm.normal_update(); r = bmesh.ops.extrude_edge_only(bm, edges=be); vs = [v for v in r["geom"] if isinstance(v, bmesh.types.BMVert)]; N = {v: v.normal.copy() for v in vs}
        for v in vs:
            src = [e.other_vert(v) for e in v.link_edges if e.other_vert(v) not in N]; n = src[0].normal if src else v.normal; v.co -= n * (depth if collar is None or v.co.z < collar or abs(v.co.x) > .11 * s.k else max(depth, .018 * s.k))
        bm.to_mesh(o.data); bm.free(); o.data.update(); return o
    def paintfaces(s, o, m, fn):
        """Second material on the faces (centre in the standing pose, before draping) where fn is true."""
        o.data.materials.append(m); i = len(o.data.materials) - 1; c = np.zeros(len(o.data.polygons) * 3); o.data.polygons.foreach_get("center", c)
        for f, k in zip(o.data.polygons, fn(c.reshape(-1, 3))):
            if k: f.material_index = i
    def rigid(s, o, bone, inv=False):
        """Hard kit modelled in the riding pose (or, inv, in the standing one) that follows a single bone."""
        if inv: R, t = s.M[bone]; setco(o, co(o) @ R.T + t)
        g = o.vertex_groups.new(name=bone); g.add(list(range(len(o.data.vertices))), 1.0, "REPLACE"); s.objs.append(o); return o
    def cling(s, o, n=1):
        """Kit lying on the body takes the weights of the skin beneath it."""
        W = np.zeros((len(o.data.vertices), len(H.NAMES))); b = s.bvh()
        for i, p in enumerate(co(o)): q, _, f, _ = b.find_nearest(Vector(p)); W[i] = H.W[s.nohands[f]].mean(0)
        groups(o, W); s.objs.append(o); return o
    def on(s, p, off=.002): q, n, _, _ = s.bvh().find_nearest(Vector(p)); return q + n * off
# ---- clothes
def torso_mask(s, sleeves, legs=False, up=.02):
    W = H.W; n = H.NAMES; g = lambda *b: W[:, [n.index(x) for x in b]].sum(1); arms = g("uarmL", "uarmR"); fore = g("farmL", "farmR", "handL", "handR") + W[:, [i for i, q in enumerate(n) if q[0] == "f" and q[1].isdigit()]].sum(1); leg = g("thighL", "thighR"); low = g("shinL", "shinR", "footL", "footR")
    return dict(arms=arms, fore=fore, leg=leg, low=low, head=g("head"), neck=g("neck"))
def top(s, name, m, sleeve, hem, off=.006, loose=.0, relax=8, sub=1, trim=None, cloth=True, soft=.4, neckz=.0, flare=0., decorate=None, stiff=12., hold=.05, over=None, slack=.06, ease=.010):
    """Shirt: sleeve = how far down the arm (1 elbow, 2 wrist), hem = below the hip joint (m)."""
    k = s.k; t = torso_mask(s, sleeve); keep = (s.v[:, 2] > s.j["thighL"][2] - hem - .06) & (t["head"] < .35) & (t["low"] < .1)
    if sleeve < .95: keep &= t["fore"] < .5
    keep &= ~((H.W[:, [i for i, q in enumerate(H.NAMES) if q[0] == "f" and q[1].isdigit() or q.startswith("hand")]].sum(1)) > .5)
    zw = s.j["waist"][2]
    def push(c): b = np.clip((zw + .10 * k - c[:, 2]) / (.22 * k), 0, 1); a = np.clip((np.abs(c[:, 0]) - abs(s.j["uarmL"][0])) / (.12 * k), 0, 1); return off + loose * (.35 + .65 * b) * (1 - a) + flare * a
    o = s.base(name, keep, relax, push); o.data.materials.append(m)
    for S in "LR":                                               # sleeve end
        a, b, c = s.j["uarm" + S], s.j["farm" + S], s.j["hand" + S]; p = a + (b - a) * sleeve if sleeve <= 1 else b + (c - b) * (sleeve - 1); n = (b - a) if sleeve <= 1 else (c - b); s.cut(o, p, n, {"uarm" + S, "farm" + S, "hand" + S, "clav" + S})
    s.cut(o, (0, 0, s.j["thighL"][2] - hem), (0, 0, -1)); nk = s.j["neck"]; s.cut(o, nk + np.array([0, .02 * k, (.012 + neckz) * k]), (0, -.42, 1), {"neck", "chest", "clavL", "clavR", "head"})
    if sub: modify(o, "SUBSURF", levels=sub, render_levels=sub)
    if decorate: decorate(s, o)
    c = co(o); pin = np.maximum(np.clip((c[:, 2] - (nk[2] - .055 * k)) / (.03 * k), 0, 1) * (np.abs(c[:, 0]) < .13 * k), hold)
    if cloth and not FAST: s.drape(o, pin, soft, stiff, slack=slack, ease=ease)
    else: s.fit(o); s.outside(o, .002)
    if over: s.outside(o, .006, over); s.press(o, .006, over, 1)
    if name in ("blouse", "tee"): s.hang(o)
    setco(o, s.seated(co(o), .003)); s.hem(o, .016 if name == "tee" else .007, collar=s.J["neck"][2] - .08 * k)
    if over: s.tuck(over, o)
    setco(o, s.seated(co(o), .002)); s.objs.append(o); return o
def bottoms(s, name, m, length, off=.005, loose=.0, relax=6, sub=1, cloth=True, taper=1., soft=.5, decorate=None, stiff=14., hold=.05, slack=.06, ease=.012):
    """Shorts or trousers: length down the leg (1 knee, 2 ankle)."""
    k = s.k; t = torso_mask(s, 0); keep = (s.v[:, 2] < s.j["waist"][2] + .10 * k) & (t["arms"] + t["fore"] < .2) & (H.W[:, [H.NAMES.index("footL"), H.NAMES.index("footR")]].sum(1) < .6)
    zc = s.j["thighL"][2]
    def push(c): d = np.clip((zc - c[:, 2]) / (.30 * k), 0, 1); e = np.clip((s.j["shinL"][2] - c[:, 2]) / (.36 * k), 0, 1); return off + loose * d * (1 - e * (1 - taper))
    o = s.base(name, keep, relax, push); o.data.materials.append(m)
    for S in "LR": a, b, c = s.j["thigh" + S], s.j["shin" + S], s.j["foot" + S]; p = a + (b - a) * length if length <= 1 else b + (c - b) * (length - 1); s.cut(o, p, (b - a) if length <= 1 else (c - b), {"thigh" + S, "shin" + S, "foot" + S})
    s.cut(o, (0, 0, s.j["waist"][2] + .035 * k), (0, 0, 1))
    if sub: modify(o, "SUBSURF", levels=sub, render_levels=sub)
    if decorate: decorate(s, o)
    c = co(o); pin = np.maximum(np.clip((c[:, 2] - (s.j["waist"][2] - .03 * k)) / (.03 * k), 0, 1), hold)
    s.lap = True
    if cloth and not FAST: s.drape(o, pin, soft, stiff, slack=slack, ease=ease)
    else: s.fit(o); s.outside(o, .0015)
    s.lap = False; s.bridge(o); setco(o, s.seated(co(o), .006)); s.hem(o); setco(o, s.seated(co(o), .005)); s.objs.append(o); return o
def tight(s, name, m, keepfn, off, cuts, hem=.003, sub=0):
    o = s.base(name, keepfn, 0, off); o.data.materials.append(m)
    for c in cuts: s.cut(o, *c)
    if sub: modify(o, "SUBSURF", levels=sub, render_levels=sub)
    s.fit(o); s.hem(o, hem); s.objs.append(o); return o
def shoes(s, up, sole, accent, lace, high=0.):
    """Trainers built round this person's own feet."""
    for S, sg in (("L", -1), ("R", 1)):
        ft = H.W[:, H.NAMES.index("foot" + S)] > .5; p = s.v[ft & (np.arange(len(s.v)) < 13380)]; an = s.j["foot" + S]; toe = H.joint(s.v, f"toe2-1.{S}"); y = (toe - an) * [1, 1, 0]; y /= np.linalg.norm(y); x = np.array([y[1], -y[0], 0]); q = B(); L0, L1 = ((p - an) @ y).min() - .007 * s.k, ((p - an) @ y).max() + .010 * s.k; L = L1 - L0; k = s.k; zt = -an[2]
        P = lambda a, b, c: an + x * a + y * b + np.array([0, 0, c + zt]); sec = []
        for t, w, h, cx, z0 in ((0, .020, .060, 0, .016), (.03, .031, .086, 0, .013), (.10, .0375, .094, 0, .012), (.20, .038, .094, 0, .012), (.30, .0375, .096, 0, .012), (.40, .0385, .080, .001, .012), (.50, .0425, .064, .002, .012), (.62, .0475, .053, .003, .012), (.74, .0485, .046, .002, .013), (.85, .044, .040, -.001, .015), (.93, .034, .033, -.004, .018), (.98, .020, .024, -.006, .021), (1.0, .009, .012, -.007, .024)):
            yy = L0 + t * L; h = (h + (high if t < .33 else 0)); r = []
            for i in range(18): a = i / 18 * math.tau; ca, sa = C_(a), S_(a); e = .78 if sa > 0 else .45; r.append(P((-sg * cx + math.copysign(abs(ca) ** .82, ca) * w * (1 - .34 * max(0, sa) ** 1.5 * (t < .5))) * k, yy, (z0 + (h - z0) * (max(0, sa) ** e)) * k if sa > 0 else (z0 - .004 * abs(sa)) * k))
            sec.append(r)
        q.loft(sec, up, smooth=True); o = []
        for t, w, cx, z1 in ((-.012, .021, 0, .010), (.03, .036, 0, .003), (.14, .0425, 0, 0), (.38, .042, .001, .002), (.55, .0475, .002, 0), (.72, .053, .002, .002), (.86, .048, -.001, .007), (.95, .034, -.004, .012), (1.012, .012, -.007, .019)): yy = L0 + t * L; o.append([P((-sg * cx + a * w) * k, yy, z * k) for a, z in ((-1, z1), (-.7, z1 - .001), (.7, z1 - .001), (1, z1), (1.03, z1 + .012), (.98, z1 + .021), (-.98, z1 + .021), (-1.03, z1 + .012))])
        q.loft(o, sole, smooth=True)
        for i in range(5): t = .40 + i * .055; yy = L0 + t * L; zz = [.083, .073, .064, .058, .0545][i]; q.tube([P(a * .021 * k, yy - abs(a) * .006 * k, (zz - abs(a) ** 2 * .012) * k) for a in (-1, -.5, 0, .5, 1)], .0026 * k, lace, n=5)
        for w_ in (-1, 1):                                       # side flash
            q.loft([[P((w_ * ww - sg * .001) * k, L0 + t * L, z * k) for z in (za, zb)] for t, ww, za, zb in ((.26, .0385, .030, .052), (.40, .0405, .028, .044), (.55, .0462, .026, .036), (.66, .0490, .025, .029))], accent, smooth=True, closed=False, caps=False)
        q.tube([P(math.cos(a) * .030 * k, L0 + (.170 + .115 * math.sin(a)) * L, (.079 + high - .003 * math.sin(a)) * k) for a in np.linspace(0, math.tau, 15)[:-1]], .0065 * k, up, n=6, closed=True)    # padded collar
        s.rigid(smooth(q.obj("shoe" + S), 45), "foot" + S, inv=True)
C_, S_ = math.cos, math.sin
# ---- heads
def head_fit(s):
    """Ellipsoid of the skull (standing pose) for helmets and hair."""
    e = (H.joint(s.v, "eye.L") + H.joint(s.v, "eye.R")) / 2; hd = H.W[:, H.NAMES.index("head")] > .6; p = s.v[:13380][hd[:13380]]; up = p[p[:, 2] > e[2] + .02 * s.k]; top_ = p[:, 2].max(); y0, y1 = up[:, 1].min(), up[:, 1].max(); x1 = np.abs(up[np.abs(up[:, 2] - e[2] - .05 * s.k) < .03 * s.k][:, 0]).max(); c = np.array([0, (y0 + y1) / 2, e[2] + .022 * s.k]); return e, c, np.array([x1, (y1 - y0) / 2, top_ - c[2]])
def helmet(s, shell, dark, style, pad=.020, trim=None):
    e, c, r = head_fit(s); k = s.k ** .5; q = B(); NS, NT = (33, 41) if style == "road" else (25, 27); G = {}; M_ = {}
    ell = lambda x, y, ex: None
    def rim(a):                                                  # angle from the crown to the lower edge, by heading (0 = right, pi/2 = front)
        f = S_(a); return math.radians(99 + 5 * max(0, -f) ** 2 * 3.0 - 13 * max(0, f) ** 1.5) if style == "road" else math.radians(104 + 14 * max(0, -f) ** 1.5 - 15 * max(0, f) ** 1.5)
    def vent(u, v):
        if style == "road":
            d = 0
            for x0, w, a, b in ((0, .075, -.72, .80), (.27, .070, -.80, .74), (.53, .065, -.72, .62), (.77, .055, -.45, .40)):
                m = max(0, 1 - (abs(abs(u) - x0) / w) ** 4) * max(0, 1 - max(0, abs(v - (a + b) / 2) / ((b - a) / 2)) ** 10); bridge = min(1, abs((v * 1.0 + x0 * .3 + .10) % .62 - .31) / .055 if True else 1); m *= max(0, min(1, bridge * 1.0 - .25)); d = max(d, m)
            return d
        return 0
    def surf(u, v, out=0.):
        x, y = u * math.sqrt(1 - v * v / 2), v * math.sqrt(1 - u * u / 2); rh = min(1, math.hypot(x, y)); a = math.atan2(y, x); th = rh * rim(a); t = (pad + .004) * k * (1 - .35 * rh ** 5) + out; return (c[0] + C_(a) * S_(th) * (r[0] + t), c[1] + S_(a) * S_(th) * (r[1] + t), c[2] + C_(th) * (r[2] + t))
    vs = []; dp = []
    if style != "road":
        for x0, a, b in ((.15, -.62, -.16), (.15, .10, .58), (.42, -.52, .00), (.42, .18, .55)):
            for sg in (-1, 1): q.tube([surf(sg * (x0 + .05 * abs(v)), v, -.0012) for v in np.linspace(a, b, 9)], [.0015, .0055, .007, .0075, .0075, .0075, .007, .0055, .0015], dark, n=6, sq=.45)
    for i in range(NT):
        for j in range(NS):
            u, v = j / (NS - 1) * 2 - 1, i / (NT - 1) * 2 - 1; x, y = u * math.sqrt(1 - v * v / 2), v * math.sqrt(1 - u * u / 2); rh = min(1, math.hypot(x, y)); a = math.atan2(y, x); th = rh * rim(a); d = vent(u, v); dp.append(d)
            ridge = (.0055 * math.cos(u * 3.85 * math.pi) if style == "road" else 0) * (1 - rh ** 6); t = (pad + (.010 if style == "road" else .004)) * k * (1 - .35 * rh ** 5) + ridge * k - d * .016 * k; tail = (.022 if style == "road" else .004) * max(0, -S_(a)) ** 3 * S_(th) ** 2
            vs.append((c[0] + C_(a) * S_(th) * (r[0] + t), c[1] + S_(a) * S_(th) * (r[1] + t + tail), c[2] + C_(th) * (r[2] + t)))
    fs = [(i * NS + j, i * NS + j + 1, (i + 1) * NS + j + 1, (i + 1) * NS + j) for i in range(NT - 1) for j in range(NS - 1)]; dk = [np.mean([dp[a] for a in f]) > .45 for f in fs]
    q.add(vs, [f for f, d in zip(fs, dk) if not d], shell, True); q.add(vs, [f for f, d in zip(fs, dk) if d], dark, True)
    edge = [j for j in range(NS)] + [i * NS + NS - 1 for i in range(1, NT)] + [(NT - 1) * NS + j for j in range(NS - 2, -1, -1)] + [i * NS for i in range(NT - 2, 0, -1)]; R0 = [np.array(vs[i]) for i in edge]
    cx = lambda p, f, z: np.array([c[0] + (p[0] - c[0]) * f, c[1] + (p[1] - c[1]) * f, p[2] + z]); q.loft([[tuple(p) for p in R0], [tuple(cx(p, .985, -.007 * k)) for p in R0], [tuple(cx(p, .94, -.008 * k)) for p in R0], [tuple(cx(p, .87, .012 * k)) for p in R0]], dark, smooth=True, caps=False)
    if style == "peak": 
        pk = [[(c[0] + S_(a) * (r[0] + .022 * k + o_ * .25), c[1] + C_(a) * (r[1] + pad * k + o_) , c[2] + r[2] * .17 - o_ * .30 - .05 * (1 - C_(a)) * 1.0 + h) for a in np.linspace(-1.05, 1.05, 13)] for o_, h in ((-.012, .004), (.028, .004), (.05, .0), (.049, -.005), (.02, -.005), (-.012, -.005))]; q.loft(pk, trim or dark, smooth=True, closed=False, caps=False)
    o = q.obj("helmet"); smooth(o, 40); s.rigid(o, "head", inv=True)
    st = mat("strap", (.022, .022, .025), .8); q = B(); w = lambda p: s.at("head", p)        # chin strap
    for sg in (-1, 1):
        ear = np.array([sg * r[0] * 1.0, c[1] - .012 * s.k, c[2] - .055 * s.k]); chin = np.array([0, e[1] - .030 * s.k, e[2] - .128 * s.k])
        for pts in ([c + [sg * r[0] * .99, r[1] * .42, -.01 * s.k], c + [sg * r[0] * .98, r[1] * .24, -.055 * s.k], c + [sg * r[0] * .82, r[1] * .20, -.105 * s.k], chin + [sg * .024 * s.k, -.006, .004], chin], [c + [sg * r[0] * 1.0, -r[1] * .42, -.012 * s.k], c + [sg * r[0] * .99, -r[1] * .20, -.07 * s.k], c + [sg * r[0] * .82, r[1] * .16, -.102 * s.k]]):
            P = [Vector(w(p)) for p in pts]; Q = []
            for a, b in zip(P, P[1:]): Q += [s.on(a.lerp(b, t), .0028) for t in np.linspace(0, 1, 5, endpoint=False)]
            Q.append(s.on(P[-1], .0028)); q.tube(Q, .0052 * k, st, n=5, sq=.35)
        b = s.on(Vector(w(c + [sg * r[0] * .82, r[1] * .18, -.104 * s.k])), .005); q.box(b, (.007, .013, .013), st)
    s.rigid(smooth(q.obj("strap"), 50), "head"); return o
def eyes(s, iris):
    wht, irs, pup = mat("eye_white", srgb("#e9e3dc"), .22), mat("iris", srgb(iris), .12), mat("pupil", (.004, .004, .005), .06)
    for S, sg in (("L", -1), ("R", 1)):
        p = s.v[14598:14670] if S == "L" else s.v[14670:14742]; c = (p.min(0) + p.max(0)) / 2; r = (p.max(0) - p.min(0))[0] / 2; q = B(); cut = [0, .10, .19, .19, .30, .42, .46, .46, .60, .85, 1.15, 1.5]; bulge = lambda a: r * (1 + .045 * max(0, 1 - (a / .5) ** 2))
        for lo, hi, m in ((0, 3, pup), (3, 7, irs), (7, 12, wht)): q.lathe([(max(1e-5, S_(a)) * bulge(a), C_(a) * bulge(a)) for a in cut[lo:hi]], m, n=14, at=(0, 0, 0), axis="Y")
        o = q.obj("eye" + S, fix=False); yaw = rot((0, 0, 1), sg * -.03) @ rot((1, 0, 0), -.03); setco(o, co(o) @ yaw.T + c); me = o.data; bm = bmesh.new(); bm.from_mesh(me)
        for f in bm.faces:
            if f.normal.dot(f.calc_center_median() - Vector(c)) < 0: f.normal_flip()
        bm.to_mesh(me); bm.free(); smooth(o, 80); s.rigid(o, "head", inv=True)
def rim_z(c, r, k, a):
    """Height of a city helmet's lower edge by heading (0 = side, pi/2 = back), standing pose."""
    f = S_(a); return c[2] + C_(math.radians(104 + 14 * max(0, f) ** 1.5 - 15 * max(0, -f) ** 1.5)) * (r[2] + .016 * k)
def under_rim(p, c, r, k, gap=.0115):
    """A point of hair (standing pose) drawn in until it is inside a city helmet; below its lining it may come out again, nearly as fast as it falls."""
    d = np.array([p[0] - c[0], p[1] - c[1]]); l = np.linalg.norm(d); a = math.atan2(-d[1], d[0]); t = .0156 * k; z0 = rim_z(c, r, k, a); q = max(-1., min(1., (max(p[2], z0) - c[2]) / (r[2] + t))); si = math.sqrt(1 - q * q); u = d / l
    lim = np.linalg.norm([u[0] * (r[0] + t), u[1] * (r[1] + t)]) * si - gap * k + .8 * max(0, z0 - .010 * k - p[2]); return np.array([c[0] + u[0] * min(l, lim), c[1] + u[1] * min(l, lim), p[2]])
def hair(s, m, style, tie=None, seed=1, over=None, city=True):
    """Locks of hair hugging the skull below the helmet and ending above the collar of `over`, plus a ponytail or bunches (bone 'tail')."""
    rnd = random.Random(seed); e, c, r = head_fit(s); k = s.k ** .6; q = B(); R0 = BVHTree.FromPolygons([tuple(p) for p in s.v[:13380]], s.faces); neck = s.j["neck"]; collar = s.plain[over.name] if over else None
    def meets(p):                                                # the collar, with the head turned either way
        x = s.at("head", p) - s.J["neck"]; return any(h[0] is not None and h[3] < .03 and (q - h[0]).dot(h[1]) < .006 for q in (Vector(rot((0, 0, 1), a) @ x + s.J["neck"]) for a in (0, .35, -.35, .7, -.7)) for h in [collar.find_nearest(q)])
    def lay(p, off): a, n, _, _ = R0.find_nearest(Vector(p)); return a + n * off
    short = style == "short"; N = 74 if not short else 60
    for i in range(N):                                           # round the back and sides, from under the helmet to the nape
        a = math.radians(rnd.uniform(-14, 194)) if not short else math.radians(rnd.uniform(-8, 188)); d = np.array([C_(a), -S_(a) * 1.0, 0]); back = max(0, S_(a)); L = (.050 + .055 * back) * k if short else (.055 + .062 * back) * k
        if abs(d[0]) > .86 and not short: L = .075 * k
        st = c + np.array([d[0] * r[0], d[1] * r[1], .035 * s.k]); top_ = min(st[2], rim_z(c, r, s.k ** .5, a) + (.010 if city else .022) * s.k); P = []; dr = (-d[0] * .25 if style != "bob" else 0) * L; sw = rnd.uniform(-.012, .012) * k
        for t in np.linspace(0, 1, 6): z = top_ - t * (L + .035 * s.k - (st[2] - top_)); p = np.array([st[0] + dr * t ** 2 + sw * t, st[1] + (-.0 if style != "bob" else 0), z]); P.append(lay(p, (.0065 - .0035 * t) * k + rnd.uniform(0, .002)))
        if city: P = [np.array([np.interp(t, range(len(P)), [p[h] for p in P]) for h in range(3)]) for t in np.linspace(0, len(P) - 1, 9)]; P = [under_rim(p, c, r, s.k ** .5) for p in P]
        n_ = next((i for i, p in enumerate(P) if i > 1 and collar and meets(p)), len(P)) - 1
        if n_ < len(P) - 1: P = [np.array([np.interp(t, range(len(P)), [p[h] for p in P]) for h in range(3)]) for t in np.linspace(0, n_, len(P))]
        w = rnd.uniform(.010, .016) * k; q.tube(P, [w * np.interp(t, (0, .2, .4, .6, .8, 1), (.8, 1, 1, .85, .55, .12)) for t in np.linspace(0, 1, len(P))], m, n=5, sq=.42, caps=False)
    if not short:                                                # loose strands before the ears
        for sg in (-1, 1):
            for i in range(4): p0 = np.array([sg * r[0] * .97, c[1] + r[1] * (.46 - .055 * i), c[2] + .03 * s.k]); q.tube([lay(p0 + np.array([sg * .004 * t, -.006 * t * i, -(.095 + .012 * i) * k * t]), .004 * k) for t in np.linspace(0, 1, 7)], [.006 * k, .007 * k, .007 * k, .006 * k, .005 * k, .003 * k, .0008], m, n=5, sq=.5, caps=False)
    o = smooth(q.obj("hair"), 70)
    if city: setco(o, [under_rim(p, c, r, s.k ** .5, .0055) for p in co(o)])
    s.rigid(o, "head", inv=True)
    tails = {"pony": [np.array([0, c[1] - r[1] * 1.0, c[2] - .038 * s.k])], "bunches": [np.array([sg * r[0] * .78, c[1] - r[1] * .74, c[2] - .058 * s.k]) for sg in (-1, 1)], "short": [], "bob": []}[style]; s.J["tail"] = s.at("head", np.mean(tails, 0)) if tails else s.J["head"]
    for T in tails:
        T = s.at("head", T); out = np.array([T[0] * 2.2, -.9, .10]); out /= np.linalg.norm(out); L = (.23 if style == "pony" else .15) * (1 if style == "pony" else .9); q = B(); root = T
        for i in range(30 if style == "pony" else 18):
            a, rr = rnd.uniform(0, math.tau), math.sqrt(rnd.random()); wd = (.026 if style == "pony" else .017); P = []; ln = L * rnd.uniform(.82, 1.05); wv = rnd.uniform(0, 6)
            for t in np.linspace(0, 1, 9): g = (.012 + wd * math.sin(min(1, t * 1.5) * 1.75) * (1 - .55 * t)) if t > 0 else .008; p = root + out * (ln * .42 * (1 - (1 - min(1, t * 1.7)) ** 2) * (.62)) + np.array([0, 0, -ln * max(0, t - .06) ** 1.35]); P.append(p + np.array([C_(a) * rr * g + .003 * S_(t * 7 + wv), S_(a) * rr * g * .8 + .003 * C_(t * 6 + wv), 0]))
            w = rnd.uniform(.006, .009) * (1 if style == "pony" else .85); q.tube(P, [w * .7, w, w * 1.1, w * 1.1, w, w * .9, w * .7, w * .45, w * .1], m, n=5, sq=.55, caps=False)
        s.rigid(smooth(q.obj("tail_hair"), 70), "tail"); q = B(); q.tube([root + out * .012 + np.array([0, C_(a) * .3, 0]) * .0 + (np.cross(out, [0, 0, 1]) * C_(a) + np.array([0, 0, 1.]) * S_(a)) * .013 for a in np.linspace(0, math.tau, 11)[:-1]], .005, tie, n=6, closed=True); s.rigid(smooth(q.obj("tie"), 60), "tail")
def long_hair(s, m, over, seed=4, low=.004, yaw=.8, room=.006):
    """Loose hair to the shoulders: every lock falls from under the helmet, over the head and neck, and is cut where it would meet clothes, bag or straps with the head turned either way
    (up to `yaw`). Shoulders move with the bars and the breath, a collar does not: `room` is what is left above them. It keeps off the seat behind it. Roots follow the head, tips drag behind it with 'tail'."""
    rnd = random.Random(seed); e, c, r = head_fit(s); k = s.k ** .6; q = B(); W = []; body = s.bvh(); s.J["tail"] = s.at("head", np.array([0, c[1] - r[1] * .75, c[2] - .02 * s.k])); end = (s.J["uarmL"][2] + s.J["uarmR"][2]) / 2 + low; ear = s.at("head", c); nk = s.J["neck"]
    worn = [BVHTree.FromPolygons([tuple(p) for p in co(o)], [list(f.vertices) for f in o.data.polygons]) for o in over]
    def clear(p, g):
        for _ in range(2):
            a, n, _, d = body.find_nearest(Vector(p))
            if a is not None and d < .07 and (Vector(p) - a).dot(n) < g: p = np.array(a + n * g)
        return p
    M = 112; NP = 10; FN = 25; turns = [yaw * a for a in (0, 1, -1, .75, -.75, .5, -.5, .25, -.25)]
    wt = lambda t: np.clip((np.asarray(t) - .2) / .6, 0, 1); T = np.linspace(0, 1, FN)
    def swung(P, T, a):                                          # the points P, T of the way down, when the head turns by a
        b = a * (1 - DRAG * wt(T)); d = P - nk; return np.stack([d[:, 0] * np.cos(b) - d[:, 1] * np.sin(b), d[:, 0] * np.sin(b) + d[:, 1] * np.cos(b), d[:, 2]], 1) + nk
    for i in range(M):
        a = math.radians(-20 + 220 * ((i * .618) % 1)); layer = (i % 3) / 2; lift = (.001 + .009 * layer) * k; w = rnd.uniform(.0130, .0225) * k
        p = s.at("head", np.array([c[0] + C_(a) * r[0] * 1.02, c[1] - S_(a) * r[1] * 1.02, min(c[2] + .030 * s.k, rim_z(c, r, s.k ** .5, a) + .012 * s.k)])); out = np.array([p[0] - ear[0], p[1] - ear[1], 0]); out /= np.linalg.norm(out); side = np.array([-out[1], out[0], 0]); z1 = end + rnd.uniform(-.014, .012) * k + .012 * layer * k; n = p[2] - z1; sw = rnd.uniform(-.010, .010) * k; ph = rnd.uniform(0, 6); P = []; x = clear(p, .004 + lift)
        for t in T: P.append(x + np.array([S_(t * 5 + ph), C_(t * 4 + ph), 0]) * .0016 * k * t); x = clear(x + np.array([0, 0, -n / (FN - 1)]) + out * (.0045 * (1 - 2.1 * t)) * k * 9 / (FN - 1) + side * sw / FN, .004 + lift)
        P0 = np.array(P); best = None; ease = np.clip(T / .45, 0, 1); ease = ease * ease * (3 - 2 * ease)
        for bow in (0, .006, .012, .018, .024, .030, .038):            # bowed out over the collar as far as it takes, but no further
            P = P0 + out * bow * ease[:, None]
            if s.wall is not None:                               # the backrest pushes the whole lock forward, more the lower it hangs
                for a_ in turns:
                    x = swung(P, T, a_); d = s.seated(x, .010 + lift) - x; h = np.linalg.norm(d[:, :2], axis=1); m_ = np.maximum.accumulate(h); v = d[np.argmax(h)]; l = h.max()
                    if l > 1e-4: b = -a_ * (1 - DRAG * wt(T)); P = P + np.stack([v[0] * np.cos(b) - v[1] * np.sin(b), v[0] * np.sin(b) + v[1] * np.cos(b), b * 0], 1) / l * m_[:, None]
            for _ in range(4): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
            stop = FN - 1
            for a_ in turns:
                for u in (-.8, 0, .8):
                    x = swung(P + side * w * u, T, a_); gap = .005 + room * np.clip((np.linalg.norm((x - nk)[:, :2], axis=1) - .05) / .035, 0, 1)
                    for f in range(6, stop):
                        if any(h[0] is not None and h[3] < .06 and (Vector(x[f]) - h[0]).dot(h[1]) < gap[f] for h in (b.find_nearest(Vector(x[f])) for b in worn)): stop = f; break
            if best is None or stop > best[1] + 1: best = (P, stop)
        P, stop = best
        L = stop / (FN - 1) * (1 if stop == FN - 1 else rnd.uniform(.93, 1.)); TT = np.linspace(0, L, NP); P = np.stack([np.interp(TT, T, P[:, h]) for h in range(3)], 1); R_, t_ = s.M["head"]; P = np.array([R_ @ under_rim(R_.T @ (x - t_), c, r, s.k ** .5) + t_ for x in P]); rs = []                # a flat lock: wide along the head, thin away from it
        for j, f in enumerate((.85, 1, 1, 1, 1, 1, .97, .88, .66, .18)):
            o_ = np.array([P[j][0] - ear[0], P[j][1] - ear[1], 0]); o_ /= np.linalg.norm(o_); o_ = o_ * .35 + out * .65; o_ /= np.linalg.norm(o_); u = np.array([-o_[1], o_[0], 0]); rs.append([P[j] + u * w * f * x + o_ * .0026 * k * f ** .5 * y for x, y in ((-1, -.3), (-.5, .75), (.0, 1), (.5, .75), (1, -.3))])
        q.loft(rs, m, smooth=True); W += [float(wt(t)) for t in TT for _ in range(5)]
    o = smooth(q.obj("hair"), 70)
    for n_, f in (("head", lambda w: 1 - w), ("tail", lambda w: w)): g = o.vertex_groups.new(name=n_); [g.add([i], f(w), "REPLACE") for i, w in enumerate(W) if f(w) > 0]
    s.objs.append(o)
DRAG = .7                                                        # how much of the head's turn the tips of long hair sit out (src/render/rider.ts does the same)
def harness(s, shirt, low, strap, clip):
    """Shoulder straps to a buckle on the tummy, and a lap strap to each side."""
    def on_(*os): n0 = np.cumsum([0] + [len(o.data.vertices) for o in os]); b = BVHTree.FromPolygons([tuple(p) for o in os for p in co(o)], [[v + n for v in f.vertices] for o, n in zip(os, n0) for f in o.data.polygons]); return lambda p, e=.004: (lambda h: h[0] + h[1] * e)(b.find_nearest(Vector(p)))
    near, lap = on_(shirt), on_(shirt, low); q = B(); up, fw = s.M["chest"][0] @ np.array([0, 0, 1.]), s.M["chest"][0] @ np.array([0, 1., 0]); k = s.k; ch = s.J["chest"]; bk = near(s.J["waist"] + fw * .3 + np.array([0, 0, .0]), .007)
    def lay(P, w, near=near, end=None):
        Q = [near(p) for p in curve(P, 6)]
        for _ in range(6): Q = [Q[0]] + [near((Q[i - 1] + Q[i] * 2 + Q[i + 1]) / 4) for i in range(1, len(Q) - 1)] + [Q[-1]]
        if end is not None: Q.append(Vector(end))
        Q = [Vector(p) for p in s.seated(np.array([list(p) for p in Q]), .004)]
        q.tube(Q, w, strap, n=6, sq=.28)
    for sg in (-1, 1):
        X = np.array([sg, 0, 0.]); top_ = s.J["neck"]; lay([ch + up * .06 * k - fw * .2 + X * .055 * k, top_ + X * .105 * k - fw * .03 + up * .02, top_ + X * .105 * k + fw * .06 + up * .0, ch + up * .02 * k + fw * .25 + X * .072 * k, np.array(bk) + X * .012], .0125)
        hp = s.J["hips"]; lay([np.array(bk) + X * .012, (np.array(bk) + hp + X * .13 * k) / 2 + fw * .06, hp + X * .20 * k + up * .02], .0115, lap, s.seated((hp + X * .215 * k - np.array([0, .03, .11]))[None], .002)[0])
    q.box(bk, (.042, .014, .042), clip); o = smooth(q.obj("straps"), 50); setco(o, s.seated(co(o), .001)); return s.cling(o)
def rucksack(s, m, trim, dark, shirt):
    sb = BVHTree.FromPolygons([tuple(p) for p in co(shirt)], [list(f.vertices) for f in shirt.data.polygons]); k = s.k; q = B(); up = s.M["chest"][0] @ np.array([0, 0, 1.]); bk = s.M["chest"][0] @ np.array([0, -1., 0]); o_ = s.on(Vector(s.J["chest"] + bk * .3 - up * .03), .0); o_ = np.array(o_); rs = []
    sec = lambda z, w, d, t0=.004: [tuple(o_ + up * z + np.array([1., 0, 0]) * math.copysign(abs(C_(a)) ** .62, C_(a)) * w + bk * (t0 + d / 2 + math.copysign(abs(S_(a)) ** .62, S_(a)) * d / 2)) for a in np.linspace(0, math.tau, 21)[:-1]]
    for z, w, d in ((-.115, .070, .050), (-.108, .088, .082), (-.08, .096, .100), (0, .098, .104), (.07, .094, .096), (.115, .080, .076), (.135, .058, .048), (.14, .035, .025)): rs.append(sec(z, w, d))
    q.loft(rs, m, smooth=True); pk = [sec(z, w, d, .088) for z, w, d in ((-.095, .055, .025), (-.085, .070, .045), (-.02, .072, .048), (.012, .066, .040), (.020, .05, .024))]; q.loft(pk, trim, smooth=True)
    q.tube([rs[4][i] for i in range(1, 20)], .003, dark, n=5); q.tube([o_ + up * .137 + bk * .03 + np.array([x, 0, 0]) + up * h for x, h in ((-.02, 0), (-.018, .022), (.018, .022), (.02, 0))], .0045, trim, n=6)
    bag = s.rigid(smooth(q.obj("rucksack"), 50), "chest"); q = B()
    for sg in (-1, 1):
        ch = s.J["chest"]; top_ = ch + up * .105 * 1.0; P = [o_ + up * .10 + np.array([sg * .045, 0, 0]) + bk * .012, top_ + np.array([sg * .055, -.01, .06]), top_ + np.array([sg * .062, .045, .03]), ch + up * .06 + np.array([sg * .066, .16, 0]), ch + up * -.01 + np.array([sg * .078, .16, 0]), ch + up * -.05 + np.array([sg * .13, .05, 0]), o_ + up * -.09 + np.array([sg * .085, 0, 0]) + bk * .02]; Q = []
        near = lambda p, e: (lambda h: h[0] + h[1] * e)(sb.find_nearest(Vector(p))); Q = [near(p, .004) for p in curve(P, 6)]
        for _ in range(6): Q = [Q[0]] + [near((Q[i - 1] + Q[i] * 2 + Q[i + 1]) / 4, .004) for i in range(1, len(Q) - 1)] + [Q[-1]]
        q.tube(Q, .0125, trim, n=6, sq=.32)
    return bag, s.cling(smooth(q.obj("straps"), 50))
def skin_mesh(s, tm, cutters):
    """Bare skin: the head separately (so it can be hidden in the rider's own view), limbs where clothes leave them."""
    n = H.NAMES; body_ = np.arange(len(s.v)) < 13380; hd = s.base("skin_head", body_ & (s.v[:, 2] > s.j["neck"][2] - .135 * s.k) & (H.W[:, [n.index("uarmL"), n.index("uarmR")]].sum(1) < .3)); hd.data.materials.append(tm); s.cut(hd, s.j["neck"] + np.array([0, 0, -.105 * s.k]), (0, .25, -1)); a = co(hd); setco(hd, a - normals(hd) * (.005 * np.clip((s.j["neck"][2] - .02 * s.k - a[:, 2]) / (.03 * s.k), 0, 1))[:, None]); hd.data.materials.append(mat("skin", srgb(s.w["tone"]), .52))
    uv = hd.data.uv_layers[0].data; u0, v0, u1, v1 = face.CROP
    for f in hd.data.polygons:
        t = np.array([uv[l].uv for l in f.loop_indices])
        if t[:, 0].mean() > .63 and t[:, 1].mean() > .142:
            for l, q in zip(f.loop_indices, t): uv[l].uv = ((q[0] - u0) / (u1 - u0), (q[1] - v0) / (v1 - v0))
        else: f.material_index = 1
    s.fit(hd); s.objs.append(hd)
    for keep, cuts in cutters:
        o = s.base("skin_limb", keep & body_); o.data.materials.append(mat("skin", srgb(s.w["tone"]), .52)); [s.cut(o, *c) for c in cuts]; s.fit(o); s.under(o, *[q for q in s.objs if q.name.split(".")[0] in GARMENTS]); s.objs.append(o)
TOPS = ("jersey", "polo", "tee", "blouse"); GARMENTS = TOPS + ("bibs", "trousers", "shorts")
def arms_from(s, t):
    """Arm skin from t down the arm (0 shoulder, 1 elbow, 2 wrist) to the finger tips."""
    g = H.W[:, [i for i, q in enumerate(H.NAMES) if q[:4] in ("uarm", "farm", "hand") or q[0] == "f" and q[1].isdigit()]].sum(1) > .3; cuts = []
    for S in "LR": a, b, c = s.j["uarm" + S], s.j["farm" + S], s.j["hand" + S]; p = a + (b - a) * t if t <= 1 else b + (c - b) * (t - 1); cuts.append((p, (a - b) if t <= 1 else (b - c), {"clav" + S, "uarm" + S, "farm" + S, "chest"}))
    return g, cuts
def legs_from(s, t, t1=1.97):
    g = H.W[:, [H.NAMES.index(q) for q in ("thighL", "thighR", "shinL", "shinR")]].sum(1) > .5; cuts = []
    for S in "LR": a, b, c = s.j["thigh" + S], s.j["shin" + S], s.j["foot" + S]; p = a + (b - a) * t if t <= 1 else b + (c - b) * (t - 1); cuts += [(p, (a - b) if t <= 1 else (b - c), {"hips", "thigh" + S, "shin" + S}), (b + (c - b) * (t1 - 1), c - b, {"shin" + S, "foot" + S})]
    return g, cuts
def socks(s, m, t):
    g = H.W[:, [H.NAMES.index(q) for q in ("shinL", "shinR", "footL", "footR")]].sum(1) > .5; cuts = []
    for S in "LR": b, c = s.j["shin" + S], s.j["foot" + S]; cuts += [(b + (c - b) * (t - 1), b - c, {"shin" + S}), (c + np.array([0, .035 * s.k, 0]), (0, 1, -.6), {"foot" + S, "shin" + S}), ((0, 0, .072 * s.k), (0, 0, -1), {"foot" + S, "shin" + S})]
    return tight(s, "sock", m, g & (np.arange(len(s.v)) < 13380), .0022, cuts)
def band(s, o, z0, z1, m, also=None):
    s.cut(o, (0, 0, z0), (0, 0, 1), clear=False); s.cut(o, (0, 0, z1), (0, 0, 1), clear=False); s.paintfaces(o, m, lambda c: (c[:, 2] > z0) & (c[:, 2] < z1) & (np.abs(c[:, 0]) < 9))
def dress(s, name, along=False):
    w = s.w; k = s.k; hm = mat("hair", srgb(w["hair"]), .48); tex = os.path.join(ROOT, "public", "textures", f"face_{w['face']}.webp"); face.paint(s.v, srgb(w["tone"]), srgb(w["lips"]), srgb(w["hair"]), tex, sex=w["body"]["sex"], old=w.get("old", 0), child=w.get("child", False), brow=1.15 if w["body"]["sex"] > .5 else .85)
    fm = mat("face", (1, 1, 1), .5); eyes(s, w["iris"])
    dark = mat("helmet_dark", (.022, .022, .026), .6); white = srgb("#f1efe8"); uw = lambda S: s.j["uarm" + S]
    def cuffs(m, a0, a1):
        def f(s, o):
            for S in "LR": a, b_ = s.j["uarm" + S], s.j["farm" + S]; s.cut(o, a + (b_ - a) * a0, b_ - a, {"uarm" + S, "farm" + S}, clear=False)
            def pick(c): r = np.zeros(len(c), bool); [r.__ior__(((c - s.j["uarm" + S]) @ (s.j["farm" + S] - s.j["uarm" + S]) / np.sum((s.j["farm" + S] - s.j["uarm" + S]) ** 2) > a0) & (np.sign(c[:, 0]) == sg) & (np.linalg.norm(np.cross(c - s.j["uarm" + S], s.j["farm" + S] - s.j["uarm" + S]), axis=1) < .085 * s.k * np.linalg.norm(s.j["farm" + S] - s.j["uarm" + S]))) for S, sg in (("L", -1), ("R", 1))]; return r
            s.paintfaces(o, m, pick)
        return f
    if name == "cross" and not along:                                          # club cyclist
        j, tr, sh = mat("jersey", white, .72), mat("jersey_trim", srgb("#1c6e8c"), .72), mat("shorts", srgb("#191d24"), .62)
        def deco(s, o): z = s.j["chest"][2] + .055; band(s, o, z, z + .075, tr); cuffs(tr, .60, 1)(s, o)
        low = bottoms(s, "bibs", sh, .74, off=.006, loose=.006, relax=4, cloth=False, decorate=None)
        shirt = top(s, "jersey", j, .70, -.015, off=.008, loose=.012, relax=8, sub=1, soft=1.5, flare=.008, neckz=.35, decorate=deco, stiff=22, slack=.0, hold=.12, over=low)
        pass; g, c = arms_from(s, .62); skin_mesh(s, fm, [(g, c), legs_from(s, .69)]); socks(s, mat("sock", white, .85), 1.62); shoes(s, mat("shoe", srgb("#e9e7e2"), .5), mat("sole", srgb("#24262a"), .7), tr, mat("lace", srgb("#24262a"), .8))
        fing = [i for i, q in enumerate(H.NAMES) if q[0] == "f" and q[1].isdigit() and (q[1] == "1" and q[2] == "3" or q[1] != "1" and q[2] in "23")]; tight(s, "glove", mat("glove", srgb("#20242b"), .75), (H.W[:, [i for i, q in enumerate(H.NAMES) if q.startswith("hand") or q[0] == "f" and q[1].isdigit()]].sum(1) > .45) & (H.W[:, fing].sum(1) < .5) & (np.arange(len(s.v)) < 13380), .0016, [])
        helmet(s, mat("helmet", srgb("#f6f4ef"), .28), dark, "road"); hair(s, hm, "short", seed=3, over=shirt, city=False)
    elif name == "ebike" and not along:                                        # out for the day: gilet over a polo shirt
        po, gi = mat("polo", srgb("#dfe6ea"), .85), mat("jersey", srgb("#5d7f6e"), .8); tr = mat("trousers", srgb("#a89b84"), .88)
        low = bottoms(s, "trousers", tr, 1.93, off=.009, loose=.024, relax=10, taper=.75, soft=1.2, slack=.01, ease=.016)
        shirt = top(s, "polo", po, .77, -.17, off=.008, loose=.010, relax=10, flare=.022, soft=1., slack=.01, ease=.007, neckz=.9, over=low)
        gil = top(s, "gilet", gi, .10, -.005, off=.017, loose=.022, relax=14, soft=2., slack=.0, neckz=.75, flare=.006, stiff=16, ease=.017, over=low); s.outside(gil, .006, shirt); s.press(gil, .006, shirt, 1); s.outside(gil, .006, shirt); s.tuck(shirt, gil); s.tuck(low, gil, .012)
        pass; g, c = arms_from(s, .68); skin_mesh(s, fm, [(g, c)]); socks(s, mat("sock", srgb("#3b4249"), .9), 1.75); shoes(s, mat("shoe", srgb("#5b4636"), .6), mat("sole", srgb("#d9d2c4"), .8), mat("shoe_flash", srgb("#4a382b"), .6), mat("lace", srgb("#cfc6b4"), .85))
        helmet(s, mat("helmet", srgb("#3b4a52"), .38), dark, "city"); hair(s, hm, "short", seed=5, over=shirt)
    elif name in ("mamachari", "cargo") and not along:           # a parent in an easy long-sleeved top and trousers
        c1, c2, c3, c4 = ("#8fb1c9", "#e4dccb", "#f0ede6", "#e8dcc6") if name == "mamachari" else ("#b8694c", "#42546c", "#e6e2da", "#4a5358")
        tp, tr = mat("jersey", srgb(c1), .9), mat("trousers", srgb(c2), .9)
        low = bottoms(s, "trousers", tr, 1.88, off=.009, loose=.024, relax=10, taper=.80, soft=1.2, slack=.01, ease=.016)
        shirt = top(s, "blouse", tp, 1.42, -.005, off=.010, loose=.020, relax=14, flare=.014, soft=1., slack=.012, ease=.013, neckz=.3, stiff=12, over=low)
        g, c = arms_from(s, 1.30); skin_mesh(s, fm, [(g, c), legs_from(s, 1.74)]); socks(s, mat("sock", srgb("#f4f3ee"), .9), 1.70); shoes(s, mat("shoe", srgb(c3), .7), mat("sole", srgb("#f4f2ec"), .7), mat("shoe_flash", srgb("#7d8b94"), .7), mat("lace", srgb("#f8f6f0"), .85))
        helmet(s, mat("helmet", srgb(c4), .45), mat("helmet_dark", srgb("#2c2e31"), .7), "city"); hair(s, hm, "short", seed=5 if name == "mamachari" else 3, over=shirt)
    else:
        te, sh, red = mat("jersey", srgb("#ff8dbb"), .88), mat("shorts", srgb("#d4407c"), .85), mat("jersey_trim", srgb("#c92f6c"), .8)
        low = bottoms(s, "shorts", sh, .86, off=.008, loose=.026, relax=10, soft=.8, slack=.01, ease=.016)
        tee = top(s, "tee", te, .80, -.03, off=.008, loose=.018, relax=10, flare=.020, soft=.8, slack=.01, ease=.012, neckz=.1, decorate=cuffs(red, .70, 1), over=low)
        g, c = arms_from(s, .66); skin_mesh(s, fm, [(g, c), legs_from(s, .72)]); socks(s, mat("sock", srgb("#f4f3ee"), .9), 1.60); shoes(s, mat("shoe", srgb("#f4f1ea"), .6), mat("sole", srgb("#f4f1ea"), .7), red, mat("lace", srgb("#ff8dbb"), .8))
        helmet(s, mat("helmet", srgb("#ff6fa8"), .3), dark, "peak", trim=red)
        long = dict(yaw=.68, room=.003) if along else {}; worn = [harness(s, tee, low, mat("seat_strap", srgb("#1b1c1f"), .75), mat("seat_clip", srgb("#d9583b"), .45))] if along else rucksack(s, mat("bag", srgb("#f8bcd4"), .8), mat("bag_trim", srgb("#c92f6c"), .8), dark, tee)
        long_hair(s, hm, [tee, *worn], **long)
KEEP = dict(jersey=.40, polo=.32, gilet=.36, tee=.35, blouse=.36, bibs=.5, trousers=.42, shorts=.46, skin_limb=.36, glove=.40, skin_head=.52, helmet=.62, hair=.6, tail_hair=.6, sock=.4, shades=.5, strap=.6, straps=.6, shoeL=.85, shoeR=.85)
def thin(s):
    """Spend triangles where they show: drop what kit covers, collapse flat cloth, keep folds."""
    for o in s.objs:
        n = o.name.split(".")[0]
        if n == "skin_head":
            e, c, r = head_fit(s); p = np.array([(np.linalg.solve(s.M["head"][0], v - s.M["head"][1])) for v in co(o)]); bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); q = (p - c) / r; gone = (q[:, 2] > .30) & (p[:, 2] > e[2] + .055 * s.k) | (q[:, 2] > .12) & (q[:, 1] < .2)
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if gone[v.index]], context="VERTS"); bm.to_mesh(o.data); bm.free()
        if n not in KEEP: continue
        me = o.data; mats = [set() for _ in me.vertices]; [mats[v].add(f.material_index) for f in me.polygons for v in f.vertices]; g = o.vertex_groups.new(name="thin"); g.add([i for i, q in enumerate(mats) if len(q) < 2], 1.0, "REPLACE")      # keep colour borders clean
        modify(o, "DECIMATE", ratio=KEEP[n], vertex_group="thin", vertex_group_factor=8); o.vertex_groups.remove(o.vertex_groups["thin"])
HEADKIT = {"skin_head", "eyeL", "eyeR", "helmet", "strap", "shades", "specs", "hair", "tail_hair", "tie"}
def build(name, along=False):
    reset(); s = Person(name, along); dress(s, name, along); arm = bpy.data.armatures.new("rig"); ao = bpy.data.objects.new("rig", arm); bpy.context.scene.collection.objects.link(ao); activate(ao); bpy.ops.object.mode_set(mode="EDIT")
    for n in OUTBONES: b = arm.edit_bones.new(n); p = Vector(s.J.get(n, s.J["head"])); b.head = p; b.tail = p + Vector((0, 0, .1)); b.roll = 0
    bpy.ops.object.mode_set(mode="OBJECT"); fold = lambda n: n if n in OUTBONES else "hand" + n[-1]; sets = {"head": [], "body": []}
    for o in s.objs:
        if o.name.split(".")[0] not in ("skin_head",) and not o.data.uv_layers: (lambda l: l.data.foreach_set("uv", [0.0] * (2 * len(l.data))))(o.data.uv_layers.new(name="UVMap"))
        names = [g.name for g in o.vertex_groups]; W = weights(o); F = np.zeros((len(W), len(OUTBONES)))
        for i, n in enumerate(names): F[:, OUTBONES.index(fold(n))] += W[:, i]
        top4 = np.argsort(-F, 1)[:, :4]; o.vertex_groups.clear(); G = [o.vertex_groups.new(name=n) for n in OUTBONES]
        for i, t in enumerate(top4):
            q = F[i, t]; q = np.where(q < .02, 0, q); q = q / q.sum()
            for a, b in zip(t, q):
                if b > 0: G[a].add([i], float(b), "REPLACE")
        sets["head" if o.name.split(".")[0] in HEADKIT else "body"].append(o)
    thin(s)
    from collections import Counter; cnt = Counter()
    for o in s.objs: o.data.calc_loop_triangles(); cnt[o.name.split(".")[0]] += len(o.data.loop_triangles)
    print("[parts]", dict(cnt)); out = []
    for o in s.objs:                                             # texture coordinates inside 0..1 pack small
        for l in o.data.uv_layers[0].data if o.data.uv_layers else []: l.uv = (min(1, max(0, l.uv[0])), min(1, max(0, l.uv[1])))
    for nm, os_ in sets.items():
        bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in os_]; bpy.context.view_layer.objects.active = os_[0]; bpy.ops.object.join(); o = os_[0]; o.name = o.data.name = nm; out.append(o)
    bake_ao(out, .11 * s.k, 8 if FAST else 48, .42, point=True)
    for o in out: m = o.modifiers.new("rig", "ARMATURE"); m.object = ao; o.parent = ao
    e = empty("dims"); f = lambda p: [round(float(p[0]), 5), round(float(p[2]), 5), round(float(-p[1]), 5)]
    for n in OUTBONES: e["j_" + n] = f(s.J.get(n, s.J["head"]))
    for n, p in s.pole.items(): e["pole_" + n] = f(p)
    for S in "LR": e["grip" + S] = f(s.bike["grip"][S])
    for S, sg in (("L", -1), ("R", 1)): e["pedal" + S] = f([sg * s.bike["pedal"], s.bike["bb"][1] + s.bike["crank"] * .25, s.bike["bb"][2] - s.bike["crank"] * .1])
    e["eye"] = f(s.J["eye"]); e["k"] = s.k; bpy.data.objects.remove(bpy.data.objects.get("dummy")) if bpy.data.objects.get("dummy") else None; out_ = ("passenger_" if along else "rider_") + name; export(out_, export_skins=True, export_def_bones=False)
    print(f"[{out_}] height {s.posed[:13380, 2].max():.2f}", s.info)
if __name__ == "__main__":
    for n in (sys.argv[1:] or [*WHO, *("+" + n for n in ALONG)]): build(n.lstrip("+"), n[0] == "+")
