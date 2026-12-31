"""The cargo bike: a long electric box bike with a child on the bench in front, facing forward.
Wheels of 26 inches behind and 20 in front are usual for the type; wheelbase, box and tube runs are estimates from general knowledge. No maker's name or lettering.
Same nodes as bikes.py, plus 'fork' (pivot on its own steering axis) > wheelF: the bars turn on a column behind the box and a rod beneath it turns the wheel."""
from lib import *
from bikes import curve, passenger, wheel
S, C = math.sin, math.cos
R, RF, REAR, FRONT, SEAT, CRANK = .335, .255, -1.02, 1.02, .93, .17
# the box from the outside, bottom to top: z, half width, back, front
WALL = [(.212, .185, .055, .550), (.222, .205, .040, .575), (.250, .222, .030, .598), (.340, .246, .008, .650), (.450, .268, -.020, .706), (.580, .290, -.052, .748), (.700, .306, -.080, .776)]
# the bench as the child feels it: along the seat, then up the back; (y, z, half width, normal angle)
BENCH = [(.265, .420, .20, 80), (.235, .430, .208, 90), (.13, .427, .21, 90), (.075, .430, .20, 60), (.062, .445, .195, 20), (.040, .56, .20, 14), (.002, .70, .195, 14), (-.030, .82, .18, 14), (-.050, .88, .13, 14)]
def box(q, foam, floor_):
    """Foam tub: thick walls, a round lip, open at the top, a little lower towards the front."""
    tilt = lambda z, y: z - max(0, z - .45) / .25 * (y - .0) * .09
    def ring(z, w, y0, y1, d=0., rc=.10):
        w, y0, y1 = w - d, y0 + d, y1 - d; rc = max(.03, rc - d * .6); o = []
        for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            rr = rc * (1.45 if sy > 0 else .8); cy = y1 - rr if sy > 0 else y0 + rr
            for a in np.linspace(a0, a0 + 90, 7): x, y = sx * (w - rr) + C(math.radians(a)) * rr, cy + S(math.radians(a)) * rr; o.append((x, y, tilt(z, y)))
        return o
    top = WALL[-1]; t = .030; out = [ring(*w) for w in WALL]
    lip = [ring(top[0] + S(a) * .017, *top[1:], d=t / 2 - C(a) * (t / 2 + .004)) for a in np.linspace(0, math.pi, 7)]
    inn = [ring(*w, d=t) for w in WALL[:1:-1]] + [ring(.246, *WALL[2][1:], d=t + .012)]
    q.loft(out + lip + inn, foam, smooth=True, caps=False); q.loft([ring(.212, *WALL[0][1:]), ring(.206, *WALL[0][1:], d=.02)], foam, smooth=True)
    q.loft([ring(.240, *WALL[2][1:], d=t), ring(.247, *WALL[2][1:], d=t + .004)], floor_)
    for z in (.33, .37, .41):                                    # moulded grooves round the outside
        i = next(i for i in range(len(WALL)) if WALL[i + 1][0] >= z); a, b = WALL[i], WALL[i + 1]; f = (z - a[0]) / (b[0] - a[0]); q.tube(ring(z, *[a[j] + (b[j] - a[j]) * f for j in (1, 2, 3)], d=-.001), .0035, floor_, n=5, closed=True)
