"""Riders as rigid, overlapping body parts (posed at runtime by two-bone IK). Each limb hangs along -Z from its joint."""
from lib import *
R = dict(
 adult=dict(thigh=.435, shin=.425, uarm=.285, farm=.255, torso=.485, sh=.178, hip=.092, head=.118, k=1.0, foot=.262),
 child=dict(thigh=.265, shin=.262, uarm=.178, farm=.158, torso=.325, sh=.118, hip=.063, head=.108, k=.66, foot=.178))
def ring(c, rx, ry, n=14, p=2.3, yoff=0):
    o = []
    for i in range(n):
        a = i / n * math.tau; ca, sa = math.cos(a), math.sin(a); o.append((c[0] + math.copysign(abs(ca) ** (2 / p), ca) * rx, c[1] + math.copysign(abs(sa) ** (2 / p), sa) * ry, c[2]))
    return o
def build(name, d):
    reset(); k = d["k"]; ch = name == "child"
    skin = mat("skin", srgb("#e3b08c"), .55); jersey = mat("jersey", srgb("#f1efe8" if not ch else "#ffd23f"), .8); shorts = mat("shorts", srgb("#2b3440" if not ch else "#2f6fb0"), .85); shoe = mat("shoe", srgb("#e8e6e1"), .6); sole = mat("sole", srgb("#3b3b3d"), .8)
    sock = mat("sock", srgb("#f4f3ee"), .85); helm = mat("helmet", srgb("#f6f4ef" if not ch else "#ef476f"), .3); hblk = mat("helmet_dark", (.03, .03, .035), .6); hair = mat("hair", (.022, .016, .013), .65); trim = mat("jersey_trim", srgb("#1c6e8c" if not ch else "#ef476f"), .8); eye = mat("eye", (.02, .015, .012), .25)
    def limb(nm, L, prof, cuts):
        """prof: [(t, rx, ry, yoff)], cuts: [(tmax, material)]"""
        q = B(); t0 = -1
        for tm, m in cuts:
            rs = [ring((0, y * k, -t * L), rx * k, ry * k) for t, rx, ry, y in prof if t0 - .001 <= t <= tm + .001]
            if len(rs) > 1: q.loft(rs, m, smooth=True)
            t0 = tm
        o = q.obj(nm); modify(o, "SUBSURF", levels=1, render_levels=1); return smooth(o, 60)
    # thigh front is +Y
    limb("thigh", d["thigh"], [(-.14, .055, .06, -.01), (-.08, .078, .084, -.005), (.1, .083, .090, 0), (.35, .078, .084, .004), (.6, .070, .074, .006), (.62, .073, .077, .006), (.64, .064, .068, .006), (.85, .052, .056, .004), (1.0, .050, .055, .004), (1.06, .046, .048, .003), (1.1, .026, .028, 0)], [(.62, shorts), (1.1, skin)])
    limb("shin", d["shin"], [(-.09, .026, .028, 0), (-.05, .044, .047, 0), (.05, .050, .053, -.002), (.2, .054, .062, -.014), (.4, .049, .056, -.016), (.65, .036, .040, -.008), (.72, .035, .038, -.006), (.74, .038, .041, -.006), (.92, .034, .038, 0), (1.05, .036, .042, 0)], [(.72, skin), (1.05, sock)])
    limb("uarm", d["uarm"], [(-.17, .028, .03, 0), (-.10, .050, .052, 0), (.05, .056, .058, 0), (.3, .052, .055, 0), (.55, .050, .053, 0), (.57, .040, .042, 0), (.85, .036, .037, 0), (1.0, .036, .037, 0), (1.08, .024, .025, 0)], [(.55, jersey), (1.08, skin)])
    limb("farm", d["farm"], [(-.09, .024, .025, 0), (-.03, .035, .036, 0), (.18, .040, .038, 0), (.5, .034, .032, 0), (.85, .025, .022, 0), (1.0, .024, .021, 0)], [(1.0, skin)])
    q = B(); s = k                                                # closed fist round the grip, thumb inboard
    q.loft([ring((0, 0, .015 * s), .024 * s, .02 * s), ring((0, .004 * s, -.02 * s), .042 * s, .024 * s), ring((0, .010 * s, -.05 * s), .046 * s, .028 * s), ring((0, .012 * s, -.08 * s), .042 * s, .024 * s), ring((0, .008 * s, -.095 * s), .028 * s, .014 * s)], skin, smooth=True); o = q.obj("hand"); modify(o, "SUBSURF", levels=1); smooth(o, 60)
    L = d["foot"]; q = B()                                        # foot: origin at ankle, toe +Y
    def sh(y, w, h, z): return [(math.cos(a) * w, y, z + (math.sin(a) * h if math.sin(a) > 0 else math.sin(a) * h * .35)) for a in np.linspace(0, math.tau, 13)[:-1]]
    q.loft([sh(-.28 * L, .024 * k, .05 * k, -.062 * k), sh(-.22 * L, .034 * k, .085 * k, -.066 * k), sh(0, .038 * k, .088 * k, -.068 * k), sh(.25 * L, .042 * k, .06 * k, -.070 * k), sh(.5 * L, .046 * k, .042 * k, -.072 * k), sh(.66 * L, .036 * k, .032 * k, -.072 * k), sh(.72 * L, .018 * k, .016 * k, -.074 * k)], shoe, smooth=True)
    q.loft([[(x * w * k, y * L, z * k) for x in (-1, 1)] + [(x * w * k, y * L, (z - .016) * k) for x in (1, -1)] for y, w, z in ((-.29, .026, -.078), (-.2, .038, -.08), (.1, .040, -.082), (.45, .049, -.084), (.65, .038, -.082), (.735, .016, -.078))], sole)
    o = q.obj("foot"); smooth(o, 50)
    T = d["torso"]; w = d["sh"]; h = d["hip"]; q = B()            # torso: origin mid-hip, up +Z, chest +Y
    tor = [(-.20, h * .75, .058 * k, -.01), (-.15, h * 1.5, .092 * k, -.008), (0, h * 1.72, .108 * k, -.006), (.12, h * 1.62, .10 * k, 0), (.14, h * 1.66, .104 * k, 0), (.3, w * .80, .094 * k, .004), (.55, w * .90, .104 * k, .008), (.78, w * .98, .106 * k, .004), (.92, w * .92, .088 * k, -.004), (1.0, w * .66, .066 * k, -.008), (1.04, w * .38, .052 * k, -.006), (1.08, .05 * k, .05 * k, 0)]
    rr = lambda t0, t1: [ring((0, y * k, t * T), a, b, 18, 2.5) for t, a, b, y in tor if t0 <= t <= t1]
    q.loft(rr(-1, .12), shorts, smooth=True); q.loft(rr(.12, 2), jersey, smooth=True)
    o = q.obj("torso"); modify(o, "SUBSURF", levels=1); 
    q = B(); q.loft([ring((0, -.004 * k, T * 1.05), .055 * k, .055 * k), ring((0, -.002 * k, T * 1.05 + .03 * k), .054 * k, .054 * k)], trim, smooth=True); q.loft([ring((0, 0, T * 1.02), .046 * k, .048 * k), ring((0, .006 * k, T * 1.02 + .13 * k), .042 * k, .046 * k)], skin, smooth=True)
    if not ch:
        for x in (-.075, 0, .075): q.box((x, -.106, T * .22), (.066, .016, .11), jersey)      # rear pockets
    else:                                                       # little rucksack
        q.box((0, -.118, T * .62), (.17, .085, .20), trim, taper=.86); q.box((0, -.168, T * .54), (.12, .03, .09), jersey, taper=.9)
        for s_ in (-1, 1): q.tube([(s_ * .06, -.09, T * .95), (s_ * .066, -.01, T * 1.04), (s_ * .068, .075, T * .85), (s_ * .075, .05, T * .5), (s_ * .08, -.08, T * .35)], .011, trim, n=6, sq=.5)
    smooth(q.obj("torso_kit", o), 45); smooth(o, 60)
    r = d["head"]; q = B()                                       # head: origin at base of skull, face +Y
    q.ball((0, .012, r * .98), r, skin, 14, (.80, .93, 1.08)); q.ball((0, r * .45, r * .52), r * .58, skin, 10, (.82, .8, .72)); q.ball((0, r * .98, r * .84), r * .14, skin, 8, (.8, 1, 1))
    for s_ in (-1, 1): q.ball((s_ * r * .80, 0, r * .88), r * .2, skin, 8, (.4, .8, 1.15)); q.ball((s_ * r * .32, r * .90, r * 1.02), r * .095, eye, 7, (1, .5, 1.2)); q.box((s_ * r * .33, r * .935, r * 1.22), (r * .30, r * .06, r * .05), hair)
    q.box((0, r * .945, r * .52), (r * .32, r * .05, r * .045), mat("lip", srgb("#b9705c"), .5))
    q.ball((0, -r * .10, r * 1.06), r * 1.07, hair, 12, (.82, .90, 1.0))
    if ch: 
        for s_ in (-1, 1): q.tube([(s_ * r * .7, -r * .5, r * .62), (s_ * r * 1.0, -r * .72, r * .35), (s_ * r * 1.05, -r * .78, -r * .2), (s_ * r * .98, -r * .74, -r * .5)], [r * .15, r * .19, r * .15, r * .03], hair, n=8); q.ball((s_ * r * .84, -r * .58, r * .55), r * .11, trim, 6)
    else: q.ball((0, -r * .72, r * .55), r * .42, hair, 8, (1.2, .8, 1))
    head = smooth(q.obj("head"), 60)
    q = B(); H = r * 1.24                                        # helmet with vents
    n = 26; rows = 9; vs = []; fs = []
    for i in range(rows):
        e = i / (rows - 1) * 1.42
        for j in range(n):
            a = j / n * math.tau; dip = .16 * max(0, -math.sin(a)) + .02; el = max(-.06 - dip * 1.1, 0) if False else (math.pi / 2 - e * 1.03); x = math.cos(a) * math.cos(el); y = math.sin(a) * math.cos(el); z = math.sin(el)
            y2 = y * 1.12 - (.10 if y < 0 else 0) * abs(y); vs.append((x * H * .86, y2 * H + .01, r * 1.05 + z * H * .94 + (-.10 * H if y < -.4 and i == rows - 1 else 0)))
    for i in range(rows - 1):
        for j in range(n):
            vent = 2 <= i <= 6 and j % 4 == 1; fs.append(((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j), vent))
    q.add(vs, [f for f, v in fs if not v], helm, True); q.add([(x * .94, y * .94, (z - r) * .94 + r) for x, y, z in vs], [f for f, v in fs], hblk, True)
    q.box((0, H * 1.06, r * 1.38), (H * 1.0, H * .34, H * .05), hblk, rx=-.18) if ch or True else 0
    for s_ in (-1, 1): q.tube([(s_ * r * .84, r * .12, r * 1.05), (s_ * r * .72, r * .3, r * .35), (0, r * .52, -r * .02)], .0045 * (1 if not ch else .8), hblk, n=5)
    o = q.obj("helmet", head); modify(o, "SOLIDIFY", thickness=.006, offset=-1); smooth(o, 45)
    e = empty("dims"); [e.__setitem__(a, float(b)) for a, b in d.items()]
    bake_ao([x for x in bpy.data.objects if x.type == "MESH"], .15, 12, .6); export("rider_" + name)
if __name__ == "__main__":
    for n in R: build(n, R[n])
