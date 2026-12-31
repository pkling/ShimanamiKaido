"""Puts a MakeHuman body on one of our bicycles. The riding pose becomes the rest pose of the exported skin,
so at run time every joint only moves a little way from a shape that was made for it."""
import json, os, struct
import numpy as np
import human as H
from human import rot, frame, joint
MODELS = os.path.join(os.path.dirname(__file__), "..", "..", "build", "models")
def bike(name):
    """Fit points of a baked bicycle, in Blender axes: saddle point, grips, bar direction, crank."""
    b = open(os.path.join(MODELS, f"bike_{name}.glb"), "rb").read(); g = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]]); N = {n["name"]: n for n in g["nodes"]}
    y = lambda t: np.array([t[0], -t[2], t[1]]); p = lambda n: y(N[n].get("translation", [0, 0, 0])); st = p("steer")
    d = {n: y(N[n]["extras"]["dir"]) if "extras" in N[n] else np.array([-1. if n[-1] == "L" else 1., -.2, 0]) for n in ("gripL", "gripR")}
    return dict(hip=p("hip"), grip={s: st + p("grip" + s) for s in "LR"}, dir={s: d["grip" + s] / np.linalg.norm(d["grip" + s]) for s in "LR"}, bb=p("crank"), crank=abs(p("pedalL")[2]), pedal=abs(p("pedalL")[0]))
def bench(name):
    """The same for the child who rides along. Their feet rest on a floor, which is a crank that has no length."""
    b = open(os.path.join(MODELS, f"bike_{name}.glb"), "rb").read(); g = json.loads(b[20:20 + struct.unpack("<I", b[12:16])[0]]); N = {n["name"]: n for n in g["nodes"]}; p = lambda n: (lambda t: np.array([t[0], -t[2], t[1]]))(N[n]["translation"]); f = p("foot2R")
    return dict(hip=p("seat2"), grip={s: p("hold2" + s) for s in "LR"}, dir={"L": np.array([-1., 0, 0]), "R": np.array([1., 0, 0])}, bb=np.array([0, f[1], f[2]]), crank=0., pedal=f[0])
def ik(a, t, la, lb, pole):
    d = t - a; L = min(np.linalg.norm(d), (la + lb) * .998); d = d / np.linalg.norm(d); c = (la * la + L * L - lb * lb) / (2 * la * L); p = pole - np.dot(pole, d) * d; p /= np.linalg.norm(p)
    return a + d * la * c + p * la * np.sqrt(max(0, 1 - c * c)), a + d * L, p
