"""Houses, landmarks, boats. Small things beside the road are in street.py."""
from lib import *
def M():
    g = globals(); d = dict(plaster=("#e9e2d2", .9), plaster2=("#cfc3ad", .9), wood=("#5d4433", .8), darkwood=("#33261f", .75), kawara=("#4a4f55", .42), kawara_red=("#8a4a35", .5), glass=("#26323a", .12), frame=("#8f9698", .4), conc=("#b3afa6", .9), stone=("#a19c92", .92), metal=("#9aa7ad", .5), tin=("#7d8f97", .55), rust=("#8b5a3c", .8), white=("#eeeeea", .5), red=("#c8321f", .5), blue=("#2d64a3", .45), vermilion=("#c93a1c", .55), gold=("#c89b3a", .35), navy=("#22344e", .5), black=("#1d1e20", .6), yellow=("#e0b325", .5), green=("#3f7a4d", .6), deckwood=("#a3835c", .85), rope=("#cbb88c", .9), hullred=("#8f2f25", .6))
    for k, (c, r) in d.items(): g["m_" + k] = mat(k, srgb(c), r)
    g["m_glow"] = mat("window_glow", srgb("#f7e3b5"), .4, 0, emit=(1, .72, .38)); g["m_lamp"] = mat("lamp", (1, .9, .7), .4, 0, emit=(1, .75, .4)); g["m_lens"] = mat("lens", (.9, .95, 1), .1, 0, emit=(1, .95, .8))
def hip(q, w, d, z, h, ov, m, ridge=.45, thick=.16, curve=.12, gab=0.0):
    """Tiled roof with a gentle upward sweep; ridge runs along X."""
    W, D = w / 2 + ov, d / 2 + ov; rl = max(.2, W - D * (1 - gab)) if ridge else 0; n = 4; rings = []
    for i in range(n + 1):
        t = i / n; k = t + curve * math.sin(math.pi * t) * -1; x, y = W + (rl - W) * t, D * (1 - t); rings.append([(-x, -y, z + h * k), (x, -y, z + h * k), (x, y, z + h * k), (-x, y, z + h * k)])
    rings[-1] = [(-rl, -.02, z + h), (rl, -.02, z + h), (rl, .02, z + h), (-rl, .02, z + h)]; q.loft([[(a * .985, b * .985, z - thick) for a, b, c in rings[0]]] + rings, m)
    q.box((0, 0, z + h + .06), (2 * rl + .3, .3, .28), m); [q.box((s * (rl + .12), 0, z + h + .16), (.16, .42, .5), m) for s in (-1, 1)]
    for sx in (-1, 1):
        for sy in (-1, 1): q.tube([(sx * W, sy * D, z + .06), (sx * (W + (rl - W) * .5), sy * D * .5, z + h * (.5 - curve) + .08), (sx * rl, 0, z + h + .05)], .1, m, n=5)
def gable(q, w, d, z, h, ov, m, wall=None):
    W, D = w / 2 + ov, d / 2 + ov; t = .14; q.loft([[(x, -D, z), (x, 0, z + h * (D / (d / 2))), (x, D, z), (x, D, z - t), (x, 0, z + h * (D / (d / 2)) - t), (x, -D, z - t)] for x in (-W, W)], m)
    if wall: q.loft([[(x, -d / 2, z - t), (x, 0, z + h - t), (x, d / 2, z - t)] for x in (-w / 2, w / 2)], wall)
def win(q, x, y, z, w, h, ax, s, glow=False):
    """window on a wall facing s along axis ax ('x' or 'y')"""
    f = m_frame; g = m_glow if glow else m_glass; c = lambda a, o, zz: (a, y + s * o, zz) if ax == "y" else (x + s * o, a, zz); sz = lambda a, o, b: (a, o, b) if ax == "y" else (o, a, b); m = x if ax == "y" else y
    q.box(c(m, .03, z), sz(w, .06, h), g)
    for a in (-w / 2, 0, w / 2): q.box(c(m + a, .05, z), sz(.05, .06, h), f)
    for b in (-h / 2, h / 2): q.box(c(m, .06, z + b), sz(w + .1, .1, .06), f)
