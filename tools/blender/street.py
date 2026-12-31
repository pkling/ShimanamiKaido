"""Everything a rider passes within a few metres: rails, vending machines, benches, signs, cats, cars, birds.
Fronts face -Y (towards +Z in the game). Vehicles drive towards +Y. Rail modules run from y = 0 to -2, with the road at -X."""
from lib import *
import props
from props import M, hip
def P(n): return getattr(props, "m_" + n)
def rrect(w, d, r, k=3):
    """Corner points of a rounded rectangle, counter-clockwise."""
    o = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        o += [(cx + r * math.cos(math.radians(a0 + 90 * i / k)), cy + r * math.sin(math.radians(a0 + 90 * i / k))) for i in range(k + 1)]
    return o
def rbox(q, c, d, r, m, k=2, axis="Z", taper=1.0):
    """Box with rounded edges along one axis and a soft chamfer on its ends."""
    a, b, h = {"Z": (d[0], d[1], d[2]), "Y": (d[0], d[2], d[1]), "X": (d[1], d[2], d[0])}[axis]; e = min(r * .6, h * .3); rings = []
    for z, ins, t in ((-h / 2, e, 1), (-h / 2 + e, 0, 1), (h / 2 - e, 0, taper), (h / 2, e, taper)):
        ring = rrect((a - 2 * ins) * t, (b - 2 * ins) * t, max(r - ins, .002), k)
        rings.append([(x + c[0], y + c[1], z + c[2]) if axis == "Z" else (x + c[0], -z + c[1], y + c[2]) if axis == "Y" else (z + c[0], x + c[1], y + c[2]) for x, y in ring])
    q.loft(rings, m)
def done(o, ang=35): return smooth(o, ang)
def solid(q, name, voxel, tris, paint, sm=6):
    """Fuse the parts into one skin, as a sculptor would, then colour it by place."""
    o = q.obj(name); modify(o, "REMESH", mode="VOXEL", voxel_size=voxel); modify(o, "SMOOTH", factor=.5, iterations=sm)
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); modify(o, "DECIMATE", ratio=min(1, tris / n)); o.data.materials.clear(); mats = []
    for p in o.data.polygons:
        m = paint(*p.center, p.normal)
        if m not in mats: mats.append(m); o.data.materials.append(m)
        p.material_index = mats.index(m); p.use_smooth = True
    return o
def add_to(o, q, name):
    e = q.obj(name + "_x"); bpy.ops.object.select_all(action="DESELECT"); e.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join(); o.name = name; return o
# ---------------------------------------------------------------- rails
def rails():
    o = []; q = B(); w = mat("rail_white", srgb("#e6e9e5"), .45, .1); s = mat("rail_steel", srgb("#cfd6d6"), .42, .35); bolt = mat("rail_bolt", srgb("#8d9596"), .5, .5)
    prof = [(-.035, .43), (-.09, .47), (-.09, .53), (-.035, .565), (-.035, .60), (-.09, .635), (-.09, .695), (-.035, .735)]                        # Japanese W-beam guard rail, 350 mm deep
    P2 = prof + [(x + .012, z) for x, z in prof[::-1]]; q.loft([[(x, y, z) for x, z in P2] for y in (0, -2)], w)
    for y in (0,):
        q.lathe([(.057, -.35), (.057, .72), (.045, .76), (0, .775)], w, 10, at=(.09, y - .001, 0)); q.box((.005, y - .02, .582), (.09, .07, .16), w); q.lathe([(.018, -.045), (.018, -.06), (0, -.064)], bolt, 6, at=(0, y - .02, .582), axis="X")
    q.box((-.03, -.12, .582), (.02, .26, .27), w); o.append(done(q.obj("guardrail")))
    def rail(name, near):
        q = B(); n = 8 if near else 5; q.tube([(0, 0, 1.33), (0, -2, 1.33)], .042, s, n=n, sq=.8, caps=False); q.tube([(0, 0, 1.10), (0, -2, 1.10)], .025, s, n=n if near else 4, caps=False); q.tube([(0, 0, .14), (0, -2, .14)], .025, s, n=n if near else 4, caps=False)
        for y in (0,):
            q.loft([[(a * k, y + b * k2, z) for a, b in ((-.045, -.03), (.045, -.03), (.045, .03), (-.045, .03))] for z, k, k2 in ((-.05, 1.25, 1.2), (.35, 1, 1), (1.30, .8, 1))], s)
            if near: q.box((0, y, -.015), (.2, .16, .03), s); [q.lathe([(.013, 0), (.013, .03), (0, .034)], bolt, 6, at=(a, y + b, 0)) for a in (-.075, .075) for b in (-.055, .055)]
        if near:
            for y in np.linspace(0, 2, 14)[1:-1]: q.tube([(0, -y, .14), (0, -y, 1.10)], .0115, s, n=4, caps=False)
        o.append(done(q.obj(name)))
    rail("rail", True); rail("rail_far", False)
    q = B(); q.loft([[(x * k, y * k2, z) for x, y in rrect(1, 1, .12, 2)] for z, k, k2 in ((-.5, 1.7, 1.15), (.5, 1.7, 1.15))], P("conc")); o.append(done(q.obj("pier")))                                 # stretched to height
    q = B(); q.loft([[(x, y, 0) for x, y in rrect(3.4, 1.3, .1, 2)], [(x, y, -.35) for x, y in rrect(3.4, 1.3, .1, 2)], [(x, y, -1.05) for x, y in rrect(1.75, 1.18, .1, 2)]], P("conc")); [q.box((x, 0, .06), (.5, .6, .13), P("black")) for x in (-1, 1)]; o.append(done(q.obj("pier_cap")))
    return o
