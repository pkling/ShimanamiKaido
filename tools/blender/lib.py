"""Small modelling kit on top of bpy. Blender space: +Y forward, +Z up, metres (glTF: -Z forward, +Y up)."""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.environ.get("SHIMANAMI_MODELS", os.path.join(ROOT, "build", "models"))
os.makedirs(OUT, exist_ok=True)

def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
_m = {}
def mat(name, color=(.8, .8, .8), rough=.6, metal=0.0, emit=None, alpha_tex=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*color, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit: b.inputs["Emission Color"].default_value = (*emit, 1); b.inputs["Emission Strength"].default_value = 1
    if alpha_tex:
        t = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(alpha_tex, check_existing=True)
        m.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"]); m.node_tree.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    m.use_backface_culling = alpha_tex is None
    return m
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)

class B:
    """Mesh builder: accumulates primitives, grouped by material."""
    def __init__(s): s.v = []; s.f = []; s.m = []; s.uv = []; s.mats = []; s.sm = []; s.n = 0
    def mi(s, m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def add(s, vs, fs, m, smooth=False, uvs=None):
        k = s.mi(m); s.v += [tuple(map(float, v)) for v in vs]
        for i, f in enumerate(fs):
            s.f.append([s.n + a for a in f]); s.m.append(k); s.sm.append(smooth)
            s.uv.append(uvs[i] if uvs else [(0, 0)] * len(f))
        s.n += len(vs)
    def box(s, c, d, m, rz=0, taper=1.0, ry=0, rx=0):
        x, y, z = [a / 2 for a in d]; R = Matrix.Rotation(rz, 3, "Z") @ Matrix.Rotation(ry, 3, "Y") @ Matrix.Rotation(rx, 3, "X")
        p = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z)] + [(a * taper, b * taper, z) for a, b in ((-x, -y), (x, -y), (x, y), (-x, y))]
        s.add([R @ Vector(q) + Vector(c) for q in p], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)
    def beam(s, a, b, w, h, m, up=(0, 0, 1), caps=True, w2=None, h2=None):
        """Rectangular member from a to b."""
        a, b = Vector(a), Vector(b); d = (b - a).normalized(); up = Vector(up)
        if abs(d.dot(up)) > .98: up = Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))
        r = d.cross(up).normalized(); u = r.cross(d)
        def ring(p, w, h): return [p - r * w / 2 - u * h / 2, p + r * w / 2 - u * h / 2, p + r * w / 2 + u * h / 2, p - r * w / 2 + u * h / 2]
        v = ring(a, w, h) + ring(b, w2 or w, h2 or h)
        f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)] + ([(3, 2, 1, 0), (4, 5, 6, 7)] if caps else [])
        s.add(v, f, m)
    def tube(s, pts, r, m, n=8, caps=True, smooth=True, closed=False, sq=1.0):
        pts = [Vector(p) for p in pts]; rs = r if hasattr(r, "__len__") else [r] * len(pts); N = len(pts); vs = []; t0 = None; ref = None
        for i, p in enumerate(pts):
            a = pts[i - 1] if (i or closed) else p; b = pts[(i + 1) % N] if (i < N - 1 or closed) else p
            t = (b - a).normalized()
            if ref is None: ref = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((1, 0, 0))
            u = (ref - t * ref.dot(t)).normalized(); ref = u; w = t.cross(u)
            vs += [p + (u * math.cos(k / n * math.tau) * sq + w * math.sin(k / n * math.tau)) * rs[i] for k in range(n)]
        fs = [(i * n + k, i * n + (k + 1) % n, ((i + 1) % N) * n + (k + 1) % n, ((i + 1) % N) * n + k) for i in range(N if closed else N - 1) for k in range(n)]
        s.add(vs, fs, m, smooth)
        if caps and not closed:
            base = s.n - len(vs); k = s.mi(m)
            for f in (list(range(n))[::-1], [(N - 1) * n + q for q in range(n)]): s.f.append([base + q for q in f]); s.m.append(k); s.sm.append(False); s.uv.append([(0, 0)] * n)
    def lathe(s, prof, m, n=16, at=(0, 0, 0), axis="Z", smooth=True, ang=math.tau):
        """prof: [(radius, height)]"""
        full = ang >= math.tau - 1e-6; c = n if full else n + 1; vs = []
        for r, h in prof:
            for k in range(c):
                a = k / n * ang; q = (r * math.cos(a), r * math.sin(a), h)
                q = q if axis == "Z" else (h, q[0], q[1]) if axis == "X" else (q[1], h, q[0])
                vs.append(tuple(q[i] + at[i] for i in range(3)))
        fs = [(i * c + k, i * c + (k + 1) % c, (i + 1) * c + (k + 1) % c, (i + 1) * c + k) for i in range(len(prof) - 1) for k in range(n)]
        s.add(vs, fs, m, smooth)
    def loft(s, rings, m, smooth=False, closed=True, caps=True):
        n = len(rings[0]); vs = [p for r in rings for p in r]
        fs = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(len(rings) - 1) for k in range(n if closed else n - 1)]
        if caps and closed: fs += [tuple(range(n))[::-1], tuple((len(rings) - 1) * n + k for k in range(n))]
        s.add(vs, fs, m, smooth)
    def quad(s, p, m, uv=((0, 0), (1, 0), (1, 1), (0, 1))): s.add(p, [(0, 1, 2, 3)], m, False, [list(uv)])
    def ball(s, c, r, m, n=10, sc=(1, 1, 1)):
        prof = [(max(1e-4, math.sin(i / n * math.pi)) * 1, -math.cos(i / n * math.pi)) for i in range(n + 1)]
        k = s.n; s.lathe(prof, m, n=int(n * 1.6)); s.v[k:] = [(c[0] + x * r * sc[0], c[1] + y * r * sc[1], c[2] + z * r * sc[2]) for x, y, z in s.v[k:]]
    def obj(s, name, parent=None, loc=(0, 0, 0), fix=True):
        me = bpy.data.meshes.new(name); me.from_pydata(s.v, [], s.f); 
        for m in s.mats: me.materials.append(m)
        me.polygons.foreach_set("material_index", s.m); me.polygons.foreach_set("use_smooth", s.sm)
        if any(any(q != (0, 0) for q in u) for u in s.uv):
            l = me.uv_layers.new(name="UVMap"); l.data.foreach_set("uv", [c for u in s.uv for q in u for c in q])
        me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = loc
        if fix:
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        if parent: o.parent = parent
        return o
