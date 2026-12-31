"""The bicycles (the box bike is in cargo.py). Nodes: body, steer (pivot on the steering axis) > wheelF, wheelR, crank > pedalL/pedalR.
Empties: hip, gripL, gripR; where a child rides along also seat2, hold2L/R, foot2L/R. Origin: on the ground, mid wheelbase.
R is the rolling radius: axle height, and the outside of the tyre. Nothing on a wheel may reach further, or it sinks into the road."""
from lib import *
S = math.sin; C = math.cos
BIKES = dict(
 cross=dict(R=.342, tyre=.016, wb=1.045, bbz=.272, bby=-.085, seat=.955, seat_a=73.5, head_a=71, head=.145, bar=(.40, 1.0, .285), reach=.02, spokes=24, crank=.17, paint="#1c6e8c", accent="#f2efe6", kind="cross"),
 ebike=dict(R=.348, tyre=.024, wb=1.10, bbz=.285, bby=-.10, seat=.94, seat_a=72.5, head_a=69.5, head=.165, bar=(.36, 1.07, .31), reach=.05, spokes=28, crank=.17, paint="#3b4249", accent="#d9a441", kind="ebike"),
 mamachari=dict(R=.33, tyre=.0205, wb=1.17, bbz=.27, bby=-.13, seat=.86, seat_a=69, head_a=69, head=.16, bar=(.17, 1.02, .27), reach=.09, spokes=28, crank=.16, paint="#b7413a", accent="#e9e4d8", kind="mamachari"),
 kids=dict(R=.254, tyre=.025, wb=.80, bbz=.225, bby=-.07, seat=.615, seat_a=71, head_a=69, head=.10, bar=(.25, .735, .24), reach=.03, spokes=20, crank=.115, paint="#ff5fa2", accent="#ffe1ec", kind="kids"),
)
def curve(pts, n=6):
    """Catmull-Rom through the points, for tubes that sweep instead of kink."""
    P = [Vector(q) for q in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; o = []
    for i in range(1, len(P) - 2):
        a, b, c, d = P[i - 1:i + 3]
        for t in np.linspace(0, 1, n, endpoint=False): o.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return o + [P[-2]]
def child_seat(y0, z0):
    """Rear child seat in the style sold for mamachari: deep moulded tub, winged headrest, leg shields, harness, grab bar.
    y0: front lip of the seat, z0: top of the rack. A generic design, not any maker's product."""
    shell = mat("seat_shell", srgb("#2f3136"), .5); pad = mat("seat_pad", srgb("#b9a283"), .9); pad2 = mat("seat_pad_dark", srgb("#6d5a47"), .9); strap = mat("seat_strap", srgb("#1b1c1f"), .75); clip = mat("seat_clip", srgb("#d9583b"), .45)
    # path of the tub: along the seat, round the corner, up the back; (y, z, half width, wing height, normal angle)
    path = [(y0 + .012, z0 + .062, .118, .035, 80), (y0 - .02, z0 + .058, .135, .075, 88), (y0 - .10, z0 + .048, .145, .125, 90), (y0 - .19, z0 + .045, .148, .15, 84), (y0 - .245, z0 + .062, .146, .16, 55), (y0 - .275, z0 + .115, .143, .155, 20), (y0 - .295, z0 + .20, .146, .145, 10), (y0 - .315, z0 + .30, .152, .135, 9), (y0 - .332, z0 + .385, .140, .12, 8), (y0 - .343, z0 + .44, .128, .125, 7), (y0 - .356, z0 + .51, .136, .165, 6), (y0 - .368, z0 + .59, .134, .165, 5), (y0 - .374, z0 + .645, .112, .12, 2), (y0 - .37, z0 + .675, .07, .05, -12)]
    def sheet(sel, inset, depth, m, trim=1.0, th=.011, off=.0):
        q = B(); rs = []
        for y, z, w, h, a in path[sel]:
            n = Vector((0, C(math.radians(a)), S(math.radians(a)))); c = Vector((0, y, z)) + n * off; w = w - inset; h = h * trim
            rs.append([c + n * (h * u) + Vector((x * w, 0, 0)) for x, u in ((-1.07, 1), (-1.05, .72), (-1.0, .38), (-.95, .13), (-.78, .02), (-.42, -.01), (0, -.015), (.42, -.01), (.78, .02), (.95, .13), (1.0, .38), (1.05, .72), (1.07, 1))])
        q.loft(rs, m, smooth=True, closed=False, caps=False); o = q.obj("seat_" + m.name); modify(o, "SUBSURF", levels=1, render_levels=1); modify(o, "SOLIDIFY", thickness=th, offset=0); modify(o, "BEVEL", width=.003, segments=1, limit_method="ANGLE", angle_limit=1.0) if m is shell else None
        return smooth(o, 50)
    ob = [sheet(slice(0, 14), 0, 0, shell, th=.012), sheet(slice(1, 9), .012, 0, pad, .62, .016, .014), sheet(slice(9, 13), .012, 0, pad2, .74, .018, .014)]
    q = B()
    for s in (-1, 1):                                            # leg shields and foot cups, outside the wheel
        rs = []
        for y, z, d in ((y0 - .055, z0 + .05, .085), (y0 - .035, z0 - .03, .085), (y0 - .01, z0 - .12, .08), (y0 + .01, z0 - .20, .085), (y0 + .015, z0 - .262, .105)):
            x0, x1 = .088, .178; rs.append([(s * x, yy, z) for x, yy in ((x1 - .006, y + d * .62), (x1, y + d * .2), (x1, y - d * .55), (x1 - .02, y - d * .72), (x0 + .02, y - d * .72), (x0, y - d * .55), (x0, y + d * .2), (x0 + .004, y + d * .62))])
        q.loft(rs, shell, smooth=True, closed=False, caps=False)
        q.box((s * .133, y0 + .012, z0 - .262), (.092, .155, .014), shell); q.box((s * .133, y0 + .082, z0 - .247), (.092, .012, .036), shell)
        q.box((s * .133, y0 + .045, z0 - .205), (.094, .022, .004), strap, rx=.5)                         # foot strap
    ob.append(modify(smooth(q.obj("seat_legs"), 50), "SOLIDIFY", thickness=.006, offset=0))
    q = B(); n0 = z0 + .10
    q.tube(curve([(-.142, y0 - .10, z0 + .17), (-.135, y0 - .02, z0 + .215), (-.07, y0 + .03, z0 + .235), (.07, y0 + .03, z0 + .235), (.135, y0 - .02, z0 + .215), (.142, y0 - .10, z0 + .17)], 5), .0125, strap, n=8)     # grab bar
    for s in (-1, 1):                                            # five-point harness lying on the pad
        q.tube(curve([(s * .038, y0 - .305, z0 + .375), (s * .045, y0 - .272, z0 + .30), (s * .04, y0 - .240, z0 + .20), (s * .018, y0 - .205, z0 + .125)], 4), .013, strap, n=6, sq=.22)
        q.tube(curve([(s * .125, y0 - .20, z0 + .085), (s * .07, y0 - .185, z0 + .10), (s * .018, y0 - .20, z0 + .118)], 3), .012, strap, n=6, sq=.25)
        q.box((s * .043, y0 - .256, z0 + .262), (.034, .012, .02), clip)
        q.box((s * .06, y0 - .16, z0 + .018), (.02, .26, .036), shell)                                     # feet of the seat on the rack
    q.box((0, y0 - .195, z0 + .117), (.05, .014, .046), clip); q.lathe([(0, .008), (.011, .008), (.012, 0)], strap, at=(0, y0 - .195, z0 + .117), axis="Y", n=12)
    q.box((0, y0 - .383, z0 + .53), (.10, .006, .035), mat("reflector", (.8, .02, .02), .25, 0, emit=(.5, .01, .01)))
    for i, w in enumerate((.15, .165, .165, .15)):                # slots and ribs down the back
        z = z0 + .20 + i * .052; y = y0 - .299 - (z - z0 - .2) * .195; q.box((0, y - .006, z), (w, .008, .016), strap, rx=-.19)
    for s in (-1, 1): q.tube(curve([(s * .105, y0 - .293, z0 + .13), (s * .112, y0 - .327, z0 + .30), (s * .095, y0 - .350, z0 + .43), (s * .10, y0 - .372, z0 + .56)], 4), .008, shell, n=6)
    ob.append(smooth(q.obj("seat_kit"), 45))
    for o in ob:                                                 # wide enough for a six-year-old's hips
        for v in o.data.vertices: v.co.x *= 1.2
    return ob
def passenger(hip, hold, foot):
    """Where a child sits: hip joints, hands and soles (the right-hand one of each pair)."""
    empty("seat2", hip)
    for s, n in ((-1, "L"), (1, "R")): e = empty("hold2" + n, (s * hold[0], hold[1], hold[2])); e["dir"] = [float(s), 0., 0.]; empty("foot2" + n, (s * foot[0], foot[1], foot[2]))
def wheel(nm, p, disc, cog):
    """One wheel round its own axle. p: R, tyre, spokes, kind."""
    R, tw, k = p["R"], p["tyre"], p["kind"]; black, blk, alu, chrome = (bpy.data.materials[n] for n in ("rubber", "black", "alloy", "chrome"))
    tread = .003 if k == "kids" else 0; rc = R - tread - tw; r0 = rc - tw + .006                      # rc: middle of the tyre, r0: rim
    w = B(); w.lathe([(rc + math.cos(a) * tw, math.sin(a) * tw * 1.02) for a in np.linspace(-math.pi * .82, math.pi * .82, 11)], black, axis="X", n=48)
    if k == "kids":
        for i in range(44): a = i / 44 * math.tau; j = (i % 3) - 1; h = R - .0062 - abs(j) * .005; w.box((j * tw * .6, C(a) * h, S(a) * h), (tw * .55, .016, .012), black, rx=a - math.pi / 2)    # knobs: their outer corners touch R
    rim = alu if k in ("mamachari", "cross") else blk; w.lathe([(r0 - .004, -tw * .7), (r0 + .002, -tw * .75), (r0 - .012, -.011), (r0 - .026, 0), (r0 - .012, .011), (r0 + .002, tw * .75), (r0 - .004, tw * .7)], rim, axis="X", n=48)
    w.lathe([(.0, -.05), (.012, -.05), (.012, -.034), (.025, -.032), (.025, -.028), (.015, -.024), (.015, .024), (.025, .028), (.025, .032), (.012, .034), (.012, .05), (0, .05)], alu, axis="X", n=14)
    for i in range(p["spokes"]):
        s = 1 if i % 2 else -1; a = i / p["spokes"] * math.tau; o = a + (1.15 if (i // 2) % 2 else -1.15); w.tube([(s * .03, C(o) * .023, S(o) * .023), (0, C(a) * (r0 - .02), S(a) * (r0 - .02))], .0011, chrome, n=3, caps=False, smooth=False)
    w.box((0, C(.4) * (r0 - .1), S(.4) * (r0 - .1)), (.008, .03, .06), mat("orange_reflector", (.9, .35, .02), .3))
    if disc: w.lathe([(.05, -.043), (.08, -.043), (.08, -.0445), (.05, -.0445), (.05, -.043)], chrome, axis="X", n=28); [w.beam((-.0435, 0, 0), (-.0435, C(a) * .055, S(a) * .055), .008, .002, blk) for a in np.linspace(0, math.tau, 6)[:-1]]
    if cog: [w.lathe([(.02, .036 + i * .004), (.045 - i * .0045, .036 + i * .004), (.045 - i * .0045, .038 + i * .004), (.02, .038 + i * .004)], alu, axis="X", n=20) for i in range(4 if k in ("cross", "ebike") else 1)]
    return smooth(w.obj(nm), 35)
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
        topc = clamp - sd * .06; low = bb.z + .035
        fr.tube(curve([hb + hd * .075, hb + hd * .02 + Vector((0, -.055, -.055)), Vector((0, bb.y + .40, bb.z + .115)), Vector((0, bb.y + .25, low)), Vector((0, bb.y + .10, low - .022)), bb]), .0265, paint, n=14)
        fr.tube(curve([hb + hd * .135, hb + hd * .095 + Vector((0, -.085, -.075)), Vector((0, bb.y + .345, bb.z + .235)), Vector((0, bb.y + .23, bb.z + .135)), Vector((0, bb.y + .09, bb.z + .125)), bb + sd * .155]), .0155, paint, n=12)
    else:
        topc = clamp - sd * (.05 if k == "cross" else .10); T(ht - hd * .03, topc, tr * .92); T(hb + hd * .02, bb, tr * (1.2 if k != "ebike" else 1.55))
    T(bb, clamp, tr * .95); T(clamp, st - sd * .035, .0145, alu if k != "kids" else blk)
    fr.tube([clamp - sd * .012, clamp + sd * .012], tr * 1.25, blk)
    for s in (-1, 1):
        a = Vector((s * .068, rear.y, rear.z)); T(Vector((s * .035, bb.y - .03, bb.z)), a, .0115, r2=.008, n=8); T(topc + Vector((s * .018, 0, -.012)), a, .009, r2=.0075, n=8)
        fr.box(a, (.008, .045, .05), alu)
    fr.lathe([(.0, -.04), (.024, -.04), (.024, .04), (0, .04)], alu, at=bb, axis="X", n=14)
    # saddle
    L, wd = (.27, .075) if k != "mamachari" else (.25, .118)
    if k == "kids": L, wd = .21, .06
    rings = []
    for q, w_, h_, z_ in ((-.5, .55, .02, .012), (-.42, .95, .045, .016), (-.25, 1, .05, .012), (0, .6, .042, 0), (.25, .3, .034, 0), (.44, .24, .028, -.004), (.5, .12, .012, -.012)):
        rings.append([(C(a) * wd * w_, st.y + .02 + q * L, st.z + z_ - .012 + (S(a) * h_ * (.5 if S(a) > 0 else .75))) for a in np.linspace(0, math.tau, 13)[:-1]])
    fr.loft(rings, saddle, smooth=True)
    for s in (-1, 1): fr.tube([(s * .02, st.y - .07, st.z - .03), (s * .02, st.y + .10, st.z - .03)], .0035, chrome, n=6)
    if k == "mamachari":                                       # sprung saddle
        for s in (-1, 1): fr.tube([(s * .062 + C(t) * .014, st.y - .062 + S(t) * .014, st.z - .072 + .045 * t / (4 * math.tau)) for t in np.linspace(0, 4 * math.tau, 33)], .0028, chrome, n=4); fr.tube([(s * .062, st.y - .062, st.z - .074), (s * .016, st.y + .02, st.z - .064)], .004, chrome, n=5)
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
        fender(fr, rear, 50, 205, .028 if k == "mamachari" else .033, alu if k == "mamachari" else blk, R + .018)
        zt = rear.z + R + tw + .06                              # rear rack
        for s in (-1, 1): fr.tube([(s * .055, rear.y + .13, zt), (s * .06, rear.y - .2, zt), (s * .03, rear.y - .24, zt)], .006, chrome if k == "mamachari" else blk, n=6); fr.tube([(s * .07, rear.y, rear.z), (s * .06, rear.y - .09, zt)], .005, chrome if k == "mamachari" else blk, n=6)
        for y in (.1, .02, -.06, -.14): fr.tube([(-.058, rear.y + y, zt), (.058, rear.y + y, zt)], .0045, chrome if k == "mamachari" else blk, n=6)
        fr.box((0, rear.y - .25, zt - .02), (.07, .015, .04), red)
        if k == "mamachari":
            for s in (-1, 1): fr.tube([(s * .062, rear.y + .02, rear.z), (s * .062, rear.y + .11, zt)], .005, chrome, n=6)
            for s in (-1, 1):                                    # dress guard: cords from mudguard to axle
                for a in np.linspace(math.radians(62), math.radians(150), 13): o = Vector((0, C(a), S(a))); fr.tube([rear + Vector((s * .046, 0, 0)) + o * .05, rear + Vector((s * .031, 0, 0)) + o * (R + .008)], .0011, black, n=3, caps=False)
            fr.tube(curve([(-.075, rear.y - .01, rear.z - .01), (-.095, rear.y - .10, rear.z - .045), (-.105, rear.y - .30, rear.z - .085), (-.075, rear.y - .335, rear.z - .09), (.075, rear.y - .335, rear.z - .09), (.105, rear.y - .30, rear.z - .085), (.095, rear.y - .10, rear.z - .045), (.075, rear.y - .01, rear.z - .01)], 4), .0095, chrome, n=8)    # double-leg stand, folded up behind
            a = math.radians(38); o = rear + Vector((0, C(a), S(a))) * (R - tw); u = Vector((0, C(a), S(a)))            # ring lock on the seat stays
            fr.tube([o + Vector((C(t) * .046, 0, 0)) + u * (S(t) * .05) for t in np.linspace(-.5, math.pi + .5, 14)], .009, blk, n=8); fr.box(o + Vector((.05, 0, 0)), (.022, .03, .06), blk, rx=a - math.pi / 2)
            a = math.radians(205); o = rear + Vector((0, C(a), S(a))) * (R + .018); fr.box(o + Vector((0, .002, -.045)), (.056, .004, .10), black, rx=-.12)
        if k == "ebike": fr.box((-.076, rear.y + .085, rear.z - .012), (.018, .05, .028), blk); fr.tube([(-.086, rear.y + .085, rear.z - .012), (-.092, rear.y - .06, rear.z + .004), (-.094, rear.y - .20, rear.z + .030)], .0075, blk, n=8); fr.box((-.096, rear.y - .205, rear.z + .034), (.022, .034, .014), blk)    # side stand, kicked up along the wheel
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
    if k == "mamachari":
        activate(body); parts = child_seat(rear.y + .07, zt); [o.select_set(True) for o in parts]; body.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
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
    if k == "mamachari": h_ = [(.285, -.150, .004), (.205, -.035, .030), (.165, .008, .036), (.085, .026, .026)]; hp = [Vector(((-1) * x, y, z)) + clampb for x, y, z in h_] + [clampb] + [Vector((x, y, z)) + clampb for x, y, z in h_[::-1]]
    else: hp = [Vector((a * bw, -abs(a) ** 2 * p["reach"], (.025 if k == "kids" else .012) * abs(a))) + clampb for a in np.linspace(-1, 1, 9)]
    sg.tube(curve(hp, 5) if k == "mamachari" else hp, .011, alu if k == "mamachari" else blk, n=10)
    grips = {}
    for s, i, j in ((-1, 0, 1), (1, -1, -2)):
        a, b = hp[i], hp[j]; e = a + (b - a).normalized() * .115; gr_ = .0165 if k != "kids" else .0125; sg.tube([a, a.lerp(e, .5), e], [gr_, gr_ * .94, gr_], grip, n=14); grips[s] = (a.lerp(e, .55))
        d_ = (e - a).normalized(); c_ = e + d_ * .02; out = Vector((0, 1, 0)) - d_ * d_.y; out.normalize(); sg.tube([c_ + Vector((0, 0, -.005)), c_ + out * .045 + Vector((0, 0, -.015)), a + d_ * .02 + out * .052 + Vector((0, 0, -.03))], .005, alu, n=6)   # brake lever
        cable = [c_, c_ + Vector((-s * .08, .09, .0)), lo(ht) + Vector((s * .02, .07, .02)), lo(hb) + Vector((s * .012, .03, 0))]; sg.tube(cable, .0024, black, n=5)
    bell = hp[-3] if k != "mamachari" else hp[-3]; sg.ball(bell + Vector((-.03, 0, .022)), .017, chrome, 6, (1, 1, .75))
    if k in ("mamachari", "ebike"):
        fender(sg, lo(front), 20, 165, .028 if k == "mamachari" else .033, alu if k == "mamachari" else blk, R + .018)
    lc = lo(ht) + Vector((0, .055, -.05 if k != "mamachari" else -.13)); 
    if k == "mamachari": lc = lo(front) + Vector((.062, .035, R * .62))
    sg.lathe([(0, -.03), (.018, -.028), (.026, .0), (.028, .02), (.024, .022)], blk, at=lc, axis="Y", n=14); sg.lathe([(.0235, .022), (.0, .024)], lampm, at=lc, axis="Y", n=14)
    if k == "ebike": sg.box(clampb + Vector((0, .005, .035)), (.075, .05, .012), blk)
    if k == "mamachari":                                       # wire basket
        cy = lo(ht).y + .235; z0 = lo(ht).z - .125; h = .275; bw0, bd0, bw1, bd1 = .165, .115, .215, .165
        def loop(t, r, rc=.035):
            w_, d_ = bw0 + (bw1 - bw0) * t, bd0 + (bd1 - bd0) * t; q = []
            for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)): q += [(sx * (w_ - rc) + C(math.radians(a)) * rc, cy + .025 * t + sy * (d_ - rc) + S(math.radians(a)) * rc, z0 + h * t) for a in np.linspace(a0, a0 + 90, 5)]
            sg.tube(q, r, chrome, n=6, closed=True)
        for t in (0, .2, .4, .6, .8): loop(t, .0026)
        loop(1, .0068)
        for t in np.linspace(-.86, .86, 11):
            for s in (-1, 1): sg.tube([(t * bw0, cy + s * bd0, z0), (t * bw1, cy + .025 + s * bd1, z0 + h)], .002, chrome, n=4, caps=False)
            sg.tube([(t * bw0, cy - bd0, z0), (t * bw0, cy + bd0, z0)], .002, chrome, n=4, caps=False)
        for t in np.linspace(-.82, .82, 8):
            for s in (-1, 1): sg.tube([(s * bw0, cy + t * bd0, z0), (s * bw1, cy + .025 + t * bd1, z0 + h)], .002, chrome, n=4, caps=False)
        for s in (-1, 1): sg.tube(curve([lo(front) + Vector((s * .066, 0, 0)), Vector((s * .085, cy - .05, (z0 + lo(front).z) / 2 + .06)), (s * .09, cy, z0)], 4), .0055, chrome, n=6)
        sg.tube([(-.10, cy + .02, z0 - .004), (.10, cy + .02, z0 - .004)], .006, chrome, n=6); sg.box((0, cy - bd0 - .02, z0 + h * .55), (.09, .05, .05), blk)
        bag = mat("tote", srgb("#d8cbb0"), .92); inn = mat("tote_print", srgb("#4f7a68"), .92); rs = []                      # shopping in a canvas bag
        for z_, w_, d_, x_ in ((.012, .115, .075, 0), (.03, .13, .088, .002), (.12, .135, .092, .006), (.21, .128, .082, .004), (.27, .12, .062, 0), (.295, .113, .05, -.003)):
            rs.append([(x_ - .015 + math.copysign(abs(C(a)) ** .6, C(a)) * w_ + S(a * 5 + z_ * 30) * .004, cy + .01 + math.copysign(abs(S(a)) ** .7, S(a)) * d_ + C(a * 4 - z_ * 25) * .004, z0 + z_) for a in np.linspace(0, math.tau, 25)[:-1]])
        sg.loft(rs[1:3], bag, smooth=True, caps=False); sg.loft(rs[:2], inn, smooth=True); sg.loft(rs[2:], bag, smooth=True, caps=False); sg.loft([rs[-1], [(x * .97, cy + .01 + (y - cy - .01) * .8, z - .02) for x, y, z in rs[-1]]], bag, smooth=True, caps=True)
        for s in (-1, 1): sg.tube(curve([(-.075, cy + .01 + s * .048, z0 + .285), (-.055, cy + .015 + s * .060, z0 + .35), (.03, cy + .02 + s * .066, z0 + .35), (.045, cy + .01 + s * .048, z0 + .285)], 4), .009, bag, n=6, sq=.3)
        leek, lg = mat("leek", srgb("#eef0dc"), .6), mat("leek_top", srgb("#4d7f3a"), .6)
        for i, (x, tl) in enumerate(((.03, .10), (.052, .125), (.04, .07))): sg.tube([(x, cy - .01 + i * .02, z0 + .2), (x + .02, cy - .015 + i * .02, z0 + .37)], .0105, leek, n=8); sg.tube([(x + .02, cy - .015 + i * .02, z0 + .37), (x + .032, cy - .02 + i * .022, z0 + .40 + tl * .5), (x + .06, cy - .05 + i * .035, z0 + .40 + tl)], [.0105, .012, .004], lg, n=7, sq=.5)
    steer = smooth(sg.obj("steer", loc=piv), 35)
    steer["axis"] = [hd.x, hd.z, -hd.y]
    # ---- wheels
    wf = wheel("wheelF", p, k in ("cross", "ebike", "kids"), False); wf.parent = steer; wf.location = lo(front); wr = wheel("wheelR", p, k in ("cross", "ebike", "kids"), True); wr.location = rear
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
    empty("hip", st + Vector((0, .0, .075 if k != "kids" else .05))); 
    for s, nm in ((-1, "gripL"), (1, "gripR")): e = empty(nm, grips[s], steer); d_ = (hp[0 if s < 0 else -1] - hp[1 if s < 0 else -2]).normalized(); e["dir"] = [d_.x, d_.z, -d_.y]    # along the bar, outward
    if k == "mamachari": passenger((0, rear.y - .150, zt + .118), (.052, rear.y + .10, zt + .237), (.158, rear.y + .085, zt - .252))
    ob = [o for o in bpy.data.objects if o.type == "MESH"]; bake_ao([body], .35, 16, .45, point=True); export("bike_" + name)
if __name__ == "__main__":
    import cargo
    for n in (sys.argv[1:] or [*BIKES, "cargo"]): cargo.build() if n == "cargo" else build(n, BIKES[n])
