"""Trees (LOD0 / LOD1 meshes with rounded foliage normals) and a Cycles-rendered impostor atlas."""
from lib import *
import random
from PIL import Image
ATLAS = os.path.join(ROOT, "public", "textures", "foliage.png")
def uvs(t, e=.004): c, r = t % 4, t // 4; return [(c / 4 + e, 1 - (r + 1) / 2 + e), ((c + 1) / 4 - e, 1 - (r + 1) / 2 + e), ((c + 1) / 4 - e, 1 - r / 2 - e), (c / 4 + e, 1 - r / 2 - e)]
class Tree(B):
    def __init__(s): super().__init__(); s.cen = {}
    def card(s, p, size, t, m, rnd, cen, nor=None, asp=1.0, up=None):
        n = Vector(nor or (rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, .8))).normalized(); a = n.cross(Vector((0, 0, 1)) if abs(n.z) < .95 else Vector((1, 0, 0))).normalized(); b = n.cross(a)
        if up is None: r = rnd.uniform(0, math.tau); a, b = a * math.cos(r) + b * math.sin(r), b * math.cos(r) - a * math.sin(r)
        else: b = Vector(up).normalized(); a = b.cross(n).normalized()
        p = Vector(p); h = size / 2; q = [p - a * h - b * h * asp, p + a * h - b * h * asp, p + a * h + b * h * asp, p - a * h + b * h * asp]; i = len(s.f); s.quad(q, m, uvs(t)); s.cen[i] = cen
    def skip(s, p, size, t, m, rnd, *_, **__): [rnd.gauss(0, 1) for _ in range(3)]; rnd.uniform(0, 1)  # uses up the same chance as a card
    def finish(s, name):
        o = s.obj(name, fix=False); me = o.data; N = []
        for i, pl in enumerate(me.polygons):
            for vi in pl.vertices:
                N.append(tuple(((me.vertices[vi].co - Vector(s.cen[i])).normalized() + Vector((0, 0, .25))).normalized()) if i in s.cen else tuple(me.vertices[vi].normal))
        me.normals_split_custom_set(N); return o
def blobs(tr, bl, dens, size, t, m, rnd, flat=1.0):
    for c, r in bl:
        for i in range(int(dens * r * r)):
            d = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(); k = rnd.uniform(.62, 1.0); p = Vector(c) + Vector((d.x * r, d.y * r, d.z * r * flat)) * k
            tr.card(p, size * rnd.uniform(.8, 1.25), t, m, rnd, (c[0], c[1], c[2] - r * .4), nor=(d.x + rnd.gauss(0, .45), d.y + rnd.gauss(0, .45), d.z + rnd.gauss(0, .45)))