def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); bpy.context.scene.collection.objects.link(o); o.location = loc
    if parent: o.parent = parent
    return o
def activate(o):
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active = o
def modify(o, kind, **kw):
    m = o.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(m, k, v)
    activate(o); bpy.ops.object.modifier_apply(modifier=m.name); return o
def smooth(o, ang=40):
    activate(o); bpy.ops.object.shade_smooth_by_angle(angle=math.radians(ang)); return o
def bake_ao(objs, dist=1.0, samples=24, floor=.35, gamma=1.0, point=False):
    """Cycles ambient occlusion -> vertex colour layer 'Color' (multiplies base colour in the game)."""
    sc = bpy.context.scene; sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.device = "CPU"
    if not sc.world: sc.world = bpy.data.worlds.new("w")
    sc.world.light_settings.distance = dist
    for o in objs:
        me = o.data
        if "Color" not in me.color_attributes: me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        me.color_attributes.active_color = me.color_attributes["Color"]; me.color_attributes.render_color_index = 0
        activate(o); bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
        a = np.zeros(len(me.color_attributes["Color"].data) * 4, "f"); me.color_attributes["Color"].data.foreach_get("color", a)
        a = a.reshape(-1, 4); a[:, :3] = floor + (1 - floor) * np.clip(a[:, :3], 0, 1) ** gamma; a[:, 3] = 1
        me.color_attributes["Color"].data.foreach_set("color", a.ravel())
        if point:                                                # one value per vertex: smooth shapes need no split corners
            v = np.zeros(len(me.loops), int); me.loops.foreach_get("vertex_index", v); s = np.zeros((len(me.vertices), 4)); np.add.at(s, v, a); s /= np.maximum(np.bincount(v, minlength=len(s)), 1)[:, None]
            me.color_attributes.remove(me.color_attributes["Color"]); c = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT"); c.data.foreach_set("color", s.astype("f").ravel()); me.color_attributes.active_color = c; me.color_attributes.render_color_index = 0
def export(name, objs=None, **kw):
    if objs is not None:
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs: o.select_set(True)
    p = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=p, export_format="GLB", use_selection=objs is not None, export_yup=True, export_apply=True,
        export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_animations=False, export_extras=True, **kw)
    t = sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles)) for o in bpy.data.objects if o.type == "MESH")
    print(f"[{name}] {t} tris, {os.path.getsize(p)/1e3:.0f} kB"); return p