def houses():
    reset(); M(); o = []
    q = B(); w, d = 11, 8                                          # a: farmhouse, two storeys, kawara hips
    q.box((0, 0, .2), (w + .1, d + .1, .5), m_stone); q.box((0, 0, 1.7), (w, d, 2.9), m_plaster); q.box((0, 0, .95), (w + .06, d + .06, 1.1), m_wood); q.box((-.8, .3, 4.3), (w - 2.6, d - 2, 2.6), m_plaster); hip(q, w, d, 3.05, 1.15, .75, m_kawara); q.box((-.8, .3, 4.3), (w - 2.5, d - 1.9, .12), m_wood); s = B(); hip(s, w - 2.6, d - 2, 5.55, 1.6, .7, m_kawara); s.v = [(x - .8, y + .3, z) for x, y, z in s.v]; q.v += s.v; q.f += [[i + q.n for i in f] for f in s.f]; q.m += [q.mi(m_kawara)] * len(s.f); q.sm += s.sm; q.uv += s.uv; q.n += s.n
    win(q, -2.8, -d / 2, 1.35, 3.4, 2.0, "y", -1); win(q, 1.2, -d / 2, 1.35, 2.6, 2.0, "y", -1, True); q.box((4, -d / 2 - .04, 1.35), (1.7, .1, 2.1), m_darkwood); win(q, -2.6, -d / 2 + 1.3, 4.45, 2.2, 1.2, "y", -1); win(q, 1.2, -d / 2 + 1.3, 4.45, 2.2, 1.2, "y", -1); win(q, w / 2, 0, 1.6, 1.8, 1.1, "x", 1); win(q, -w / 2, 1, 1.6, 1.8, 1.1, "x", -1); win(q, -2, d / 2, 1.7, 1.6, .9, "y", 1); win(q, 2, d / 2, 1.7, 1.2, .9, "y", 1); q.box((-5.0, -d / 2 - .3, .45), (.8, .32, .62), m_white); q.box((3.95, -d / 2 - .9, 2.65), (2.4, 1.6, .1), m_kawara); o.append(q.obj("house_a"))
    q = B(); w, d = 10, 7.4                                        # b: post-war house, gable, balcony
    q.box((0, 0, .15), (w, d, .4), m_conc); q.box((0, 0, 3.0), (w, d, 5.5), m_plaster2); gable(q, w, d, 5.85, 1.75, .6, m_kawara, m_plaster2); q.box((.0, -d / 2 - .55, 3.05), (w * .72, 1.1, .12), m_white)
    for x in np.linspace(-w * .35, w * .35, 15): q.box((x, -d / 2 - 1.05, 3.55), (.05, .05, .9), m_frame)
    q.box((0, -d / 2 - 1.05, 4.02), (w * .72, .08, .07), m_frame); win(q, -1.8, -d / 2, 4.1, 2.8, 1.9, "y", -1); win(q, 1.9, -d / 2, 4.1, 2.8, 1.9, "y", -1, True); win(q, -2.6, -d / 2, 1.45, 3, 2, "y", -1); q.box((2.7, -d / 2 - .04, 1.35), (1.1, .1, 2.1), m_wood); q.box((2.7, -d / 2 - .6, 2.6), (2, 1.2, .1), m_tin); [win(q, s * w / 2, y, z, 1.4, .95, "x", s) for s in (-1, 1) for y in (-1.5, 1.6) for z in (1.6, 4.3)]; [win(q, x, d / 2, z, 1.4, .9, "y", 1) for x in (-2.5, 2) for z in (1.7, 4.4)]; q.box((-4.4, -d / 2 - .25, .5), (.8, .3, .6), m_white); o.append(q.obj("house_b"))
    q = B(); w, d = 9.5, 8                                         # c: modern cube house, solar roof
    q.box((0, 0, 3.05), (w, d, 6.1), m_white); q.box((-1.6, -.25, 1.5), (w - 3.1, d, 2.9), m_tin); q.box((0, 0, 6.2), (w + .5, d + .5, .2), m_black); q.box((-.5, 0, 6.38), (w * .7, d * .7, .07), m_glass, rx=.04); win(q, -2.4, -d / 2 - .25, 1.5, 3, 2, "y", -1, True); win(q, 2.6, -d / 2, 4.3, 2.4, 1.6, "y", -1); win(q, -2.4, -d / 2, 4.4, 1.6, 1.2, "y", -1); q.box((3.4, -d / 2 - .03, 1.3), (1.1, .1, 2.3), m_wood); [win(q, s * w / 2, y, z, .8, 1.3, "x", s) for s in (-1, 1) for y in (-2, 1.6) for z in (1.7, 4.4)]; win(q, 0, d / 2, 4.4, 1.7, .8, "y", 1); o.append(q.obj("house_c"))
    q = B(); w, d, h = 24, 10, 16                                  # d: apartment block, 5 floors
    q.box((0, 0, h / 2), (w, d, h), m_plaster); q.box((0, 0, h + .3), (w + .2, d + .2, .6), m_conc); q.box((6, 1, h + 1.6), (4, 4, 2.6), m_conc); q.lathe([(1, 0), (1, 1.8), (0, 2)], m_white, 12, at=(-5, 1, h + .6))
    for f in range(5):
        z = f * 3.2 + .1; q.box((0, -d / 2 - .7, z + .1), (w, 1.4, .18), m_conc); q.box((0, -d / 2 - 1.36, z + .65), (w, .08, .95), m_white if f % 2 else m_plaster2); [win(q, x, -d / 2, z + 1.35, 3, 2, "y", -1, (x * 7 + f * 3) % 5 < 1.5) for x in (-9.5, -5.7, -1.9, 1.9, 5.7, 9.5)]; q.box((0, d / 2 + .6, z + .1), (w, 1.2, .15), m_conc); q.box((0, d / 2 + 1.15, z + .7), (w, .06, 1), m_metal); [q.box((x, d / 2 + .03, z + 1.2), (.9, .08, 2), m_navy) for x in (-9.5, -5.7, -1.9, 1.9, 5.7, 9.5)]
    for x in np.linspace(-w / 2, w / 2, 7): q.box((x, -d / 2 - .7, h / 2), (.12, 1.4, h), m_plaster)
    o.append(q.obj("house_d"))
    q = B(); w, d = 26, 15                                         # e: corrugated shed / workshop
    q.box((0, 0, 3), (w, d, 6), m_tin); gable(q, w, d, 6.05, 2.1, .3, m_metal, m_tin); [q.box((x, -d / 2 - .03, 5), (2.4, .08, .8), m_glass) for x in (-10, -6, -2, 2, 6, 10)]; q.box((-4, -d / 2 - .05, 2.1), (6, .12, 4.2), m_metal); q.box((7, -d / 2 - .04, 1.1), (1, .1, 2.1), m_blue); [q.box((x, s * (d / 2 + .02), 3), (.12, .06, 6), m_metal) for x in np.linspace(-w / 2, w / 2, 27) for s in (-1, 1)]; o.append(q.obj("house_e"))
    q = B(); q.box((0, 0, 1.2), (4, 3, 2.4), m_tin); gable(q, 4, 3, 2.45, .5, .25, m_rust, m_tin); q.box((-.6, -1.53, 1), (1.6, .06, 1.9), m_wood); o.append(q.obj("house_f"))   # f: farm hut
    bake_ao(o, 2.5, 12, .5); 
    for n_, dims, r, wl, hf in (("a", (11, 8, 6.4), m_kawara, m_plaster, .3), ("b", (10, 7.4, 6.6), m_kawara, m_plaster2, .25), ("c", (9.5, 8, 6.3), m_black, m_white, .02), ("d", (24, 10, 16.4), m_conc, m_plaster, .01), ("e", (26, 15, 7.6), m_metal, m_tin, .25), ("f", (4, 3, 2.9), m_rust, m_tin, .2)):   # far LODs
        q = B(); w, d, h = dims; e = h * (1 - hf); q.box((0, 0, e / 2), (w, d, e), wl); q.box((0, 0, h * .42), (w * .86, d + .08, h * .13), m_glass) if n_ in "abcd" else 0; x = w / 2 + .4; y = d / 2 + .4; r_ = w * (.25 if n_ == "a" else .5); q.loft([[(-x, -y, e), (x, -y, e), (x, y, e), (-x, y, e)], [(-r_, -.05, h), (r_, -.05, h), (r_, .05, h), (-r_, .05, h)] if hf > .05 else [(-x, -y, h), (x, -y, h), (x, y, h), (-x, y, h)]], r); o_ = q.obj("far_" + n_)
    export("houses")
