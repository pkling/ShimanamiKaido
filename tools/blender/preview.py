"""preview.py out.png model[+model...][:azimuth[:height:size[:along]]] ... (height, size, distance forward, m: look at that part) : contact sheet rendered with Cycles, for eyeballing assets."""
from lib import *
from PIL import Image
def shot(name, az, path, res=(560, 420), samples=20, el=14, transparent=False, ortho=False, focus=None):
    reset(); sc = bpy.context.scene; [bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, n + ".glb")) for n in name.split("+")]
    ms = [o for o in bpy.data.objects if o.type == "MESH"]; bpy.context.view_layer.update()
    pts = np.array([list(o.matrix_world @ Vector(c)) for o in ms for c in o.bound_box]); lo, hi = pts.min(0), pts.max(0); c = (lo + hi) / 2; r = np.linalg.norm(hi - lo) / 2
    if focus: c, r = np.array([0, focus[2], focus[0]]), focus[1]
    a, e = math.radians(az), math.radians(el); cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); cam.data.lens = 60; cam.data.clip_end = 1e5
    d = r / math.sin(cam.data.angle / 2) * .8; p = Vector(c) + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d; cam.location = p; cam.rotation_euler = (Vector(c) - p).to_track_quat("-Z", "Y").to_euler(); sc.camera = cam
    s = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); s.data.energy = 3.5; s.data.angle = .02; s.rotation_euler = (math.radians(50), 0, math.radians(az + 35)); sc.collection.objects.link(s)
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (.55, .68, .85, 1); bg.inputs[1].default_value = .8
    sc.render.engine = "CYCLES"; sc.cycles.samples = samples; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = res; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
if __name__ == "__main__":
    out, items = sys.argv[1], sys.argv[2:]; ims = []
    for i, it in enumerate(items):
        n, az, *f = (it + ":").split(":"); f = [float(x) for x in f if x]; p = f"{out}.{i}.png"; shot(n, float(az or 35), p, focus=(*f, 0.)[:3] if f else None); ims.append(Image.open(p).convert("RGB")); os.remove(p)
    c = min(3, len(ims)); W, H = ims[0].size; sh = Image.new("RGB", (c * W, -(-len(ims) // c) * H)); [sh.paste(im, (i % c * W, i // c * H)) for i, im in enumerate(ims)]; sh.save(out)