# ---------------------------------------------------------------- by the road
def vending():
    q = B(); cans = [P(k) for k in ("blue", "green", "yellow", "white", "black", "vermilion", "navy", "gold")]; panel = mat("vend_panel", srgb("#dfe3e4"), .35); lit = mat("window_glow", srgb("#f7e3b5"), .4, 0, emit=(1, .72, .38)); flap = mat("vend_flap", srgb("#15171a"), .25)
    for k, (x0, body) in enumerate(((0, P("red")), (1.1, mat("vend_white", srgb("#e8ebec"), .35)))):
        rbox(q, (x0, .02, .97), (1.0, .70, 1.74), .035, body); q.box((x0, .04, .06), (.94, .62, .1), P("black")); q.box((x0, -.335, 1.36), (.88, .02, .90), flap)
        for a, b, w, h in ((0, 1.825, .92, .05), (0, .895, .92, .05), (-.445, 1.36, .035, .93), (.445, 1.36, .035, .93)): q.box((x0 + a, -.35, b), (w, .05, h), body)
        q.box((x0, -.343, 1.36), (.85, .008, .87), lit)
        for r, z in enumerate((1.00, 1.28, 1.56)):
            q.box((x0, -.355, z - .018), (.85, .05, .02), panel); q.box((x0, -.383, z - .035), (.85, .006, .042), panel)
            for i, dx in enumerate(np.linspace(-.36, .36, 9)):
                m = cans[(i // 2 + r * 3 + k * 4) % 8]; h = .125 if (i // 3 + r) % 2 else .185; q.lathe([(.024, 0), (.029, .012), (.029, h * .72), (.012 if h > .15 else .024, h), (0, h)], m, 7, at=(x0 + dx, -.365, z - .005)); q.box((x0 + dx, -.388, z - .035), (.03, .006, .016), P("blue") if (i + r) % 5 else P("red"))
        q.box((x0 + .3, -.342, .70), (.22, .03, .27), panel); q.box((x0 + .27, -.36, .76), (.012, .01, .05), flap); q.box((x0 + .34, -.36, .76), (.07, .008, .035), lit); q.lathe([(.022, 0), (.022, -.012), (0, -.012)], P("metal"), 10, at=(x0 + .34, -.357, .67), axis="Y")
        q.box((x0 - .12, -.342, .36), (.56, .03, .24), panel); q.box((x0 - .12, -.36, .36), (.5, .012, .18), flap, rx=.08); q.box((x0 - .12, -.345, .70), (.5, .02, .22), P("white") if k == 0 else P("blue"))
    bx = 1.92; rbox(q, (bx, .02, .46), (.42, .42, .92), .05, P("blue"), taper=.94); [q.lathe([(.085, 0), (.085, -.012), (.06, -.012), (.06, 0)], P("white"), 14, at=(bx + s * .095, -.193, .72), axis="Y") for s in (-1, 1)]; [q.lathe([(.06, -.004), (0, -.004)], flap, 14, at=(bx + s * .095, -.195, .72), axis="Y") for s in (-1, 1)]     # bin for cans and bottles
    q.box((.95, .05, -.02), (2.7, 1.1, .12), P("conc")); return done(q.obj("vending"), 30)
def bench():
    q = B(); iron = mat("cast_iron", srgb("#2c3432"), .5, .4)
    for y in (-.17, -.055, .06, .175): rbox(q, (0, y, .43), (1.7, .098, .035), .012, P("deckwood"), 1, "X")
    for z, y in ((.60, .245), (.72, .272), (.84, .3)): rbox(q, (0, y, z), (1.7, .03, .095), .01, P("deckwood"), 1, "X")
    for x in (-.68, .68):
        q.tube([(x, -.2, 0), (x, -.17, .2), (x, -.19, .40), (x, .0, .405), (x, .2, .405), (x, .25, .56), (x, .325, .90)], .021, iron, n=6); q.tube([(x, .2, .405), (x, .17, .2), (x, .25, 0)], .021, iron, n=6); q.tube([(x, -.19, .40), (x, -.235, .52), (x, -.2, .635), (x, 0, .65), (x, .27, .645)], .018, iron, n=6); [q.box((x, y, .01), (.09, .11, .02), iron) for y in (-.2, .25)]
    return done(q.obj("bench"))
def sign():
    """Cycle route sign, printed on both sides so that it reads whichever way you ride."""
    q = B(); blue = mat("sign_blue", srgb("#1d57a5"), .4); ink = mat("sign_ink", srgb("#f2f4f3"), .4); q.tube([(0, .03, -.3), (0, .03, 2.62)], .03, P("frame"), n=10); q.lathe([(.034, 0), (.03, .02), (0, .03)], P("frame"), 10, at=(0, .03, 2.62)); q.lathe([(.14, -.05), (.14, .02), (.05, .05)], P("conc"), 12, at=(0, .03, 0))
    face = rrect(.62, .82, .05, 4); q.loft([[(x, y, z + 2.12) for x, z in face] for y in (-.014, .002)], blue); [q.box((0, .03, z), (.09, .085, .03), P("frame")) for z in (1.86, 2.38)]
    for s, y0 in ((1, -.0165), (-1, .0045)):
        def line(pts, w=.017): [q.beam((a[0] * s, y0, a[1] + 2.12), (b[0] * s, y0, b[1] + 2.12), w, .004, ink, up=(0, 1, 0)) for a, b in zip(pts, pts[1:])]
        rim = rrect(.58, .78, .035, 4); line(rim + rim[:1], .010)
        for x in (-.135, .135): line([(x + .085 * math.cos(t), -.02 + .085 * math.sin(t)) for t in np.linspace(0, math.tau, 17)], .015)
        line([(-.135, -.02), (-.065, .115), (.085, .115), (.135, -.02)]); line([(-.065, .115), (.01, -.02), (.085, .115)]); line([(.01, -.02), (-.135, -.02)]); line([(.085, .115), (.075, .16), (.115, .175)]); line([(-.065, .115), (-.077, .15)]); line([(-.11, .152), (-.045, .152)], .02)
        line([(0, -.33), (0, -.21)], .04); line([(-.065, -.245), (0, -.172), (.065, -.245)], .03); line([(-.22, .29), (.22, .29)], .045)
    return done(q.obj("sign"))
def mirror():
    """Orange convex mirror, as stands at blind bends all over the islands."""
    q = B(); org = mat("mirror_orange", srgb("#e8641b"), .45); glass = mat("mirror_glass", (.55, .62, .68), .06, .9); q.tube([(0, .05, -.3), (0, .05, 2.9)], .038, org, n=10); q.lathe([(.042, 0), (.03, .03), (0, .035)], org, 10, at=(0, .05, 2.9))
    q.lathe([(0, .06), (.2, .05), (.33, .01), (.365, -.04), (.40, -.05), (.41, -.03), (.36, .03), (.2, .075), (0, .085)], org, 24, at=(0, -.04, 2.5), axis="Y"); q.lathe([(0, -.035), (.14, -.028), (.26, -.008), (.362, .02)], glass, 24, at=(0, -.05, 2.5), axis="Y"); q.beam((0, .05, 2.5), (0, 0, 2.5), .06, .06, org); q.box((0, .012, 1.72), (.16, .01, .5), mat("sign_yellow", srgb("#f0b91e"), .4)); return done(q.obj("mirror"))
def lantern():
    """Kasuga-style stone lantern: hexagonal, with a curling roof and a jewel on top."""
    q = B(); st = P("stone"); hexa = lambda r, z, up=0: [(r * math.cos(math.radians(30 * i)) * (1 if i % 2 == 0 else math.cos(math.pi / 6)), r * math.sin(math.radians(30 * i)) * (1 if i % 2 == 0 else math.cos(math.pi / 6)), z + (up if i % 2 == 0 else 0)) for i in range(12)]
    q.loft([hexa(.46, -.15), hexa(.46, .16), hexa(.42, .2)], st); q.loft([hexa(.36, .2), hexa(.37, .3), hexa(.24, .4), hexa(.20, .42)], st); q.lathe([(.155, .40), (.145, .7), (.175, .76), (.185, .80), (.175, .84), (.145, .9), (.155, 1.2)], st, 16); q.loft([hexa(.2, 1.18), hexa(.36, 1.3), hexa(.37, 1.38), hexa(.33, 1.4)], st)
    q.loft([hexa(.21, 1.4), hexa(.21, 1.72)], P("lamp"))
    for i in range(6): a = math.radians(60 * i); q.beam((.235 * math.cos(a), .235 * math.sin(a), 1.39), (.235 * math.cos(a), .235 * math.sin(a), 1.75), .07, .07, st)
    q.loft([hexa(.25, 1.39), hexa(.25, 1.46)], st); q.loft([hexa(.25, 1.66), hexa(.25, 1.74)], st); q.loft([hexa(.30, 1.72), hexa(.50, 1.74, .07), hexa(.52, 1.79, .09), hexa(.34, 1.90, .02), hexa(.18, 2.0), hexa(.12, 2.04)], st)
    q.lathe([(.12, 2.03), (.135, 2.07), (.09, 2.10), (.075, 2.12), (.115, 2.18), (.12, 2.23), (.085, 2.30), (.03, 2.36), (0, 2.39)], st, 14); return done(q.obj("lantern"), 40)
def rack():
    """Rail to hang bicycles on by the saddle, as at rest stops along the route."""
    q = B(); wd = P("deckwood"); st = P("frame")
    for x in (-1.6, 1.6): q.tube([(x, -.42, 0), (x, 0, 1.02)], .036, wd, n=8); q.tube([(x, .42, 0), (x, 0, 1.02)], .036, wd, n=8); q.beam((x, -.28, .33), (x, .28, .33), .05, .05, wd); [q.box((x, y, .02), (.14, .14, .05), P("conc")) for y in (-.42, .42)]
    q.tube([(-1.82, 0, 1.02), (1.82, 0, 1.02)], .034, st, n=10); [q.ball((x, 0, 1.02), .042, st, 6) for x in (-1.82, 1.82)]; q.beam((-1.6, 0, .33), (1.6, 0, .33), .05, .05, wd); q.box((0, -.02, .72), (.62, .025, .3), mat("sign_blue", srgb("#1d57a5"), .4)); [q.tube([(x, -.02, .87), (x, 0, 1.0)], .006, st, n=4) for x in (-.24, .24)]
    [q.lathe([(.05, 0), (.062, 0), (.062, -.004), (.05, -.004), (.05, 0)], P("white"), 14, at=(x, -.034, .69), axis="Y") for x in (-.09, .09)]; [q.beam((a, -.037, b), (c, -.037, d), .010, .004, P("white"), up=(0, 1, 0)) for a, b, c, d in ((-.09, .69, -.04, .78), (-.04, .78, .06, .78), (.06, .78, .09, .69), (-.04, .78, .01, .69), (.01, .69, .06, .78))]; return done(q.obj("rack"))
def cats():
    fur = mat("fur_orange", srgb("#c8803a"), .95); dark = mat("fur_stripe", srgb("#8f5220"), .95); wh = mat("fur_white", srgb("#e9e2d6"), .95); blk = mat("fur_black", srgb("#26241f"), .95); eye = mat("cat_eye", srgb("#b9b13a"), .15); pup = mat("cat_pupil", srgb("#0b0b0a"), .1); nose = mat("cat_nose", srgb("#c98077"), .6); o = []
    def head(q, c, s=1):
        x, y, z = c; q.ball((x, y, z), .052 * s, fur, 10, (1.02, .95, .9)); q.ball((x, y - .040 * s, z - .014 * s), .026 * s, fur, 8, (1.15, .8, .75)); [q.ball((x + k * .026 * s, y - .02 * s, z - .012 * s), .028 * s, fur, 8) for k in (-1, 1)]
        for k in (-1, 1): q.loft([[(x + k * (.030 + a * .021) * s, y + b * .012 * s, z + (.030 - a * .008) * s) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(x + k * .040 * s, y + .004 * s, z + .088 * s)] * 4], fur)
    def face(q, c, s=1):
        x, y, z = c
        for k in (-1, 1): q.ball((x + k * .0205 * s, y - .0455 * s, z + .008 * s), .0098 * s, eye, 7); q.ball((x + k * .0212 * s, y - .0525 * s, z + .008 * s), .0052 * s, pup, 6, (.55, 1, 1.25))
        q.ball((x, y - .0615 * s, z - .006 * s), .0052 * s, nose, 6, (1.3, .8, .8)); [q.tube([(x + k * .012 * s, y - .058 * s, z - .014 * s), (x + k * .062 * s, y - .05 * s, z + d * s)], .0006, P("white"), n=3) for k in (-1, 1) for d in (-.02, -.01, .0)]
    def tabby(cx, cy, cz, base, chest):
        def f(x, y, z, n):
            if z < .035 or (y < chest and abs(x) < .034 and z < cz - .012) or (y < cy - .042 and z < cz + .002): return wh
            s = math.sin(y * 118 + 2.2 * math.sin(z * 34)) if z < cz - .04 else math.sin(x * 240) if y > cy - .03 and z > cz + .012 else 0
            return dark if s > .62 and base is fur else base
        return f
    q = B(); H = (0, -.075, .335)                                    # sitting, tail around the feet
    q.ball((0, .055, .085), .088, fur, 10, (1, 1.05, .95)); q.ball((0, .0, .16), .075, fur, 10, (.88, .82, 1.25)); q.ball((0, -.045, .235), .052, fur, 10, (.95, .85, 1.1)); q.tube([(0, -.05, .25), (0, -.072, .32)], .04, fur, n=10); head(q, H)
    for k in (-1, 1): q.tube([(k * .032, -.06, .20), (k * .03, -.078, .10), (k * .028, -.082, .018)], [.028, .020, .017], fur, n=8); q.ball((k * .028, -.096, .014), .018, fur, 8, (1, 1.35, .75)); q.ball((k * .066, .03, .062), .055, fur, 9, (.65, 1.1, 1.05)); q.ball((k * .072, -.032, .015), .02, fur, 8, (1, 1.7, .75))
    q.tube([(0, .13, .035), (.07, .135, .022), (.13, .06, .020), (.125, -.03, .02), (.07, -.10, .021), (.03, -.125, .021)], [.022, .020, .019, .018, .017, .013], fur, n=8); c = solid(q, "cat", .0065, 1500, tabby(*H, fur, -.055)); q = B(); face(q, H); o.append(add_to(c, q, "cat"))
    q = B(); H = (0, -.135, .155)                                    # the loaf: paws tucked in
    q.ball((0, .02, .075), .098, fur, 10, (.95, 1.5, .80)); q.ball((0, -.07, .085), .070, fur, 10, (1.05, .95, .98)); q.tube([(0, -.09, .10), (0, -.12, .145)], .045, fur, n=9); head(q, H); [q.ball((k * .06, .075, .06), .062, fur, 9, (.7, 1.15, .95)) for k in (-1, 1)]; [q.ball((k * .03, -.125, .022), .024, fur, 8, (1.1, 1.2, .8)) for k in (-1, 1)]
    q.tube([(.02, .165, .03), (.09, .13, .022), (.115, .04, .021), (.105, -.05, .021)], [.022, .020, .018, .013], fur, n=8); c = solid(q, "cat_loaf", .0065, 1300, tabby(*H, blk, -.105)); q = B(); face(q, H); o.append(add_to(c, q, "cat_loaf"))
    return o
def pole():
    q = B(); cn, mt = P("conc"), P("metal"); q.tube([(0, 0, -.3), (0, 0, 9.5)], [.17, .11], cn, n=12)
    for z in (8.9, 8.2): q.box((0, -.13, z), (1.75, .08, .08), mt); q.beam((-.5, -.13, z), (0, -.1, z - .5), .035, .035, mt); q.beam((.5, -.13, z), (0, -.1, z - .5), .035, .035, mt); [q.lathe([(.03, 0), (.055, .02), (.035, .05), (.055, .07), (.035, .10), (.045, .13), (0, .15)], P("white"), 8, at=(x, -.13, z + .04)) for x in (-.75, 0, .75)]
    q.lathe([(0, -.45), (.25, -.45), (.27, -.40), (.27, .30), (.25, .35), (0, .42)], mt, 14, at=(.45, 0, 7.2)); [q.box((.45 + .285 * math.cos(a), .285 * math.sin(a), 7.15), (.03, .03, .55), mt, rz=a) for a in np.linspace(0, math.tau, 9)[:-1]]; [q.box((.2, 0, z), (.36, .1, .06), mt) for z in (6.9, 7.45)]; [q.lathe([(.03, 0), (.045, .05), (.03, .1), (.04, .15), (0, .17)], P("white"), 7, at=(.45 + x, 0, 7.6)) for x in (-.12, .12)]
    [q.beam((s * .1, 0, 1.9 + i * .45), (s * .33, 0, 1.9 + i * .45), .02, .02, mt) for i in range(14) for s in ((-1,) if i % 2 else (1,))]; [q.lathe([(.18, z), (.185, z + .2)], P("yellow") if i % 2 else P("black"), 12) for i, z in enumerate((.6, .8, 1.0, 1.2, 1.4))]; q.box((0, -.17, 2.3), (.13, .02, .5), P("white")); q.tube([(.14, .09, 0), (.12, .08, 5.9)], .022, P("tin"), n=5); q.box((0, .2, 5.9), (.3, .16, .42), P("tin")); return done(q.obj("pole"))
# ---------------------------------------------------------------- traffic
def wheel(q, x, y, r, w, tyre, rim, s):
    q.lathe([(r * .62, -w / 2), (r * .93, -w / 2), (r, -w * .3), (r, w * .3), (r * .93, w / 2), (r * .62, w / 2)], tyre, 18, at=(x, y, r), axis="X"); q.lathe([(0, s * w * .28), (r * .16, s * w * .30), (r * .2, s * w * .16), (r * .5, s * w * .2), (r * .64, s * w * .42)], rim, 18, at=(x, y, r), axis="X")
def kei():
    """Tall kei-class car, 3.4 x 1.48 x 1.78 m. White here; the game tints it."""
    q = B(); body = mat("car_paint", srgb("#f4f4f2"), .28, .1); gl = mat("car_glass", srgb("#141b20"), .08, .2); tr = mat("car_trim", srgb("#1c1e20"), .6); ty = mat("tyre", srgb("#17181a"), .9); rim = mat("rim", srgb("#b7bcbf"), .35, .5)
    low = [(-1.68, .30, .52), (-1.70, .42, .86), (-1.68, .24, .90)]
    def sec(y, z0, z1, w0, w1): return [(-w0 * .94, y, z0), (w0 * .94, y, z0), (w0, y, z0 + .1), (w0, y, (z0 + z1) / 2), (w1, y, z1 - .03), (w1 - .05, y, z1), (-w1 + .05, y, z1), (-w1, y, z1 - .03), (-w0, y, (z0 + z1) / 2), (-w0, y, z0 + .1)]
    q.loft([sec(y, a, b_, w, w * .965) for y, a, b_, w in ((-1.70, .36, .80, .64), (-1.66, .27, .98, .70), (-1.45, .22, 1.02, .735), (1.05, .22, 1.02, .735), (1.45, .22, .98, .725), (1.62, .27, .86, .69), (1.70, .36, .72, .62))], body)
    top = lambda y, z, w: [(-w, y, .98), (w, y, .98), (w * .93, y + 0, z - .06), (w * .86, y, z), (-w * .86, y, z), (-w * .93, y, z - .06)]
    q.loft([[(-.70, -1.66, .97), (.70, -1.66, .97), (.65, -1.60, 1.66), (.58, -1.56, 1.74), (-.58, -1.56, 1.74), (-.65, -1.60, 1.66)], [(-.71, -1.2, .97), (.71, -1.2, .97), (.655, -1.2, 1.70), (.60, -1.2, 1.78), (-.60, -1.2, 1.78), (-.655, -1.2, 1.70)], [(-.71, .35, .97), (.71, .35, .97), (.655, .35, 1.69), (.60, .35, 1.77), (-.60, .35, 1.77), (-.655, .35, 1.69)], [(-.71, 1.25, .97), (.71, 1.25, .97), (.63, .62, 1.62), (.57, .60, 1.70), (-.57, .60, 1.70), (-.63, .62, 1.62)]], body)
    q.loft([[(-.62, 1.235, 1.01), (.62, 1.235, 1.01), (.575, .70, 1.60), (-.575, .70, 1.60)], [(-.62, 1.265, 1.02), (.62, 1.265, 1.02), (.575, .725, 1.62), (-.575, .725, 1.62)]], gl); q.loft([[(-.58, -1.66, 1.05), (.58, -1.66, 1.05), (.55, -1.625, 1.58), (-.55, -1.625, 1.58)], [(-.58, -1.685, 1.05), (.58, -1.685, 1.05), (.55, -1.645, 1.58), (-.55, -1.645, 1.58)]], gl)
    for s in (-1, 1):
        for y0, y1, y2 in ((-1.42, -.72, -.72), (-.64, .18, .18), (.26, 1.0, .60)):
            q.loft([[(s * .702, y0, 1.04), (s * .702, y1, 1.04), (s * .662, y2, 1.60), (s * .662, y0, 1.60)], [(s * .722, y0, 1.04), (s * .722, y1, 1.04), (s * .680, y2, 1.60), (s * .680, y0, 1.60)]], gl)
        [wheel(q, s * .66, y, .28, .16, ty, rim, s) for y in (-1.22, 1.2)]; [q.lathe([(.29, -.02), (.345, -.02), (.345, .012), (.29, .012)], tr, 18, at=(s * .728, y, .28), axis="X") for y in (-1.22, 1.2)]
        rbox(q, (s * .80, .86, 1.06), (.17, .08, .13), .03, body); q.box((s * .737, -.02, .60), (.012, 2.0, .015), tr); [q.box((s * .742, y, .88), (.02, .14, .025), rim) for y in (-.55, .28)]
        q.loft([[(s * a, y, z) for a, y, z in ((.40, 1.70, .66), (.66, 1.60, .66), (.67, 1.58, .82), (.42, 1.665, .80))], [(s * a, y + .03, z) for a, y, z in ((.40, 1.70, .66), (.66, 1.60, .66), (.67, 1.58, .82), (.42, 1.665, .80))]], P("lens")); q.box((s * .665, -1.655, .96), (.09, .06, .34), mat("tail_lamp", srgb("#a51812"), .25))
    q.box((0, 1.70, .52), (1.0, .03, .16), tr); q.box((0, -1.70, .52), (1.1, .03, .10), tr); [q.box((0, y, .62), (.33, .02, .165), mat("plate", srgb("#e8c93c"), .5)) for y in (1.722, -1.722)]; q.box((0, 0, .2), (1.2, 3.0, .08), tr); return done(q.obj("kei"), 32)
def truck():
    q = B(); cab = mat("truck_cab", srgb("#2c62a0"), .3); box = mat("truck_box", srgb("#e6e8e6"), .5, .1); al = P("metal"); gl = mat("car_glass", srgb("#141b20"), .08, .2); tr = mat("car_trim", srgb("#1c1e20"), .6); ty = mat("tyre", srgb("#17181a"), .9); rim = mat("rim", srgb("#b7bcbf"), .35, .5)
    q.box((0, -.95, 2.06), (2.36, 5.5, 2.5), box); [q.box((x, -.95, z), (.08, 5.56, .08), al) for x in (-1.17, 1.17) for z in (.83, 3.29)]; [q.box((x, y, 2.06), (.09, .09, 2.55), al) for x in (-1.17, 1.17) for y in (-3.70, 1.80)]; [q.box((s * 1.19, y, 2.06), (.015, .03, 2.3), al) for s in (-1, 1) for y in np.arange(-3.0, 1.5, .62)]; q.box((0, -3.715, 2.06), (.03, .03, 2.4), tr); [q.box((x, -3.72, 2.0), (.03, .04, 2.2), al) for x in (-.35, .35)]
    q.loft([[(-1.08, 1.95, z0), (1.08, 1.95, z0), (1.08, y, z0), (-1.08, y, z0)] for z0, y in ((.55, 3.55), (1.35, 3.60))] + [[(-1.02, 1.95, 2.45), (1.02, 1.95, 2.45), (1.02, 3.22, 2.45), (-1.02, 3.22, 2.45)], [(-.94, 2.02, 2.58), (.94, 2.02, 2.58), (.94, 3.05, 2.58), (-.94, 3.05, 2.58)]], cab)
    q.loft([[(-.96, 3.585, 1.45), (.96, 3.585, 1.45), (.92, 3.27, 2.34), (-.92, 3.27, 2.34)], [(-.96, 3.625, 1.45), (.96, 3.625, 1.45), (.92, 3.31, 2.34), (-.92, 3.31, 2.34)]], gl)
    for s in (-1, 1):
        q.loft([[(s * 1.07, 2.25, 1.45), (s * 1.07, 3.42, 1.45), (s * 1.02, 3.16, 2.28), (s * 1.02, 2.25, 2.28)], [(s * 1.095, 2.25, 1.45), (s * 1.095, 3.42, 1.45), (s * 1.045, 3.16, 2.28), (s * 1.045, 2.25, 2.28)]], gl); [wheel(q, s * .98, y, .46, .26, ty, rim, s) for y in (2.75, -2.25, -3.05)]; q.tube([(s * 1.05, 3.45, 2.2), (s * 1.3, 3.62, 2.2), (s * 1.3, 3.62, 1.75)], .015, tr, n=5); rbox(q, (s * 1.3, 3.62, 1.9), (.2, .05, .38), .02, tr); q.box((s * .8, 3.60, .82), (.4, .06, .2), P("lens")); q.box((s * .95, -3.73, .62), (.3, .05, .14), mat("tail_lamp", srgb("#a51812"), .25)); [q.box((s * 1.1, -.2, z), (.04, 3.0, .06), al) for z in (.45, .68)]
    q.box((0, 3.62, .55), (2.1, .14, .26), box); q.box((0, 3.61, 1.12), (1.5, .03, .22), tr); q.box((0, -.6, .66), (.9, 7.0, .2), tr); return done(q.obj("truck"), 32)
# ---------------------------------------------------------------- birds and the shore
def birds():
    """Wings lie along X, so the game can beat them by lifting |x|. Heads point to +Y."""
    o = []
    def bird(name, body, wing, tip, span, chord, tail, r, bill):
        q = B(); q.lathe([(0, -r * 3.4), (r * .55, -r * 2.6), (r, -r * .8), (r * .95, r * .8), (r * .6, r * 1.9), (r * .62, r * 2.5), (r * .42, r * 3.0), (0, r * 3.3)], body, 8, at=(0, 0, 0), axis="Y"); q.tube([(0, r * 3.1, -.01), (0, r * 3.8, -.02)], [r * .16, r * .04], bill, n=4)
        for s in (-1, 1):
            st = [(0.0, .55, -.55, 0), (.25, .62, -.42, .03), (.52, .52, -.34, .035), (.78, .20, -.42, .01), (1.0, -.30, -.52, -.015)]; top = [[(s * (r * .4 + t * span), a * chord, z * span * .5 + r * .3), (s * (r * .4 + t * span), b * chord, z * span * .5 + r * .22), (s * (r * .4 + t * span), b * chord, z * span * .5 + r * .2), (s * (r * .4 + t * span), (a * .6 + b * .4) * chord, z * span * .5 + r * .12)] for t, a, b, z in st]
            q.loft(top[:4], wing, True); q.loft(top[3:], tip, True)
            if tail == "fork": [q.loft([[(s * (r * .4 + span * .82), c * chord, .004), (s * (r * .4 + span * .82), (c - .13) * chord, .004), (s * (r * .4 + span * .82), (c - .06) * chord, -.004)], [(s * (r * .4 + span * (1.12 - i * .03)), (c - .18 - i * .10) * chord, .012)] * 3], tip) for i, c in enumerate((.02, -.12, -.26))]
        L = r * 3.4 + chord * 1.25; k = r * (3.0 if tail == "fork" else 2.3); q.loft([[(-r * .5, -r * 2.4, .008), (r * .5, -r * 2.4, .008), (r * .5, -r * 2.4, -.008), (-r * .5, -r * 2.4, -.008)], [(-k, -L, .004), (0, -L * (.88 if tail == "fork" else 1.03), .004), (k, -L, .004), (0, -L * (.88 if tail == "fork" else 1.03), -.004)]], wing if tail == "fork" else body); return q.obj(name)
    br = mat("kite_brown", srgb("#5b3f28"), .9); dk = mat("kite_dark", srgb("#2c2018"), .9); wh = mat("gull_white", srgb("#eceeed"), .8); gy = mat("gull_grey", srgb("#a9b2b8"), .8); o.append(bird("kite", br, br, dk, .72, .27, "fork", .07, P("black"))); o.append(bird("gull", wh, gy, P("black"), .56, .17, "fan", .052, P("yellow"))); return o
def portal():
    """Mouth of an expressway tunnel, looking out along -Y: headwall, ring and wing walls: darkness begins just inside."""
    q = B(); c = P("conc"); dk = P("black"); lamp = mat("window_glow", srgb("#f7e3b5"), .4, 0, emit=(1, .72, .38)); arc = lambda r, h, n=15: [(-r, -.6)] + [(-r * math.cos(t), h + r * math.sin(t)) for t in np.linspace(0, math.pi, n)] + [(r, -.6)]
    a = arc(5.7, 1.7); top = [(x, 9.4) if abs(x) < 7.2 else (x, 9.4) for x, _ in a]; out = [(-8.2, -.6)] + [(-8.2 + 16.4 * i / 14, 9.4) for i in range(15)] + [(8.2, -.6)]
    for y0, y1 in ((0, 1.0),): q.loft([[(x, y0, z) for x, z in a], [(x, y0, z) for x, z in out], [(x, y1, z) for x, z in out]], c, closed=False, caps=False)
    ring = arc(6.15, 1.7); q.loft([[(x, .0, z) for x, z in ring], [(x, -.35, z) for x, z in ring], [(x, -.35, z) for x, z in a], [(x, 1.6, z) for x, z in a]], c, smooth=False, closed=False, caps=False)
    q.loft([[(x, 1.6, z) for x, z in a], [(x * .01, 1.6, 2 + (z - 2) * .01) for x, z in a]], dk, closed=False, caps=False); q.box((0, 1.9, 3.2), (11.4, .3, 7.6), dk); q.box((0, .5, 9.55), (17, 1.4, .35), c)
    for s in (-1, 1): q.loft([[(s * 8.2, .5, 9.4), (s * 8.2, .5, -.6), (s * 8.7, .5, -.6), (s * 8.7, .5, 9.4)], [(s * 9.6, -7, 3.2), (s * 9.6, -7, -.6), (s * 10.1, -7, -.6), (s * 10.1, -7, 3.2)]], c); [q.box((s * 3.4, y, 6.05), (.25, .9, .12), lamp) for y in (.9,)]
    return done(q.obj("portal"), 30)
def tetrapod():
    q = B(); c = mat("tetrapod", srgb("#9d9a90"), .95); r = 1.15
    for d in ((0, 0, 1), (.943, 0, -.333), (-.471, .816, -.333), (-.471, -.816, -.333)): v = Vector(d); q.tube([(0, 0, 0), v * r, v * (r + .06)], [.46, .30, .24], c, n=10)
    o = done(q.obj("tetrapod"), 45); return o
def pylon():
    q = B(); m = P("metal"); [q.beam((sx * 5, sy * 5, 0), (sx * .9, sy * .9, 44), .32, .32, m, caps=False) for sx in (-1, 1) for sy in (-1, 1)]
    for i in range(7):
        z0, z1 = i * 6.3, (i + 1) * 6.3; a, b = (5 - 4.1 * z / 44 for z in (z0, z1))
        for s in (-1, 1): q.beam((-a, s * a, z0), (b, s * b, z1), .16, .16, m, caps=False); q.beam((s * a, -a, z0), (s * b, b, z1), .16, .16, m, caps=False)
    for z, w in ((28, 7.5), (35, 6.4), (42, 5.2)): [q.beam((0, 0, z + .8), (s * w, 0, z), .3, .3, m) for s in (-1, 1)]; [q.beam((0, 0, z - .6), (s * w, 0, z), .3, .3, m) for s in (-1, 1)]; [q.lathe([(.09, 0), (.13, -.4), (.09, -.8), (.13, -1.2), (0, -1.6)], P("white"), 6, at=(s * w * .96, 0, z)) for s in (-1, 1)]
    return q.obj("pylon")
def street():
    reset(); M(); rl = rails(); by = [vending(), bench(), sign(), mirror(), lantern(), rack(), *cats(), pole()]; tf = [kei(), truck()]; bd = birds(); sh = [tetrapod()]; portal(); py = pylon(); del py
    bake_ao([x for x in by if x.name not in ("pole", "cat", "cat_loaf")] + tf, .5, 16, .45, point=False); bake_ao([x for x in by if x.name in ("cat", "cat_loaf")], .12, 24, .55, point=True); bake_ao(sh, 1.2, 16, .5, point=True); bake_ao([x for x in rl if x.name in ("guardrail", "pier_cap")], .3, 16, .6); del bd
    for o in bpy.data.objects:
        if o.type == "MESH": print(f"[street] {o.name:10} {sum(len(p.vertices) - 2 for p in o.data.polygons):5} tris, {len(o.data.materials)} materials")
    export("street")
if __name__ == "__main__": street()