def temple_parts(q, w, d, z, red=False):
    c = m_vermilion if red else m_darkwood; q.box((0, 0, z + .35), (w + 1.6, d + 1.6, .7), m_stone); q.box((0, 0, z + 2.2), (w * .86, d * .86, 3), m_plaster)
    for x in np.linspace(-w / 2, w / 2, 6):
        for y in (-d / 2, d / 2): q.tube([(x, y, z + .7), (x, y, z + 3.9)], .17, c, n=8)
    q.box((0, 0, z + 3.85), (w + .5, d + .5, .3), c); q.box((0, 0, z + 4.2), (w + 1.1, d + 1.1, .3), c); [q.box((x, -d * .43 - .06, z + 2.1), (w / 6.2, .1, 2.6), m_wood) for x in np.linspace(-w * .34, w * .34, 5)]; hip(q, w, d, z + 4.5, 3.4, 1.9, m_kawara, curve=.2, gab=.35)
def landmarks():
    reset(); M(); o = []; q = B()                                  # torii
    for s in (-1, 1): q.tube([(s * 2.5, 0, -.3), (s * 2.32, 0, 5.2)], [.28, .24], m_stone, n=14); q.lathe([(.42, -.3), (.42, .35), (.3, .42)], m_stone, 14, at=(s * 2.5, 0, 0))
    q.beam((-3, 0, 4.1), (3, 0, 4.1), .3, .4, m_stone); q.loft([[(x, -.24, 5.2 + e), (x, .24, 5.2 + e), (x, .32, 5.75 + e), (x, -.32, 5.75 + e)] for x, e in ((-3.7, .32), (-2, .06), (0, 0), (2, .06), (3.7, .32))], m_stone); q.box((0, 0, 4.7), (.5, .2, .8), m_stone); q.tube([(-2.35, -.32, 4.05), (-1.2, -.34, 3.75), (0, -.34, 3.68), (1.2, -.34, 3.75), (2.35, -.32, 4.05)], [.05, .11, .15, .11, .05], m_rope, n=8); [q.box((x, -.36, 3.35), (.22, .03, .5), m_white) for x in (-1.1, -.4, .4, 1.1)]; o.append(q.obj("torii"))
    q = B(); temple_parts(q, 12, 9, 0); [q.box((0, -5.8 - i * .35, .6 - i * .16), (4, .4, .2), m_stone) for i in range(4)]; o.append(q.obj("temple")); q = B(); temple_parts(q, 13, 9, 0, True); [q.box((0, -5.8 - i * .35, .6 - i * .16), (4, .4, .2), m_stone) for i in range(4)]; o.append(q.obj("temple_red"))
    q = B(); z = .5; q.box((0, 0, .25), (6.4, 6.4, .5), m_stone)   # three-storied pagoda, ~19 m
    for i in range(3):
        w = 4.2 - i * .55; q.box((0, 0, z + 1.2), (w * .8, w * .8, 2.4), m_plaster); [q.tube([(x * w / 2, y * w / 2, z), (x * w / 2, y * w / 2, z + 2.3)], .12, m_vermilion, n=6) for x in (-1, -.33, .33, 1) for y in (-1, 1)]; [q.tube([(y * w / 2, x * w / 2, z), (y * w / 2, x * w / 2, z + 2.3)], .12, m_vermilion, n=6) for x in (-.33, .33) for y in (-1, 1)]; q.box((0, 0, z + 2.4), (w + .9, w + .9, .3), m_vermilion); q.box((0, 0, z + .75), (w + .8, w + .8, .1), m_vermilion) if i else 0; hip(q, w, w, z + 2.7, 1.5, 1.7, m_kawara, curve=.24, thick=.2); z += 3.55
    q.tube([(0, 0, z + .2), (0, 0, z + 6)], [.12, .05], m_gold, n=8); [q.lathe([(.12, 0), (.5 - i * .035, .05), (.12, .1)], m_gold, 14, at=(0, 0, z + 1.8 + i * .4)) for i in range(9)]; o.append(q.obj("pagoda"))
    q = B(); q.loft([[(-9 + t * 1.6, -7 + t * 1.6, t * 5), (9 - t * 1.6, -7 + t * 1.6, t * 5), (9 - t * 1.6, 7 - t * 1.6, t * 5), (-9 + t * 1.6, 7 - t * 1.6, t * 5)] for t in (0, .5, 1)], m_stone); s = 5.0   # small castle keep
    for w, d, h in ((12, 9, 3.4), (9, 6.6, 3.0), (6.2, 4.6, 2.8)):
        q.box((0, 0, s + h / 2), (w, d, h), m_plaster); q.box((0, 0, s + .5), (w + .08, d + .08, 1), m_darkwood); [q.box((x, y * (d / 2 + .02), s + h * .62), (.7, .08, .8), m_darkwood) for x in np.linspace(-w * .3, w * .3, 4) for y in (-1, 1)]; hip(q, w, d, s + h, 1.6 if w > 7 else 2.4, 1.2, m_kawara, curve=.2, gab=.3); s += h + .95
    o.append(q.obj("castle"))
    q = B(); q.lathe([(2.2, -2), (2.2, .6), (1.6, .6), (1.25, 9), (1.7, 9.2), (1.7, 9.5), (.0, 9.5)], m_white, 20); q.lathe([(1.0, 9.5), (1.0, 11.2)], m_glass, 16); q.lathe([(.45, 9.6), (.45, 11)], m_lens, 10); q.lathe([(1.25, 11.2), (1.1, 11.5), (.3, 12.3), (0, 12.6)], m_white, 16); [q.tube([(1.6 * math.cos(a), 1.6 * math.sin(a), 9.5), (1.6 * math.cos(a), 1.6 * math.sin(a), 10.4)], .03, m_white, n=4) for a in np.linspace(0, math.tau, 17)[:-1]]; q.box((0, -1.6, 1.5), (.9, .3, 1.9), m_navy); o.append(q.obj("lighthouse"))
    for nm, m in (("harbour_red", m_red), ("harbour_white", m_white)): q = B(); q.lathe([(1.1, -1), (1.1, .5), (.55, .6), (.5, 5), (.8, 5.1), (.8, 5.3), (0, 5.3)], m, 14); q.lathe([(.3, 5.3), (.3, 6), (0, 6.2)], m_lens, 10); o.append(q.obj(nm))
    q = B(); q.box((0, 0, .15), (5.4, 3, .3), m_stone); q.loft([[(-2.0, -.28, .3), (2.0, -.28, .3), (2.0, .28, .3), (-2.0, .28, .3)], [(-1.95, -.26, 1.5), (1.8, -.26, 1.6), (1.8, .26, 1.6), (-1.95, .26, 1.5)], [(-1.5, -.2, 2.35), (1.2, -.2, 2.1), (1.2, .2, 2.1), (-1.5, .2, 2.35)]], m_stone)
    [q.lathe([(.42, -.31), (.47, -.31), (.47, -.35), (.42, -.35), (.42, -.31)], m_navy, 28, at=(x, 0, 1.05), axis="Y") for x in (-.72, .72)]; [q.beam((a[0], -.33, a[1]), (b[0], -.33, b[1]), .05, .05, m_navy) for a, b in (((-.72, 1.05), (-.4, 1.6)), ((-.4, 1.6), (.45, 1.65)), ((.45, 1.65), (.72, 1.05)), ((-.72, 1.05), (-.05, 1.05)), ((-.05, 1.05), (.45, 1.65)), ((-.05, 1.05), (-.45, 1.75)))]; o.append(q.obj("monument"))
    q = B(); q.box((0, 0, 3), (16, 9, 6), m_plaster); q.box((0, -4.6, 2), (14, .2, 3.4), m_glass); q.box((0, 0, 6.2), (18, 12, .5), m_wood); q.box((0, -7, .1), (18, 5, .2), m_deckwood); [q.tube([(x, -8.8, 0), (x, -5.5, 6)], .12, m_wood, n=6) for x in (-8, -4, 0, 4, 8)]; [q.box((x, -4.75, 4.4), (.1, .1, 1), m_white) for x in (-5, 5)]; o.append(q.obj("station"))
    q = B(); [q.box((0, y, 2 + y * .02), (8, .3, .18), m_deckwood) for y in np.arange(-3, 3, .34)]; [q.box((x, y, 0), (.3, .3, 4), m_conc) for x in (-3.6, 3.6) for y in (-2.6, 2.6)]; [q.tube([(-4, y, 3.1), (4, y, 3.1)], .04, m_frame, n=6) for y in (-3.1, 3.1)]; [q.tube([(x, y, 2), (x, y, 3.1)], .03, m_frame, n=5) for x in np.linspace(-4, 4, 9) for y in (-3.1, 3.1)]; o.append(q.obj("viewdeck"))
    bake_ao(o, 2.5, 12, .5); export("landmarks")