def build():
    reset(); paint = mat("paint", srgb("#dcdedb"), .32, .1); blk = mat("black", (.03, .03, .033), .45, .3); mat("rubber", (.018, .018, .02), .85); alu = mat("alloy", (.62, .63, .65), .3, .95); chrome = mat("chrome", (.8, .8, .82), .14, 1); black = bpy.data.materials["rubber"]
    saddle = mat("saddle", srgb("#2a2320"), .6); red = mat("reflector", (.8, .02, .02), .25, 0, emit=(.5, .01, .01)); lampm = mat("headlamp", (1, .97, .9), .2, 0, emit=(1, .93, .8)); grip = mat("grip", srgb("#5a3a28"), .8)
    foam, floor_, pad, strap = mat("box_foam", srgb("#34373b"), .92), mat("box_floor", srgb("#1d1f22"), .9), mat("seat_pad", srgb("#b9a283"), .9), mat("seat_strap", srgb("#1b1c1f"), .75)
    rear, front, bb = Vector((0, REAR, R)), Vector((0, FRONT, RF)), Vector((0, -.57, .30)); sa = math.radians(71); sd = Vector((0, -C(sa), S(sa))); st = bb + sd * ((SEAT - bb.z) / S(sa)); clamp = st - sd * .16
    ha = math.radians(70); hd = Vector((0, -C(ha), S(ha))); fwd = Vector((0, S(ha), C(ha))); col = Vector((0, -.045, .27)); crown = front - fwd * .04 + hd * (RF + .075); hb = crown + hd * .018; ht = hb + hd * .115
    fr = B(); T = lambda a, b, r, m=paint, n=12, r2=None: fr.tube([a, a.lerp(b, .5), b], [r, (r + (r2 or r)) / 2, r2 or r], m, n=n)
    # frame: one long low beam from the cranks, under the box and up to the front head tube
    fr.tube(curve([bb, Vector((0, -.32, .262)), Vector((0, -.06, .205)), Vector((0, .20, .172)), Vector((0, .50, .172)), Vector((0, .655, .222)), Vector((0, .722, .36)), Vector((0, .775, .49)), hb + hd * .05]), .0265, paint, n=14)
    for s in (-1, 1): fr.tube(curve([(s * .02, -.10, .205), (s * .15, .02, .192), (s * .16, .42, .192), (s * .02, .60, .200)], 5), .013, paint, n=8)            # cradle for the box
    T(hb - hd * .012, ht + hd * .012, .025); T(col, col + hd * .40, .0245); T(bb, clamp, .0195); T(clamp, st - sd * .035, .0145, alu); fr.tube([clamp - sd * .014, clamp + sd * .014], .026, blk)
    fr.tube(curve([col + hd * .30, Vector((0, -.27, .455)), Vector((0, -.45, .43)), bb + sd * .15]), .0205, paint, n=12)
    for s in (-1, 1):
        a = Vector((s * .068, rear.y, rear.z)); T(Vector((s * .035, bb.y - .03, bb.z)), a, .013, r2=.010, n=8); T(clamp + Vector((s * .018, 0, -.05)), a, .010, r2=.008, n=8); fr.box(a, (.009, .05, .055), alu)
    # saddle
    L, wd = .26, .10; rings = []
    for q_, w_, h_, z_ in ((-.5, .55, .02, .012), (-.42, .95, .045, .016), (-.25, 1, .05, .012), (0, .6, .042, 0), (.25, .3, .034, 0), (.44, .24, .028, -.004), (.5, .12, .012, -.012)): rings.append([(C(a) * wd * w_, st.y + .02 + q_ * L, st.z + z_ - .012 + (S(a) * h_ * (.5 if S(a) > 0 else .75))) for a in np.linspace(0, math.tau, 13)[:-1]])
    fr.loft(rings, saddle, smooth=True)
    for s in (-1, 1): fr.tube([(s * .02, st.y - .07, st.z - .03), (s * .02, st.y + .10, st.z - .03)], .0035, chrome, n=6)
    # motor at the cranks, battery behind the seat tube, enclosed drive
    fr.lathe([(0, -.064), (.072, -.056), (.088, -.02), (.088, .03), (.064, .050), (0, .053)], blk, at=bb + Vector((0, .014, .008)), axis="X", n=22)
    fr.beam(Vector((0, -.215, .315)), Vector((0, -.445, .352)), .078, .092, blk); fr.box((.040, -.33, .334), (.003, .06, .02), alu)
    o = [(C(t), S(t)) for t in np.linspace(math.pi / 2, 3 * math.pi / 2, 9)]; o2 = [(C(t), S(t)) for t in np.linspace(-math.pi / 2, math.pi / 2, 11)]; case = [(rear.y + a * .058, rear.z + b * .058) for a, b in o] + [(bb.y + a * .088, bb.z + b * .088) for a, b in o2]
    fr.loft([[(.053, *q) for q in case], [(.071, *q) for q in case]], blk)
    def fender(B_, c, r, a0, a1, w):
        rs = []
        for a in np.linspace(math.radians(a0), math.radians(a1), 17): u = Vector((0, C(a), S(a))); rs.append([Vector(c) + u * (r + .016 + h) + Vector((x, 0, 0)) for x, h in ((-w, -.014), (-w * .6, .002), (0, .007), (w * .6, .002), (w, -.014))])
        B_.loft(rs, blk, smooth=True, closed=False, caps=False)
    fender(fr, rear, R, 40, 200, .034); zt = rear.z + R + .075
    for s in (-1, 1):                                            # rear rack
        fr.tube([(s * .06, rear.y + .16, zt), (s * .065, rear.y - .20, zt), (s * .03, rear.y - .24, zt)], .0065, blk, n=6); fr.tube([(s * .072, rear.y, rear.z), (s * .065, rear.y - .09, zt)], .0055, blk, n=6); fr.tube([(s * .072, rear.y, rear.z), (s * .062, rear.y + .13, zt)], .0055, blk, n=6)
    for y in (.13, .04, -.05, -.14): fr.tube([(-.063, rear.y + y, zt), (.063, rear.y + y, zt)], .005, blk, n=6)
    fr.box((0, rear.y - .25, zt - .02), (.08, .015, .04), red); a = math.radians(42); u = Vector((0, C(a), S(a))); o_ = rear + u * (R - .027); fr.tube([o_ + Vector((C(t) * .05, 0, 0)) + u * (S(t) * .055) for t in np.linspace(-.5, math.pi + .5, 14)], .009, blk, n=8); fr.box(o_ + Vector((.054, 0, 0)), (.022, .03, .06), blk, rx=a - math.pi / 2)
    fr.tube(curve([(-.12, .02, .172), (-.165, .10, .150), (-.17, .34, .140), (-.17, .40, .150)], 4), .011, blk, n=8); fr.tube(curve([(.12, .02, .172), (.165, .10, .150), (.17, .34, .140), (.17, .40, .150)], 4), .011, blk, n=8); fr.tube([(-.125, .02, .172), (.125, .02, .172)], .011, blk, n=8)    # stand, folded up under the box
    fr.tube([(.045, -.06, .215), (.050, .10, .150), (.050, .55, .150), (.050, .80, .235), (.045, .955, .262)][:4], .006, alu, n=6)                                     # steering rod
    box(fr, foam, floor_)
    # bench against the back wall, facing forward
    sec = lambda y, z, w, d, n: [(C(a) * w * (1 - .0) if abs(C(a)) < .7 else math.copysign(w * (.7 + .3 * (abs(C(a)) - .7) / .3), C(a)), y + n[0] * S(a) * d, z + n[1] * S(a) * d) for a in np.linspace(0, math.tau, 21)[:-1]]
    fr.box((0, .135, .325), (.40, .23, .15), floor_); fr.loft([sec(y, z, w, d, (0, 1)) for y, z, w, d in ((.022, .405, .19, .006), (.032, .408, .205, .020), (.13, .404, .210, .022), (.235, .408, .208, .022), (.262, .404, .20, .016), (.270, .400, .185, .004))], pad, smooth=True)
    fr.loft([sec(y, z, w, d, (.97, .24)) for y, z, w, d in ((.052, .420, .18, .004), (.048, .432, .195, .016), (.020, .56, .200, .019), (-.018, .70, .195, .019), (-.048, .82, .180, .018), (-.060, .865, .150, .013), (-.064, .880, .12, .003))], pad, smooth=True)
    for s in (-1, 1): fr.tube([(s * .10, -.035, .80), (s * .10, -.075, .715), (s * .10, -.09, .70)], .012, strap, n=6, sq=.3); fr.box((s * .10, -.012, .755), (.030, .046, .006), strap, rx=1.33)
    body = smooth(fr.obj("body"), 35)
    # ---- bars on their column
    sg = B(); piv = col + hd * .40; lo = lambda q: Vector(q) - piv; cb = Vector((0, -.175, 1.075)); top = piv + hd * .30
    sg.tube([lo(piv - hd * .01), lo(piv + hd * .012)], .029, blk, n=14); sg.tube([lo(piv), lo(top)], .0175, blk, n=12); sg.tube([lo(top), lo(top).lerp(lo(cb), .5) + Vector((0, 0, .008)), lo(cb)], .0175, blk, n=10)
    h_ = [(.325, -.125, -.004), (.225, -.045, .014), (.150, -.008, .014), (.075, 0, .003)]; hp = [Vector((-x, y, z)) + lo(cb) for x, y, z in h_] + [lo(cb)] + [Vector((x, y, z)) + lo(cb) for x, y, z in h_[::-1]]; sg.tube(curve(hp, 5), .011, blk, n=10); grips = {}
    for s, i, j in ((-1, 0, 1), (1, -1, -2)):
        a, b = hp[i], hp[j]; d_ = (b - a).normalized(); e = a + d_ * .115; sg.tube([a, a.lerp(e, .5), e], [.0165, .0155, .0165], grip, n=14); grips[s] = a.lerp(e, .55); c_ = e + d_ * .02; out = Vector((0, 1, 0)) - d_ * d_.y; out.normalize()
        sg.tube([c_ + Vector((0, 0, -.005)), c_ + out * .045 + Vector((0, 0, -.015)), a + d_ * .02 + out * .052 + Vector((0, 0, -.03))], .005, alu, n=6); sg.tube([c_, c_ + Vector((-s * .08, .06, .0)), lo(top) + Vector((s * .03, .05, .0)), lo(piv) + Vector((s * .02, .032, .03))], .0026, black, n=5)
    sg.ball(hp[-3] + Vector((-.03, 0, .022)), .018, chrome, 6, (1, 1, .75)); sg.box(lo(cb) + Vector((0, .005, .030)), (.075, .05, .012), blk, rx=.3)
    steer = smooth(sg.obj("steer", loc=piv), 35); steer["axis"] = [hd.x, hd.z, -hd.y]
    # ---- fork
    fk = B(); lf = lambda q: Vector(q) - hb
    for s in (-1, 1): a, b = lf(crown) + Vector((s * .042, 0, 0)), lf(front) + Vector((s * .056, 0, 0)); fk.tube([a, a.lerp(b, .5), b], [.0175, .0165, .011], blk, n=10)
    fk.tube([lf(crown) + Vector((-.055, 0, 0)), lf(crown) + Vector((.055, 0, 0))], .019, blk, n=10); fender(fk, lf(front), RF, 15, 150, .034)
    lc = lf(crown) + Vector((0, .055, .045)); fk.lathe([(0, -.03), (.020, -.028), (.030, .0), (.032, .02), (.028, .022)], blk, at=lc, axis="Y", n=14); fk.lathe([(.0275, .022), (.0, .025)], lampm, at=lc, axis="Y", n=14)
    fork = smooth(fk.obj("fork", loc=hb), 35); fork["axis"] = [hd.x, hd.z, -hd.y]
    wf = wheel("wheelF", dict(R=RF, tyre=.0265, spokes=24, kind="cargo"), True, False); wf.parent = fork; wf.location = lf(front); wheel("wheelR", dict(R=R, tyre=.0265, spokes=28, kind="cargo"), True, True).location = rear
    # ---- cranks and pedals
    c = B(); x0 = .078
    for s in (-1, 1): c.beam((s * x0, 0, 0), (s * (x0 + .014), 0, -s * CRANK), .014, .028, blk, up=(1, 0, 0), w2=.012, h2=.022); c.lathe([(0, -.008), (.018, -.008), (.018, .008), (0, .008)], blk, at=(s * (x0 + .002), 0, 0), axis="X", n=12)
    crank = smooth(c.obj("crank", loc=bb), 35)
    for s, nm in ((-1, "pedalL"), (1, "pedalR")): q = B(); q.box((s * .048, 0, 0), (.08, .08, .018), blk); q.box((s * .048, .0425, 0), (.05, .004, .012), mat("orange_reflector", (.9, .35, .02), .3)); q.tube([(0, 0, 0), (s * .048, 0, 0)], .006, chrome, n=6); smooth(q.obj(nm, crank, (s * (x0 + .018), 0, -s * CRANK)), 35)
    empty("hip", st + Vector((0, 0, .075)))
    for s, nm in ((-1, "gripL"), (1, "gripR")): e = empty(nm, grips[s], steer); d_ = (hp[0 if s < 0 else -1] - hp[1 if s < 0 else -2]).normalized(); e["dir"] = [d_.x, d_.z, -d_.y]
    passenger((0, .165, .513), (.092, .375, .617), (.075, .475, .247))
    bake_ao([body], .35, 16, .45, point=True); export("bike_cargo")
