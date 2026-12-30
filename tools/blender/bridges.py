"""The nine bridge structures of the Shimanami Kaido, from the frames in tools/geo/bridges.py.
Local space: origin on the axis at `mid`, sea level; +Y along u (A end negative), +X = right of u."""
from lib import *
sys.path.insert(0, os.path.join(ROOT, "tools", "geo"))
from bridges import BRIDGES, deck, frame
SEG = 150.0

def ridden():
    """The baked cycle route every metre: x east, y north, height."""
    import gzip
    b = gzip.open(os.path.join(ROOT, "public", "data", "route.bin")).read(); n, st = np.frombuffer(b[:8], "<f4"); n = int(n); q = np.frombuffer(b[8:8 + 12 * n], "<f4").reshape(3, n)
    s = np.arange(0, (n - 1) * st); return np.array([np.interp(s, np.arange(n) * st, v) for v in q])
RIDE = ridden()

def build(b):
    reset(); b = {**b}
    steel = mat("bridge_steel", srgb("#c9d2d3"), .5, .1); cable = mat("bridge_cable", srgb("#d8dcdc"), .55, .2)
    conc = mat("bridge_concrete", srgb("#b9b5ab"), .9); road = mat("bridge_road", srgb("#5b5d5e"), .92); line = mat("bridge_line", srgb("#e8e8e4"), .8)
    red = mat("beacon", (.9, .05, .03), .4, 0, emit=(1, .05, .02)); lamp = mat("lamp", (1, .9, .7), .4, 0, emit=(1, .75, .4))
    kind, W = b["kind"], b["width"]; mid_, u_, left_, A, E = frame(b)
    d_ = RIDE[:2].T - mid_; pr = np.c_[-(d_ @ left_), d_ @ u_, RIDE[2]]; pr = pr[(np.abs(pr[:, 0]) < 60) & (pr[:, 1] > A - 90) & (pr[:, 1] < E + 90)]
    def ridden_at(x, y0, y1, z, r=2.3):
        """Does the cycle path come within r of the line x, y0..y1 at about height z? Whatever would stand there has to give way."""
        return bool(np.any((np.abs(pr[:, 0] - x) < r) & (pr[:, 1] > y0 - r) & (pr[:, 1] < y1 + r) & (np.abs(pr[:, 2] - z) < 2.5)))
    def runs(st, x):
        """Split stations into the stretches along x that the cycle path leaves clear."""
        out = [[]]
        for a, c in zip(st, st[1:]):
            if ridden_at(x, a, c, rd(a)): out.append([])
            else: out[-1] = out[-1] or [a]; out[-1].append(c)
        return [r_ for r_ in out if len(r_) > 1]
    hw = W / 2; low = b.get("lower", False)
    parts = {}
    def P(y, g="deck"):
        k = (g, int(math.floor((y - A) / SEG))) if g != "tower" else (g, round(y))
        return parts.setdefault(k, B())
    zc = lambda y: deck(b, y); rd = (lambda y: zc(y) + 9.5) if low else zc
    side = 1 if b["off"] < 0 else -1            # +X is right of u; off is measured to the left
    cyc = -b["off"]
    piers = [A]; [piers.append(piers[-1] + s) for s in b["spans"]]
    towers = piers[1:-1] if kind in ("suspension", "cable-stayed") else []

    # ---- deck
    def section(y):
        z = rd(y) - .07
        if low: return [(-hw, y, z), (hw, y, z), (hw, y, z - .55), (-hw, y, z - .55)]
        if kind == "suspension" or kind == "cable-stayed":   # streamlined box girder
            d = 4.3 if W > 25 else 2.6; e = hw + (1.9 if W > 25 else 1.0)
            return [(-hw, y, z), (hw, y, z), (e, y, z - d * .42), (hw * .66, y, z - d), (-hw * .66, y, z - d), (-e, y, z - d * .42)]
        d = 3.6 if kind == "girder" else 2.2
        if kind == "girder": d += 2.2 * max(0, 1 - min(abs(y - p) for p in piers[1:-1]) / 45) ** 2
        return [(-hw, y, z), (hw, y, z), (hw, y, z - .5), (hw * .55, y, z - .9), (hw * .5, y, z - d), (-hw * .5, y, z - d), (-hw * .55, y, z - .9), (-hw, y, z - .5)]
    n = max(4, int((E - A) / 10)); ys = np.linspace(A, E, n + 1)
    sg = {}
    for y0, y1 in zip(ys, ys[1:]): sg.setdefault(int((y0 - A) / SEG), []).append((y0, y1))
    dv = side * (hw - 3.4) if not low else None  # barrier between traffic and the cycle path
    x0, x1 = (-hw + 1.4, hw - 1.4) if low else sorted((dv, -dv))
    if kind == "arch": x0, x1 = -6.0, 6.0
    if kind == "girder" or W < 18: x0, x1 = -4.1, 4.1
    if b["id"] in ("tatara", "ikuchi"): x0, x1 = -(abs(cyc) - 3.1), abs(cyc) - 3.1
    for k, rs in sg.items():
        q = P(rs[0][0] + .01); st = [r[0] for r in rs] + [rs[-1][1]]
        q.loft([section(y) for y in st], steel, caps=False)
        strip = lambda a, e, h, m: q.loft([[(a, y, rd(y) + h), (e, y, rd(y) + h)] for y in st], m, closed=False, caps=False)
        strip(x0, x1, -.03, road)
        for x in ([x0 + .5, x1 - .5] + ([-.35, .35] if W > 20 else [])): strip(x - .08, x + .08, -.012, line)
        for y0, y1 in rs:                               # lane dashes
            for x in ((-(x1 - .5) / 2, (x1 - .5) / 2) if W > 20 else (0,)):
                q.quad([(x - .07, y0, rd(y0) - .012), (x + .07, y0, rd(y0) - .012), (x + .07, y0 + 5, rd(y0 + 5) - .012), (x - .07, y0 + 5, rd(y0 + 5) - .012)], line)
        for x in (x0, x1):                              # crash barriers: kerb + two rails + posts
            for ru in runs(st, x):
                q.loft([[(x - .16, y, rd(y) - .05), (x + .16, y, rd(y) - .05), (x + .1, y, rd(y) + .38), (x - .1, y, rd(y) + .38)] for y in ru], conc)
                for h in (.68, .98): q.loft([[(x - .05, y, rd(y) + h - .05), (x + .05, y, rd(y) + h - .05), (x + .05, y, rd(y) + h + .05), (x - .05, y, rd(y) + h + .05)] for y in ru], steel)
                for y0, y1 in zip(ru, ru[1:]):
                    for y in np.arange(y0, y1 - .5, 3.33): q.beam((x, y, rd(y) + .3), (x, y, rd(y) + 1.0), .1, .12, steel, caps=False)
        if W > 20:
            for ru in runs(st, 0): q.loft([[(-.22, y, rd(y) - .05), (.22, y, rd(y) - .05), (.12, y, rd(y) + .8), (-.12, y, rd(y) + .8)] for y in ru], conc)
    for y in np.arange(A + 20, E - 10, 40 if W > 20 else 45):   # lighting columns lean over the road
        x = -side * (hw - .5) if not low else hw - .7; s = 1 if x > 0 else -1; z = rd(y); q = P(y)
        if ridden_at(x, y, y, z): continue
        q.tube([(x, y, z), (x, y, z + 7.5), (x - s * .5, y, z + 8.6), (x - s * 2.2, y, z + 9)], [.11, .08, .07, .06], steel, n=6); q.box((x - s * 2.4, y, z + 8.98), (.9, .3, .12), lamp)

    if low:                                             # stiffening truss with the bicycle deck inside
        tw = hw - .6
        nb = int((E - A) / 10); yb = np.linspace(A, E, nb + 1)
        for i, (y0, y1) in enumerate(zip(yb, yb[1:])):
            q = P(y0 + .01, "truss"); t0, t1 = rd(y0) - .9, rd(y1) - .9; b0, b1 = zc(y0) - .75, zc(y1) - .75
            for x in (-tw, tw):
                q.beam((x, y0, t0), (x, y1, t1), .6, .7, steel, caps=False); q.beam((x, y0, b0), (x, y1, b1), .6, .7, steel, caps=False)
                q.beam((x, y0, b0), (x, y0, t0), .42, .42, steel, caps=False)
                a, c = ((b0, t1) if i % 2 else (t0, b1)); q.beam((x, y0, a), (x, y1, c), .45, .5, steel, caps=False)
            q.beam((-tw, y0, t0 - .2), (tw, y0, t0 - .2), .4, 1.0, steel, caps=False); q.beam((-tw, y0, b0), (tw, y0, b0), .4, .8, steel, caps=False)
            q.beam((-tw, y0, b0), (0, y1, b1), .3, .3, steel, caps=False); q.beam((tw, y0, b0), (0, y1, b1), .3, .3, steel, caps=False)
            for x in (-tw, tw): q.beam((x, y0, b0 + .3), (x * .45, y0, t0 - .5), .28, .28, steel, caps=False)
            q.loft([[(-2.6, y, z), (2.6, y, z), (2.6, y, z - .22), (-2.6, y, z - .22)] for y, z in ((y0, zc(y0) - .08), (y1, zc(y1) - .08))], steel, caps=False)

    # ---- towers
    top = b["top"]
    def leg(q, a, c, w0, d0, w1, d1, m=steel): q.beam(a, c, d0, w0, m, up=(1, 0, 0), w2=d1, h2=w1)
    for y in towers:
        q = P(y, "tower"); z = rd(y); bx = hw + (2.2 if W > 25 else 1.7); ftop = 6.0
        if kind == "suspension":
            if low: bx = hw + 1.6
            bx0 = bx + (top - ftop) * .012; hv = 5.2 if top > 120 else 3.8
            for s in (-1, 1):
                q.box((s * bx0, y, -6), (13, 15, 24), conc, taper=.96)
                leg(q, (s * bx0, y, ftop - .2), (s * bx, y, top), hv, hv * 1.25, hv * .72, hv * .95)
                q.beam((s * bx, y - 2.6, top + .4), (s * bx, y + 2.6, top + .4), 3, 1.6, steel); q.ball((s * bx, y, top + 2.4), .5, red, 6)
            xat = lambda h: bx0 + (bx - bx0) * (h - ftop) / (top - ftop)
            if low:                                    # braced tower
                hs = [ftop + 4, z - 14, z + 8, z + 8 + (top - z - 10) / 2, top - 2]
                for h in hs: q.beam((-xat(h), y, h), (xat(h), y, h), 2.4, 2.6, steel)
                for h0, h1 in ((hs[0], hs[1]), (hs[2], hs[3]), (hs[3], hs[4])):
                    q.beam((-xat(h0), y, h0), (xat(h1), y, h1), 1.7, 1.7, steel); q.beam((xat(h0), y, h0), (-xat(h1), y, h1), 1.7, 1.7, steel)
            else:                                      # portal tower
                for h, d in ((z - 6, 5.0), (z + (top - z) * .52, 4.2), (top - 3, 4.6)):
                    q.beam((-xat(h), y, h), (xat(h), y, h), 3.0, d, steel)
                    for s in (-1, 1): q.beam((s * xat(h), y, h - d * 1.5), (s * (xat(h) - d * 1.5), y, h), 2.8, 2.2, steel)
        else:                                          # cable-stayed pylons
            wide = hw + 2.6; tat = b["id"] == "tatara"; join = z + (top - z) * (.42 if tat else .55)
            for s in (-1, 1):
                q.box((s * wide * .8, y, -5), (13, 17, 22), conc, taper=.95)
                leg(q, (s * wide * .78, y, 5.8), (s * wide, y, z - 1), 4.4, 6.6, 4.4, 6.2); leg(q, (s * wide, y, z - 1), (s * 2.5, y, join), 4.4, 6.2, 3.4, 5.6)
                if tat:                                # twin blades with a slit, like hands pressed together
                    leg(q, (s * 2.5, y, join), (s * 2.1, y, top), 3.4, 5.6, 2.2, 4.4)
                q.ball((s * 1.8, y, top + .6), .5, red, 6)
            if tat:
                for h in (join + 8, (join + top) / 2, top - 3): q.beam((-2, y, h), (2, y, h), 3, 5, steel)
            else: leg(q, (0, y, join - 3), (0, y, top), 7.6, 5.4, 4.6, 4.2)
            q.beam((-wide, y, z - 6), (wide, y, z - 6), 5, 4.4, steel)
    # ---- cables
    if kind == "suspension":
        cx = (hw + (2.2 if W > 25 else 1.7)) if not low else hw + 1.6; T0, T1 = towers; mid = (T0 + T1) / 2; r = .38 if W > 25 else .26
        zl = rd(mid) + 3.2; half = (T1 - T0) / 2; zt = top + 1.2
        def cz(y):
            if T0 <= y <= T1: return zl + (zt - zl) * ((y - mid) / half) ** 2
            e, t = (A, T0) if y < T0 else (E, T1); f = (y - e) / (t - e); ze = rd(e) + 1.0
            return ze + (zt - ze) * f - 4 * (.055 if abs(t - e) > 200 else .035) * abs(t - e) * f * (1 - f)
        step = 14.0 if W > 25 else 11.0; ny = int((E - A) / step); yh = np.linspace(A, E, ny + 1)
        for s in (-1, 1):
            grp = {}
            for y0, y1 in zip(yh, yh[1:]): grp.setdefault(int((y0 - A) / SEG), []).append((y0, y1))
            for rs in grp.values():
                yy = [r_[0] for r_ in rs] + [rs[-1][1]]; yy = sorted(set(yy + [t for t in towers if yy[0] < t < yy[-1]]))
                P(yy[0] + .01, "cable").tube([(s * cx, y, cz(y)) for y in yy], r, cable, n=8, caps=False)
            for y in yh[1:-1]:
                zb = rd(y) - (1.2 if W > 25 or low else .8)
                if min(abs(y - t) for t in towers) < 6 or cz(y) - zb < 1 or ridden_at(s * cx, y, y, rd(y), 2.6): continue
                P(y, "cable").tube([(s * cx, y, zb), (s * cx, y, cz(y))], .055, cable, n=4, caps=False)
                P(y, "cable").box((s * cx, y, cz(y)), (r * 2.6, .7, r * 2.6), steel)
                P(y).box((s * (cx + hw) / 2, y, zb - .1), (abs(cx - hw) + .7, .5, .5), steel)
        for y, s in ((A, -1), (E, 1)):                 # anchorages
            z = rd(y); q = P(y, "tower")
            if low:                                    # the bicycle deck leaves through a slot in the anchorage
                zb = zc(y) - 1.5; q.box((0, y + s * 22, zb / 2 - 7), (W + 14, 44, zb + 14), conc)
                for x in (-1, 1):
                    if not any(ridden_at(x * w_, min(y, y + s * 8), max(y, y + s * 8), zc(y), 3) for w_ in range(6, int(hw) + 8, 2)): q.box((x * (hw + 10) / 2, y + s * 4, zb + (z - 1 - zb) / 2), (hw + 4, 8, z - 1 - zb), conc)
            else: q.box((0, y + s * 22, z / 2 - 9), (W + 14, 44, z + 9), conc, taper=.93)
            for x in (-cx, cx):
                if not ridden_at(x, min(y, y + s * 20), max(y, y + s * 20), zc(y), 4.0): q.beam((x, y - s * 3, z + 1), (x, y + s * 20, z - 7.5), 5, 5, conc)
                elif not ridden_at(x + math.copysign(1.6, x), min(y, y + s * 20), max(y, y + s * 20), zc(y), 2.6): q.beam((x + math.copysign(1.3, x), y - s * 3, z + 1), (x + math.copysign(1.3, x), y + s * 20, z - 7.5), 2.4, 5, conc)
    if kind == "cable-stayed":
        nc = 21 if b["id"] == "tatara" else 14; px = abs(cyc) - 2.5
        for y, sm, mm in ((towers[0], b["spans"][0], b["spans"][1]), (towers[1], b["spans"][2], b["spans"][1])):
            for d in (-1, 1):
                ln = mm / 2 if (d > 0) == (y == towers[0]) else sm
                for k in range(nc):
                    f = (k + 1) / nc; yd = y + d * (ln * (.06 + .925 * f)); zt = top - 6 - (1 - f) * (top - rd(y)) * (.42 if b["id"] == "tatara" else .36)
                    for s in (-1, 1): P(min(max(yd, A), E - 1), "cable").tube([(s * px, yd, rd(yd)), (s * 1.6, y + d * 2, zt)], .1, cable, n=5, caps=False); P(yd).box((s * px, yd, rd(yd) + .45), (.4, 1.0, .9), steel)
        for y, s in ((A, -1), (E, 1)): z = rd(y); P(y, "tower").box((0, y + s * 4, (z - 4) / 2 - 4), (W * .7, 8, z + 4), conc)
        if b["id"] == "tatara":
            for y in (A + 50, A + 150, E - 60, E - 160): P(y, "tower").box((0, y, (rd(y) - 4) / 2 - 12), (W * .55, 4, rd(y) + 20), conc)
    if kind == "arch":
        spring, crown = 6.0, top; h = b["spans"][0] / 2; rx = abs(cyc) - 2.2; zr = lambda y: spring + (crown - spring) * (1 - (y / h) ** 2)
        yy = np.linspace(A, E, 29)
        for s in (-1, 1):
            for y0, y1 in zip(yy, yy[1:]): P(y0 + .01, "arch").beam((s * rx, y0, zr(y0)), (s * rx, y1, zr(y1)), 1.5, 4.2, steel, caps=False)
            for y in np.arange(A + 12.4, E - 5, 12.4):
                z = rd(y)
                if zr(y) > z + 3: P(y, "arch").tube([(s * rx, y, z - .5), (s * rx, y, zr(y))], .12, cable, n=6, caps=False)
                elif zr(y) < z - 3: P(y, "arch").beam((s * rx, y, zr(y)), (s * rx, y, z - 1.5), .9, .9, steel)
            for y in (A, E): P(y, "tower").box((s * rx, y, 1), (7, 11, 14), conc)
        for y in yy[1:-1]:
            if zr(y) > rd(y) + 7 or zr(y) < rd(y) - 4: P(y, "arch").beam((-rx, y, zr(y)), (rx, y, zr(y)), 1.2, 1.6, steel)
        for y, s in ((A - 2, -1), (E + 2, 1)): P(y, "tower").box((0, y + s * 3, rd(y) / 2 - 5), (W * .8, 6, rd(y) + 5), conc)
    if kind == "girder":
        for i, y in enumerate(piers):
            z = rd(y) - (5.8 if 0 < i < len(piers) - 1 else 3.6); q = P(y, "tower"); q.box((0, y, (z - 20) / 2 - .1), (7.5, 4.2, z + 20), conc); q.box((0, y, z - .8), (9, 4.6, 1.6), conc); q.box((0, y, -8), (12, 9, 20), conc)
    for (g, k), q in parts.items(): q.obj(f"{b['id']}_{g}_{k}", fix=(g != "x"))
    export("bridge_" + b["id"])

if __name__ == "__main__":
    want = sys.argv[1:]
    for b in BRIDGES:
        if not want or b["id"] in want: build(b)
