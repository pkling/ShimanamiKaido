"""Four bicycles. Nodes: body, steer (pivot on the steering axis) > wheelF, wheelR, crank > pedalL/pedalR.
Empties: hip, gripL, gripR, bb. Origin: on the ground, mid wheelbase."""
from lib import *
S = math.sin; C = math.cos
BIKES = dict(
 cross=dict(R=.342, tyre=.016, wb=1.045, bbz=.272, bby=-.085, seat=.955, seat_a=73.5, head_a=71, head=.145, bar=(.40, 1.0, .285), reach=.02, spokes=24, crank=.17, paint="#1c6e8c", accent="#f2efe6", kind="cross"),
 ebike=dict(R=.348, tyre=.024, wb=1.10, bbz=.285, bby=-.10, seat=.94, seat_a=72.5, head_a=69.5, head=.165, bar=(.36, 1.07, .31), reach=.05, spokes=28, crank=.17, paint="#3b4249", accent="#d9a441", kind="ebike"),
 mamachari=dict(R=.33, tyre=.0185, wb=1.13, bbz=.27, bby=-.13, seat=.86, seat_a=69, head_a=69, head=.16, bar=(.17, 1.02, .27), reach=.09, spokes=28, crank=.16, paint="#b7413a", accent="#e9e4d8", kind="mamachari"),
 kids=dict(R=.254, tyre=.025, wb=.80, bbz=.225, bby=-.07, seat=.615, seat_a=71, head_a=69, head=.10, bar=(.25, .735, .24), reach=.03, spokes=20, crank=.115, paint="#ff7a1a", accent="#20b2aa", kind="kids"),
)
def build(name, p):
    reset(); k = p["kind"]
    paint = mat("paint", srgb(p["paint"]), .28, .15); acc = mat("accent", srgb(p["accent"]), .35); black = mat("rubber", (.018, .018, .02), .85); blk = mat("black", (.03, .03, .033), .45, .3)
    alu = mat("alloy", (.62, .63, .65), .3, .95); chrome = mat("chrome", (.8, .8, .82), .14, 1); saddle = mat("saddle", srgb("#2a2320") if k != "mamachari" else srgb("#4b2f22"), .6)
    red = mat("reflector", (.8, .02, .02), .25, 0, emit=(.5, .01, .01)); lampm = mat("headlamp", (1, .97, .9), .2, 0, emit=(1, .93, .8)); grip = mat("grip", srgb("#22201f") if k != "mamachari" else srgb("#5a3a28"), .8)
    R, wb, tw = p["R"], p["wb"], p["tyre"]; rear = Vector((0, -wb / 2, R)); front = Vector((0, wb / 2, R)); bb = Vector((0, p["bby"], p["bbz"]))
    sa = math.radians(p["seat_a"]); sd = Vector((0, -C(sa), S(sa))); st = bb + sd * ((p["seat"] - bb.z) / S(sa)); clamp = bb + sd * ((p["seat"] - bb.z) / S(sa) - (.13 if k != "kids" else .09))
    ha = math.radians(p["head_a"]); hd = Vector((0, -C(ha), S(ha))); fwd = Vector((0, S(ha), C(ha)))
    rake = .045 if k != "kids" else .035; crown = front - fwd * rake + hd * (R + tw + (.05 if k != "kids" else .075)); hb = crown + hd * .02; ht = hb + hd * p["head"]
    fr = B(); f = p["bar"]
    tr = .019 if k != "kids" else .018
    T = lambda a, b, r, m=paint, n=12, r2=None: fr.tube([a, a.lerp(b, .5), b], [r, (r + (r2 or r)) / 2, r2 or r], m, n=n)
    T(hb - hd * .012, ht + hd * .012, tr * 1.25)
    if k == "mamachari":                                       # step-through: twin sweeping tubes
        s0 = bb + sd * .30
        fr.tube([hb + hd * .10, hb + hd * .03 + Vector((0, -.09, -.05)), Vector((0, bb.y + .28, bb.z + .13)), Vector((0, bb.y + .12, bb.z + .035)), bb], .021, paint, n=12)
        fr.tube([hb + hd * .15, hb + hd * .10 + Vector((0, -.12, -.09)), Vector((0, bb.y + .27, bb.z + .23)), Vector((0, bb.y + .06, bb.z + .19)), bb + sd * .17], .017, paint, n=12)
        topc = s0
    else:
        topc = clamp - sd * (.05 if k == "cross" else .10); T(ht - hd * .03, topc, tr * .92); T(hb + hd * .02, bb, tr * (1.2 if k != "ebike" else 1.55))
    T(bb, clamp, tr * .95); T(clamp, st - sd * .035, .0145, alu if k != "kids" else blk)
    fr.tube([clamp - sd * .012, clamp + sd * .012], tr * 1.25, blk)
    for s in (-1, 1):
        a = Vector((s * .068, rear.y, rear.z)); T(Vector((s * .035, bb.y - .03, bb.z)), a, .0115, r2=.008, n=8); T(topc + Vector((s * .018, 0, -.012)), a, .009, r2=.0075, n=8)
        fr.box(a, (.008, .045, .05), alu)
    fr.lathe([(.0, -.04), (.024, -.04), (.024, .04), (0, .04)], alu, at=bb, axis="X", n=14)
    # saddle
    L, wd = (.27, .075) if k != "mamachari" else (.25, .105)
    if k == "kids": L, wd = .21, .06
    rings = []
    for q, w_, h_, z_ in ((-.5, .55, .02, .012), (-.42, .95, .045, .016), (-.25, 1, .05, .012), (0, .6, .042, 0), (.25, .3, .034, 0), (.44, .24, .028, -.004), (.5, .12, .012, -.012)):
        rings.append([(C(a) * wd * w_, st.y + .02 + q * L, st.z + z_ - .012 + (S(a) * h_ * (.5 if S(a) > 0 else .75))) for a in np.linspace(0, math.tau, 13)[:-1]])
    fr.loft(rings, saddle, smooth=True)
    for s in (-1, 1): fr.tube([(s * .02, st.y - .07, st.z - .03), (s * .02, st.y + .10, st.z - .03)], .0035, chrome, n=6)
    # drivetrain guard / derailleur / chain
    cr = .085 if k != "kids" else .062; x = .046; rr = .038
    ch = [(x, rear.y + math.sin(t) * -rr, rear.z + math.cos(t) * rr) for t in np.linspace(0, math.pi, 7)] + [(x, bb.y + math.sin(t) * cr, bb.z - math.cos(t) * cr) for t in np.linspace(0, math.pi, 9)]
    if k in ("mamachari", "kids"):
        o = [(math.cos(t), math.sin(t)) for t in np.linspace(math.pi / 2, 3 * math.pi / 2, 9)]; o2 = [(math.cos(t), math.sin(t)) for t in np.linspace(-math.pi / 2, math.pi / 2, 11)]
        ring = [(rear.y + a * .055, rear.z + b * .055) for a, b in o] + [(bb.y + a * (cr + .016), bb.z + b * (cr + .016)) for a, b in o2]
        fr.loft([[(.036, *q) for q in ring], [(.058, *q) for q in ring]], acc if k == "kids" else alu)
    else:
        fr.tube(ch, .005, blk, n=4, closed=True); fr.box((x + .012, rear.y + .01, rear.z - .075), (.014, .03, .09), blk); fr.lathe([(.012, -.004), (.016, 0), (.012, .004)], blk, at=(x, rear.y + .02, rear.z - .115), axis="X", n=8)
    def fender(B_, c, a0, a1, w, m, r0):
        rs = []
        for a in np.linspace(math.radians(a0), math.radians(a1), 15):
            o = Vector((0, C(a), S(a))); rs.append([Vector(c) + o * (r0 + h) + Vector((xx, 0, 0)) for xx, h in ((-w, -.014), (-w * .6, .002), (0, .007), (w * .6, .002), (w, -.014))])
        B_.loft(rs, m, smooth=True, closed=False, caps=False)
    if k in ("mamachari", "ebike"):
        fender(fr, rear, 50, 205, .028 if k == "mamachari" else .033, alu if k == "mamachari" else blk, R + tw + .012)
        zt = rear.z + R + tw + .06                              # rear rack
        for s in (-1, 1): fr.tube([(s * .055, rear.y + .13, zt), (s * .06, rear.y - .2, zt), (s * .03, rear.y - .24, zt)], .006, chrome if k == "mamachari" else blk, n=6); fr.tube([(s * .07, rear.y, rear.z), (s * .06, rear.y - .09, zt)], .005, chrome if k == "mamachari" else blk, n=6)
        for y in (.1, .02, -.06, -.14): fr.tube([(-.058, rear.y + y, zt), (.058, rear.y + y, zt)], .0045, chrome if k == "mamachari" else blk, n=6)
        fr.box((0, rear.y - .25, zt - .02), (.07, .015, .04), red)
        fr.tube([(-.05, bb.y - .06, bb.z), (-.13, bb.y - .2, .02)] if k == "ebike" else [(-.06, rear.y - .01, rear.z), (-.11, rear.y - .05, rear.z - .15), (-.13, rear.y - .22, .22)], .008, blk if k == "ebike" else chrome, n=6)
    else:
        fr.lathe([(0, -.006), (.022, -.004), (.022, .006), (0, .008)], red, at=clamp + sd * .05 + Vector((0, -.03, 0)), axis="Y", n=12)
    if k == "ebike":                                           # down-tube battery and mid motor
        d = (hb + hd * .02 - bb); u = d.normalized(); nrm = Vector((0, -u.z, u.y)); a = bb + u * .14 + nrm * .052; fr.beam(a, a + u * .36, .062, .085, blk, up=nrm); fr.beam(a + u * .02 + nrm * .001, a + u * .10, .064, .05, acc, up=nrm)
        fr.lathe([(0, -.062), (.07, -.055), (.082, -.02), (.082, .03), (.06, .052), (0, .055)], blk, at=bb + Vector((0, .012, .012)), axis="X", n=20)
    if k == "cross":
        for tb, t in ((.5, 0),): 
            m_ = (hb + hd * .02).lerp(bb, .52); u = (hb - bb).normalized(); nrm = Vector((0, -u.z, u.y)); c = m_ + nrm * .062
            fr.tube([c - u * .10, c + u * .055, c + u * .075, c + u * .10], [.036, .036, .02, .018], acc, n=14)
    if k == "kids":                                            # flag on a whippy pole, frame pad
        fr.tube([(-.06, rear.y - .02, rear.z), (-.07, rear.y - .10, .85), (-.075, rear.y - .17, 1.45)], .003, acc, n=5); fr.add([(-.075, rear.y - .17, 1.45), (-.075, rear.y - .15, 1.29), (-.085, rear.y - .40, 1.36)], [(0, 1, 2), (2, 1, 0)], paint)
        m0 = ht - hd * .03; fr.tube([m0.lerp(topc, .25), m0.lerp(topc, .75)], .03, acc, n=12)
    body = smooth(fr.obj("body"), 35)
    # ---- steering assembly, pivot on the axis at the crown
    piv = hb; sg = B(); lo = lambda q: Vector(q) - piv
    susp = k == "kids"
    for s in (-1, 1):
        a, b = lo(crown) + Vector((s * (.045 if susp else .035), 0, 0)), lo(front) + Vector((s * .052, 0, 0))
        if susp: m_ = a.lerp(b, .5); sg.tube([a, m_], .0125, chrome, n=10); sg.tube([m_ - (b - a) * .06, b], .018, paint, n=10)
        else: sg.tube([a, a.lerp(b, .6), b], [.0145, .0125, .008], paint if k != "ebike" else blk, n=10)
    sg.tube([lo(crown) + Vector((-.05, 0, 0)), lo(crown) + Vector((.05, 0, 0))], .018, paint if k != "ebike" else blk, n=10)
    by, bz, bw = f; stem = lo(ht) + hd * .03; clampb = Vector((0, by - (0 if k != "mamachari" else -.09), bz)) - piv
    sg.tube([lo(ht), stem], .02, blk, n=12); sg.tube([stem, clampb], .0155, alu if k in ("mamachari",) else blk, n=10)
    if k == "mamachari": pts = [(-1, -.04, -.01), (-.93, .03, 0), (-.6, .13, .015), (-.25, .10, .02), (0, 0, 0), (.25, .10, .02), (.6, .13, .015), (.93, .03, 0), (1, -.04, -.01)]; hp = [Vector((a * bw, b - (.0), c_)) + clampb + Vector((0, 0, 0)) for a, b, c_ in pts]
    else: hp = [Vector((a * bw, -abs(a) ** 2 * p["reach"], (.025 if k == "kids" else .012) * abs(a))) + clampb for a in np.linspace(-1, 1, 9)]
    if k == "mamachari": hp = [Vector((s * bw * q, y_, z_)) + clampb for s, q, y_, z_ in ((-1, 1, -.20, -.005), (-1, .96, -.08, .0), (-1, .70, .015, .012), (-1, .3, .02, .012), (1, 0, 0, 0), (1, .3, .02, .012), (1, .70, .015, .012), (1, .96, -.08, 0), (1, 1, -.20, -.005))]
    sg.tube(hp, .011, alu if k == "mamachari" else blk, n=10)
    grips = {}
    for s, i, j in ((-1, 0, 1), (1, -1, -2)):
        a, b = hp[i], hp[j]; e = a + (b - a).normalized() * .115; sg.tube([a, a.lerp(e, .5), e], [.0165, .0155, .0165], grip, n=10); grips[s] = (a.lerp(e, .55))
        d_ = (e - a).normalized(); c_ = e + d_ * .02; sg.tube([c_ + Vector((0, .01, -.005)), c_ + Vector((0, .055, -.015)), a + d_ * .02 + Vector((0, .06, -.03))], .005, alu, n=6)   # brake lever
        cable = [c_, c_ + Vector((-s * .08, .09, .0)), lo(ht) + Vector((s * .02, .07, .02)), lo(hb) + Vector((s * .012, .03, 0))]; sg.tube(cable, .0024, black, n=5)
    bell = hp[-3] if k != "mamachari" else hp[-3]; sg.ball(bell + Vector((-.03, 0, .022)), .017, chrome, 6, (1, 1, .75))
    if k in ("mamachari", "ebike"):
        fender(sg, lo(front), 20, 165, .028 if k == "mamachari" else .033, alu if k == "mamachari" else blk, R + tw + .012)
    lc = lo(ht) + Vector((0, .055, -.05 if k != "mamachari" else -.13)); 
    if k == "mamachari": lc = lo(front) + Vector((.0, .10, R + .035))
    sg.lathe([(0, -.03), (.018, -.028), (.026, .0), (.028, .02), (.024, .022)], blk, at=lc, axis="Y", n=14); sg.lathe([(.0235, .022), (.0, .024)], lampm, at=lc, axis="Y", n=14)
    if k == "ebike": sg.box(clampb + Vector((0, .005, .035)), (.075, .05, .012), blk)
    if k == "mamachari":                                       # wire basket
        cy = lo(ht).y + .19; z0 = lo(ht).z - .10; h = .25; bw0, bd0, bw1, bd1 = .15, .10, .19, .145; loop = lambda z_, t, r: sg.tube([((bw0 + (bw1 - bw0) * t) * a, cy + .02 * t + (bd0 + (bd1 - bd0) * t) * b, z_) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], r, chrome, n=5, closed=True)
        for t in (0, .33, .66): loop(z0 + h * t, t, .0022)
        loop(z0 + h, 1, .006)
        for t in np.linspace(-1, 1, 11):
            for s in (-1, 1): sg.tube([(t * bw0, cy + s * bd0, z0), (t * bw1, cy + .02 + s * bd1, z0 + h)], .0016, chrome, n=4, caps=False)
            sg.tube([(t * bw0, cy - bd0, z0), (t * bw0, cy + bd0, z0)], .0016, chrome, n=4, caps=False)
        for t in np.linspace(-1, 1, 8):
            for s in (-1, 1): sg.tube([(s * bw0, cy + t * bd0, z0), (s * bw1, cy + .02 + t * bd1, z0 + h)], .0016, chrome, n=4, caps=False)
        sg.tube([lo(front) + Vector((.07, 0, 0)), (.07, cy, z0)], .005, chrome, n=6); sg.tube([lo(front) + Vector((-.07, 0, 0)), (-.07, cy, z0)], .005, chrome, n=6)
    steer = smooth(sg.obj("steer", loc=piv), 35)
    steer["axis"] = [hd.x, hd.z, -hd.y]
    # ---- wheels
    def wheel(nm, disc, cog):
        w = B(); r0 = R - tw; w.lathe([(r0 - .006 + math.cos(a) * 0 + tw + math.cos(a) * tw, math.sin(a) * tw * 1.02) for a in np.linspace(-math.pi * .82, math.pi * .82, 11)], black, axis="X", n=48)
        if k == "kids":
            for i in range(44): a = i / 44 * math.tau; w.box((((i % 3) - 1) * tw * .6, C(a) * (R - .003), S(a) * (R - .003)), (tw * .55, .016, .012), black, rx=a - math.pi / 2)
        rim = alu if k in ("mamachari", "cross") else blk; w.lathe([(r0 - .004, -tw * .7), (r0 + .002, -tw * .75), (r0 - .012, -.011), (r0 - .026, 0), (r0 - .012, .011), (r0 + .002, tw * .75), (r0 - .004, tw * .7)], rim, axis="X", n=48)
        w.lathe([(.0, -.05), (.012, -.05), (.012, -.034), (.025, -.032), (.025, -.028), (.015, -.024), (.015, .024), (.025, .028), (.025, .032), (.012, .034), (.012, .05), (0, .05)], alu, axis="X", n=14)
        for i in range(p["spokes"]):
            s = 1 if i % 2 else -1; a = i / p["spokes"] * math.tau; o = a + (1.15 if (i // 2) % 2 else -1.15); w.tube([(s * .03, C(o) * .023, S(o) * .023), (0, C(a) * (r0 - .02), S(a) * (r0 - .02))], .0011, chrome, n=3, caps=False, smooth=False)
        w.box((0, C(.4) * (r0 - .1), S(.4) * (r0 - .1)), (.008, .03, .06), mat("orange_reflector", (.9, .35, .02), .3))
        if disc: w.lathe([(.05, -.043), (.08, -.043), (.08, -.0445), (.05, -.0445), (.05, -.043)], chrome, axis="X", n=28); [w.beam((-.0435, 0, 0), (-.0435, C(a) * .055, S(a) * .055), .008, .002, blk) for a in np.linspace(0, math.tau, 6)[:-1]]
        if cog: [w.lathe([(.02, .036 + i * .004), (.045 - i * .0045, .036 + i * .004), (.045 - i * .0045, .038 + i * .004), (.02, .038 + i * .004)], alu, axis="X", n=20) for i in range(4 if k in ("cross", "ebike") else 1)]
        return smooth(w.obj(nm), 35)
    wf = wheel("wheelF", k in ("cross", "ebike", "kids"), False); wf.parent = steer; wf.location = lo(front); wr = wheel("wheelR", k in ("cross", "ebike", "kids"), True); wr.location = rear
    # ---- cranks & pedals
    c = B(); cl = p["crank"]
    if k in ("cross", "ebike"):
        c.lathe([(cr - .018, .044), (cr, .044), (cr, .048), (cr - .018, .048), (cr - .018, .044)], blk if k == "ebike" else alu, axis="X", n=36)
        for a in np.linspace(0, math.tau, 6)[:-1]: c.beam((.047, 0, 0), (.047, C(a) * cr * .9, S(a) * cr * .9), .016, .005, blk)
    for s in (-1, 1): c.beam((s * .062, 0, 0), (s * .078, 0, -s * cl), .014, .026, alu, up=(1, 0, 0), w2=.012, h2=.02); c.lathe([(0, -.008), (.017, -.008), (.017, .008), (0, .008)], blk, at=(s * .064, 0, 0), axis="X", n=12)
    crank = smooth(c.obj("crank", loc=bb), 35)
    for s, nm in ((-1, "pedalL"), (1, "pedalR")):
        q = B(); w_ = .045 if k != "kids" else .036; q.box((s * w_, 0, 0), (w_ * 1.7, .075 if k != "kids" else .062, .018), blk); q.box((s * w_, .04 if k != "kids" else .032, 0), (.05, .004, .012), mat("orange_reflector", (.9, .35, .02), .3)); q.tube([(0, 0, 0), (s * w_, 0, 0)], .006, chrome, n=6)
        smooth(q.obj(nm, crank, (s * .08, 0, -s * cl)), 35)
    empty("hip", st + Vector((0, .0, .075 if k != "kids" else .05))); empty("gripL", grips[-1], steer); empty("gripR", grips[1], steer)
    ob = [o for o in bpy.data.objects if o.type == "MESH"]; bake_ao([body], .35, 16, .45); export("bike_" + name)
if __name__ == "__main__":
    for n in (sys.argv[1:] or BIKES): build(n, BIKES[n])