X = np.array([1., 0, 0]); Y = np.array([0, 1., 0]); Z = np.array([0, 0, 1.])
def seat(v, bk, k=1.0, look=.08, sole=.006, curve=.28, lean=None, curl=(.95, 1.15, .75), splay=.12):
    """Returns ({bone: (R, t)}, joints). k: body scale for clearances, splay: how far the knees point outward."""
    j = {n: joint(v, H.RIG[n][0]) for n in H.NAMES}; j["hips"] = (j["thighL"] + j["thighR"]) / 2; j["hips"][0] = 0; j["head"] = joint(v, "head"); M = {}
    j["uarmL"], j["uarmR"] = joint(v, "upperarm01.L"), joint(v, "upperarm01.R"); len_ = lambda a, b: np.linalg.norm(j[a] - j[b])
    knuckle = {s: np.mean([j[f"f{i}1{s}"] for i in (2, 3, 4, 5)], 0) for s in "LR"}
    def hang(n, R, parent=None): M[n] = (R, (M[parent][0] @ j[n] + M[parent][1] if parent else bk["hip"]) - R @ j[n])
    at = lambda n, p: M[n][0] @ p + M[n][1]
    hand = {}
    for s, sg in (("L", -1), ("R", 1)):                         # hand over the bar, knuckles forward, palm down
        d = bk["dir"][s]; f = Y - np.dot(Y, d) * d; f /= np.linalg.norm(f); dn = np.cross(d, f) * sg; dn = -dn if dn[2] > 0 else dn
        f2 = f * np.cos(.38) + dn * np.sin(.38); across = j[f"f51{s}"] - j[f"f21{s}"]; fw = knuckle[s] - j["hand" + s]; A = frame(np.zeros(3), fw, across); T = frame(np.zeros(3), f2, d); R = T @ A.T
        Q, P, core = {}, {"hand" + s: j["hand" + s] * 0}, []        # curl the fingers, then put the hollow of the fist on the bar
        for i in range(1, 6):
            par, Rp, ax = "hand" + s, R, np.cross(f_dir(d), dn_dir(d))
            if i == 1: ax = np.cross(R @ (joint(v, f"finger1-3.{s}", "tail") - j[f"f11{s}"]), -Z * 1.0 + Y * .45); ax /= np.linalg.norm(ax)
            for q, ang in enumerate(curl if i > 1 else (.45, .40, .50)):
                n = f"f{i}{q+1}{s}"; Rn = rot(ax, ang) @ Rp; P[n] = P[par] + Rp @ (j[n] - j[par]); Q[n] = Rn; par, Rp = n, Rn
            if i > 1: core += [P[f"f{i}{q}{s}"] for q in (1, 2, 3)] + [P[par] + Rp @ (joint(v, f"finger{i}-3.{s}", "tail") - j[par])]
        c = np.mean(core, 0); hand[s] = (R, bk["grip"][s] - c - dn * .003 - R @ j["hand" + s], Q)
    def torso(lean):
        hang("hips", rot(X, -lean * (1 - curve * 1.6))); hang("waist", rot(X, -lean), "hips"); hang("chest", rot(X, -lean * (1 + curve)), "waist"); hang("neck", rot(X, -lean * .72 - .06), "chest"); hang("head", rot(X, look), "neck")
        for s, sg in (("L", -1), ("R", 1)): hang("clav" + s, rot(Z, sg * .16) @ M["chest"][0], "chest")
        return np.mean([np.linalg.norm(at("clav" + s, j["uarm" + s]) - (hand[s][0] @ j["hand" + s] + hand[s][1])) for s in "LR"])
    la, lb = len_("uarmL", "farmL"), len_("farmL", "handL")
    if lean is None:
        lo, hi = .03, 1.0
        for _ in range(30):
            m = (lo + hi) / 2
            if torso(m) > (la + lb) * .925: lo = m
            else: hi = m
        lean = hi
    reach = torso(lean); pole = {}
    for s, sg in (("L", -1), ("R", 1)):
        R, t, d = hand[s]; M["hand" + s] = (R, t); sh = at("clav" + s, j["uarm" + s]); wr = R @ j["hand" + s] + t
        el, e2, p = ik(sh, wr, la, lb, np.array([sg * .8, -.45, -.75])); back = np.array([0, -1., 0]); pole["arm" + s] = p
        for n, a, b, a0, b0 in (("uarm" + s, sh, el, j["uarm" + s], j["farm" + s]), ("farm" + s, el, e2, j["farm" + s], j["hand" + s])): R_ = frame(a, b, p) @ frame(a0, b0, back).T; M[n] = (R_, a - R_ @ a0)
        for i in range(1, 6):
            for q in range(1, 4): hang(f"f{i}{q}{s}", d[f"f{i}{q}{s}"], f"f{i}{q-1}{s}" if q > 1 else "hand" + s)
        th = at("hips", j["thigh" + s]); lt, ls = len_("thigh" + s, "shin" + s), len_("shin" + s, "foot" + s); toe = joint(v, f"toe2-1.{s}"); Rf = rot(Z, np.arctan2(toe[0] - j["foot" + s][0], toe[1] - j["foot" + s][1]) - sg * .06)
        ball = Rf @ (toe - j["foot" + s]); ank = np.array([sg * (bk["pedal"] + (.048 * k if bk["crank"] else 0)), bk["bb"][1] + bk["crank"] * .25, bk["bb"][2] - bk["crank"] * .1 + .009]) + np.array([0, -ball[1], j["foot" + s][2] + sole])
        kn, an, p = ik(th, ank, lt, ls, np.array([sg * splay, 1, .35])); pole["leg" + s] = p
        for n, a, b, a0, b0 in (("thigh" + s, th, kn, j["thigh" + s], j["shin" + s]), ("shin" + s, kn, an, j["shin" + s], j["foot" + s])): R_ = frame(a, b, p) @ frame(a0, b0, Y).T; M[n] = (R_, a - R_ @ a0)
        M["foot" + s] = (Rf, an - Rf @ j["foot" + s])
    J = {n: M[n][0] @ j[n] + M[n][1] for n in H.NAMES}; J["eye"] = at("head", (joint(v, "eye.L") + joint(v, "eye.R")) / 2)
    return M, J, pole, dict(lean=lean, reach=reach / (la + lb), knee={s: float(np.linalg.norm(J["shin" + s] - J["thigh" + s])) for s in "LR"})
def f_dir(d): f = Y - np.dot(Y, d) * d; return f / np.linalg.norm(f)
def dn_dir(d): n = -Z + np.dot(Z, d) * d; f = f_dir(d); n = n - np.dot(n, f) * f; return n / np.linalg.norm(n)