def hull(q, L, W_, H, m, m2, bow=.35, dr=.5, sheer=.5, trans=.8):
    st = np.linspace(0, 1, 13); rs = []; R2 = []; R3 = []
    for t in st:
        w = W_ / 2 * (trans + (1 - trans) * min(1, t * 4)) if t < 1 - bow else W_ / 2 * max(.02, 1 - ((t - (1 - bow)) / bow) ** 2.1); y = -L / 2 + t * L; z = H + sheer * max(0, (t - .45) / .55) ** 2; ov = .06 * L * max(0, t - .85) / .15; wl = w * .93
        rs.append([(-w * .5, y, -dr), (w * .5, y, -dr), (wl, y, .1), (-wl, y, .1)]); R2.append([(-wl, y, .1), (wl, y, .1), (w, y + ov, z), (-w, y + ov, z)]); R3.append((w, y + ov, z))
    q.loft(rs, m2); q.loft(R2, m); [q.tube([(s * w, y, z) for w, y, z in R3], .02 * W_ ** .5 + .02, m_white, n=5) for s in (-1, 1)]; return R3
def boats():
    reset(); M(); o = []
    q = B(); hull(q, 8.5, 2.3, .85, m_white, m_blue, .42, .4, .7); q.box((0, -.6, 1.45), (1.3, 1.9, 1.35), m_white, taper=.9); q.box((0, -.5, 1.75), (1.33, 1.7, .45), m_glass, taper=.96); q.box((0, -.6, 2.16), (1.6, 2.3, .07), m_white); q.tube([(0, -.9, 2.2), (0, -.9, 3.9)], .035, m_frame, n=5); q.tube([(.5, 1.2, 1), (.5, 1.3, 2.4), (.5, 2.4, 2.9)], .04, m_frame, n=5); q.box((0, -3.2, .9), (1.4, .9, .35), m_blue); [q.lathe([(.06, -.03), (.13, 0), (.06, .03)], m_black, 8, at=(s * 1.1, y, .6), axis="X") for s in (-1, 1) for y in (-2, 0, 2)]; o.append(q.obj("fishing"))
    q = B(); L = 21; q.box((0, 0, .75), (6.6, L * .72, 1.5), m_white, taper=1.02); q.box((0, 0, -.1), (6.4, L * .72, .5), m_hullred)     # Onomichi channel ferry: double-ended, flat deck, bridge on a gantry
    for s in (-1, 1): q.box((0, s * (L * .36 + 1.7), 1.25), (4.6, 3.6, .14), m_metal, rx=s * .16); q.box((s * 3.0, 0, 2.3), (.7, 11, 1.7), m_white); q.box((s * 3.0, 0, 2.55), (.74, 9.6, .7), m_glass); [q.box((s * 3.0, y, 3.9), (.3, .3, 1.7), m_white) for y in (-4, 4)]
    q.box((0, 0, 4.7), (7, 9.4, .2), m_white); q.box((0, 0, 5.75), (2.8, 3, 1.9), m_white); q.box((0, 0, 6.05), (2.86, 3.06, .75), m_glass); q.box((0, 0, 6.8), (3.2, 3.6, .15), m_blue); q.tube([(0, 0, 6.8), (0, 0, 9)], .06, m_frame, n=6); q.box((0, 0, 1.53), (5.2, L * .7, .06), m_tin); q.box((3.37, 0, .95), (.02, 14, .25), m_blue); q.box((-3.37, 0, .95), (.02, 14, .25), m_blue); o.append(q.obj("ferry"))
    q = B(); r = hull(q, 88, 14, 5.2, m_navy, m_hullred, .22, 2.2, 2.6, .85); q.box((0, -34, 9.6), (12, 11, 9), m_white); q.box((0, -31.4, 14.8), (13.6, 7, 2.6), m_white); q.box((0, -31.4, 15.1), (13.7, 7.1, 1.1), m_glass); q.box((0, -37, 15), (3.2, 4, 5.5), m_red); q.box((0, -37, 17.4), (3.3, 4.1, 1), m_black); [q.box((0, y, 5.9), (10.4, 13.5, 1.5), m_green) for y in (-19, -4, 11, 26)]; q.tube([(0, 37, 6), (0, 37, 14)], .22, m_white, n=6); [q.box((0, -34, z), (12.06, 8, .7), m_glass) for z in (7.4, 9.9, 12.2)]; o.append(q.obj("cargo"))
    q = B(); hull(q, 34, 8, 2.4, m_white, m_blue, .35, .8, 1.0); q.box((0, -2, 3.7), (6.6, 20, 2.5), m_white, taper=.95); q.box((0, -2, 3.95), (6.66, 18.6, .95), m_glass, taper=.97); q.box((0, 3, 6), (5, 7, 2.1), m_white, taper=.88); q.box((0, 3.4, 6.35), (4.9, 6.7, .8), m_glass, taper=.93); q.box((0, -2, 5), (7, 22, .12), m_blue); q.tube([(0, 0, 7), (0, 0, 10)], .08, m_frame, n=6); o.append(q.obj("cruiser"))
    q = B(); [q.tube([(-5, y, .15), (5, y, .15)], .09, m_deckwood, n=5) for y in np.linspace(-9, 9, 13)]; [q.tube([(x, -9.4, .28), (x, 9.4, .28)], .09, m_deckwood, n=5) for x in np.linspace(-5, 5, 6)]; [q.lathe([(0, -.6), (.32, -.6), (.32, .6), (0, .6)], m_black if (i + j) % 2 else m_blue, 8, at=(x, y, 0), axis="Y") for i, x in enumerate((-4.4, 0, 4.4)) for j, y in enumerate((-8, -4, 0, 4, 8))]; o.append(q.obj("raft"))   # oyster raft
    q = B(); q.lathe([(0, -.6), (1.1, -.5), (1.1, .5), (.35, .8), (.22, 3), (0, 3)], m_green, 12); q.lathe([(.18, 3), (.18, 3.4), (0, 3.5)], m_lens, 8); o.append(q.obj("buoy"))
    q = B(); q.box((0, 0, 62), (6, 110, 7), m_red)                  # goliath crane over the building dock
    for s, w_ in ((-1, 7), (1, 3.4)): [q.beam((x * 11, s * 44, 1), (x * 2, s * 44, 58), w_ * .5, w_ * .5, m_red) for x in (-1, 1)]; q.beam((-12, s * 44, 2), (12, s * 44, 2), 4, 3.4, m_red); q.beam((-7, s * 44, 26), (7, s * 44, 26), 2, 2, m_red)
    q.box((0, 12, 67), (7, 9, 4), m_white); q.tube([(0, 12, 58), (0, 12, 36)], .3, m_black, n=4); q.box((0, 12, 35), (4, 4, 2), m_yellow); [q.box((s * 3.05, 0, 62), (.08, 40, 4), m_white) for s in (-1, 1)]; o.append(q.obj("goliath"))
    q = B(); [q.beam((sx * 3, sy * 3, 0), (sx * 1.4, sy * 1.4, 24), .5, .5, m_blue) for sx in (-1, 1) for sy in (-1, 1)]; [q.beam((-a, s * a, z), (a, s * a, z), .3, .3, m_blue) for z, a in ((8, 2.5), (16, 1.95), (24, 1.5)) for s in (-1, 1)]; q.box((0, 0, 26), (4, 6, 4), m_white); q.beam((0, 2, 26), (0, 30, 48), 1.2, 1.6, m_blue); q.beam((0, -2, 28), (0, 1, 40), .5, .5, m_blue); q.tube([(0, 1, 40), (0, 30, 48.6)], .1, m_black, n=4); q.tube([(0, 29.6, 47.5), (0, 29.6, 22)], .08, m_black, n=4); o.append(q.obj("jib"))
    q = B(); L = 120; hull(q, L, 20, 12, m_rust, m_hullred, .2, 0, 3, .9); q.box((0, -48, 17), (17, 13, 11), m_white); o.append(q.obj("newbuild"))
    bake_ao([x for x in o if x.name in ("fishing", "ferry", "cruiser", "cargo")], 3, 12, .55); export("boats")
if __name__ == "__main__":
    for f in sys.argv[1:] or ("houses", "landmarks", "boats"): globals()[f]()