def make(kind, lod, seed):
    rnd = random.Random(seed); tr = Tree(); leaf = mat("foliage", rough=.75, alpha_tex=ATLAS); bk = lambda c: mat("bark_" + c, srgb(c), .95); hi = lod == 0; ns = 8 if hi else 4
    f = 1.0 if hi else .22; sz = 1.0 if hi else 2.0
    if kind in ("broadleaf", "cherry", "citrus"):
        P = dict(broadleaf=(7.6, .17, 0, 1.55, "#6a5a4a"), cherry=(5.6, .17, 2, 1.25, "#4b3a36"), citrus=(2.7, .07, 1, .62, "#6d5b48"))[kind]; H, r, t, cs, bc = P; bark = bk(bc); fork = H * (.30 if kind != "citrus" else .22)
        tr.tube([(0, 0, -.4), (.03 * H, 0, fork * .6), (0, .02 * H, fork)], [r * 1.35, r, r * .85], bark, n=ns, caps=False); bl = []; nb = 7 if kind != "citrus" else 5
        for i in range(nb):
            a = i / nb * math.tau + rnd.uniform(-.3, .3); R_ = H * rnd.uniform(.20, .32) * (1.25 if kind == "cherry" else 1); z = H * rnd.uniform(.52, .74); e = Vector((math.cos(a) * R_, math.sin(a) * R_, z)); br = H * rnd.uniform(.17, .23)
            tr.tube([(0, .02 * H, fork * .9), (e.x * .45, e.y * .45, fork + (z - fork) * .55), e], [r * .6, r * .36, r * .12], bark, n=max(3, ns - 3), caps=False); bl.append((tuple(e), br))
        bl.append(((0, 0, H * .80), H * .22)); bl.append(((0, 0, H * .6), H * .2)); area = {"broadleaf": 26, "cherry": 30, "citrus": 130}[kind]; blobs(tr, bl, area * f, cs * sz * .86, t, leaf, rnd, .8)
    elif kind == "pine":
        H = 8.4; bark = bk("#7d5540"); pts = [(0, 0, -.4), (.25, 0, 1.8), (-.15, .25, 3.8), (.35, .1, 5.8), (.2, -.1, 7.6)]; tr.tube(pts, [.24, .20, .16, .11, .05], bark, n=ns, caps=False); bl = []
        for i in range(9):
            z = 3.6 + i * .52; a = i * 2.4 + rnd.uniform(-.3, .3); R_ = (1.0 - (z - 3.4) / 6.8) * 2.6; e = Vector((math.cos(a) * R_ + .15, math.sin(a) * R_, z + .35)); tr.tube([(.1, .1, z - .3), (e.x * .5, e.y * .5, z), e], [.09, .06, .03], bark, n=3, caps=False); bl.append((tuple(e), rnd.uniform(.85, 1.25)))
        bl.append(((.2, -.1, 8.0), 1.1)); blobs(tr, bl, 21 * f, 1.25 * sz * .9, 3, leaf, rnd, .42)
    elif kind == "cedar":
        H = 12.5; bark = bk("#6e4a38"); tr.tube([(0, 0, -.4), (0, 0, H * .5), (0, 0, H * .97)], [.25, .17, .03], bark, n=ns, caps=False)
        n = 150 if hi else 34
        for i in range(n):
            q = (i + .5) / n; z = H * (.14 + .85 * q); R_ = (1 - q) ** .8 * 2.05 + .12; a = i * 2.39996; k = rnd.uniform(.55, 1); tr.card((math.cos(a) * R_ * k, math.sin(a) * R_ * k, z), (1.35 * (1 - q * .45)) * (1 if hi else 1.9), 4, leaf, rnd, (0, 0, z - 1.6), nor=(math.cos(a) * .8 + rnd.gauss(0, .3), math.sin(a) * .8 + rnd.gauss(0, .3), .55))
    elif kind == "bamboo":
        green = bk("#7f9a4a")
        for j in range(9):                                               # the light model is every other stalk of the full one, each in its own place
            a = rnd.uniform(0, math.tau); r = rnd.uniform(.1, 1.3); x, y = math.cos(a) * r, math.sin(a) * r; H = rnd.uniform(7.5, 10.5); lx, ly = math.cos(a) * 1.3, math.sin(a) * 1.3; C_ = lambda t: (x + lx * max(t, 0) ** 2.6, y + ly * max(t, 0) ** 2.6, H * t - .4 * max(t, 0) ** 5)
            on = hi or j % 2 == 0; tr.tube([C_(t) for t in (-.03, .3, .6, .85, 1)], [.05, .045, .035, .02, .008], green, n=5 if hi else 3, caps=False) if on else None
            for i in range(17): t = rnd.uniform(.42, 1); c = C_(t); (tr.card if on and (hi or i % 3 == 0) else tr.skip)((c[0] + rnd.gauss(0, .32), c[1] + rnd.gauss(0, .32), c[2]), rnd.uniform(1, 1.45) * (1 if hi else 1.7), 5, leaf, rnd, (x * .5, y * .5, c[2] - 1.5))
    elif kind == "palm":
        H = 7.5; bark = bk("#85725c"); tr.tube([(0, 0, -.3), (.05, 0, .3), (.12, 0, H * .5), (.05, 0, H)], [.27, .19, .16, .15], bark, n=ns + 2, caps=False)
        for i in range(30 if hi else 13):
            a = i * 2.39996; e = 1.15 - i / (30 if hi else 13) * 1.75; L = 2.1; o = Vector((math.cos(a), math.sin(a), 0)); p = Vector((.05, 0, H)); d1 = o * math.cos(e) + Vector((0, 0, math.sin(e))); d2 = (d1 + Vector((0, 0, -.75))).normalized(); w = Vector((-math.sin(a), math.cos(a), 0)) * .62; u = uvs(6); mid = [((u[0][0]), (u[0][1] + u[3][1]) / 2), (u[1][0], (u[0][1] + u[3][1]) / 2)]; q0, q1, q2 = p, p + d1 * L * .55, p + d1 * L * .55 + d2 * L * .55
            for A_, B_, uu in ((q0, q1, [u[0], u[1], mid[1], mid[0]]), (q1, q2, [mid[0], mid[1], u[2], u[3]])): k = len(tr.f); tr.quad([A_ - w, A_ + w, B_ + w, B_ - w], leaf, uu); tr.cen[k] = (0, 0, H - 1.5)
    elif kind == "bush":
        blobs(tr, [((0, 0, .35), .75), ((.6, .2, .25), .5), ((-.5, .35, .28), .55)], 24 * f, .8 * sz * .9, 0, leaf, rnd, .75)
    return tr.finish(f"{kind}_lod{lod}")
KINDS = ["broadleaf", "pine", "cedar", "citrus", "cherry", "bamboo", "palm", "bush"]
def impostor(kind, path):
    reset(); o = make(kind, 0, 5); sc = bpy.context.scene; w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.15
    P = np.array([v.co[:] for v in o.data.vertices]); H = P[:, 2].max(); R_ = np.abs(P[:, :2]).max(); S_ = max(H, 2 * R_) * 1.02
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = "ORTHO"; cam.data.ortho_scale = S_; cam.location = (0, -40, S_ / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
    sc.render.engine = "CYCLES"; sc.cycles.samples = 40; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 256; sc.cycles.max_bounces = 6; sc.render.film_transparent = True; sc.view_settings.view_transform = "Standard"; sc.render.resolution_x = sc.render.resolution_y = 256; sc.render.image_settings.color_mode = "RGBA"; sc.render.filepath = path; bpy.ops.render.render(write_still=True); return round(float(S_), 2)
if __name__ == "__main__":
    import json; reset(); ob = []
    for i, k in enumerate(KINDS): ob += [make(k, 0, 5), make(k, 1, 5)]
    export("trees", export_image_format="NONE"); [print(" ", o.name, len(o.data.polygons)) for o in ob]
    if "models" in sys.argv: sys.exit()                                  # the far pictures show the full models: no need to paint them again for a change to the light ones
    A = Image.new("RGBA", (1024, 512)); size = {}
    for i, k in enumerate(KINDS):
        p = f"/tmp/imp_{k}.png"; size[k] = impostor(k, p); a = np.asarray(Image.open(p)).astype(float).copy(); al = a[..., 3:]; m = (a[..., :3] * al).sum((0, 1)) / max(1, al.sum()); a[..., :3] = np.where(al > 60, a[..., :3], m); A.paste(Image.fromarray(a.astype("uint8")), (i % 4 * 256, i // 4 * 256)); os.remove(p)
    A.save(os.path.join(ROOT, "public", "textures", "impostors.png")); json.dump(size, open(os.path.join(ROOT, "public", "textures", "impostors.json"), "w")); print("impostors", size)
