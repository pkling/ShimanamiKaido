"""Human bodies from MakeHuman's CC0 base mesh and shape targets (data only, none of its code).
Set MAKEHUMAN to a checkout of github.com/makehumancommunity/makehuman. Output space: +Y forward, +Z up, metres."""
import json, math, os
import numpy as np
HOME = os.environ.get("MAKEHUMAN", os.path.expanduser("~/makehumancommunity/makehuman"))
DATA = os.path.join(HOME, "makehuman", "data")
def _base():
    v, uv, faces, g = [], [], {}, None
    for l in open(os.path.join(DATA, "3dobjs", "base.obj")):
        p = l.split()
        if not p: continue
        if p[0] == "v": v.append([float(a) for a in p[1:4]])
        elif p[0] == "vt": uv.append([float(a) for a in p[1:3]])
        elif p[0] == "g": g = p[1]
        elif p[0] == "f": faces.setdefault(g, []).append([tuple(int(a) - 1 for a in q.split("/")[:2]) for q in p[1:]])
    return np.array(v), np.array(uv), faces
V0, UV, FACES = _base()
_t = {}
def target(name):
    if name not in _t:
        i, d = [], []
        for l in open(os.path.join(DATA, "targets", name + ".target")):
            p = l.split()
            if len(p) == 4 and p[0][0] != "#": i.append(int(p[0])); d.append([float(a) for a in p[1:]])
        _t[name] = (np.array(i, int), np.array(d).reshape(-1, 3))
    return _t[name]
def body(sex=0.0, ages=None, race=None, muscle=0.5, weight=0.5, height=0.5, ideal=0.5, extra=None, scale=1.0):
    """Vertices of a person. sex 0 = female, 1 = male; ages = {'child': .7, 'baby': .3}; height etc. 0..1, .5 = average."""
    v = V0.copy(); ages = ages or {"young": 1.0}; race = race or {"asian": 1.0}
    def add(n, w):
        if abs(w) > 1e-4: i, d = target(n); v[i] += d * w
    split = lambda x, lo, mid, hi: {mid: 1 - abs(x - .5) * 2, (lo if x < .5 else hi): abs(x - .5) * 2}
    mu = split(muscle, "minmuscle", "averagemuscle", "maxmuscle"); we = split(weight, "minweight", "averageweight", "maxweight")
    for sx, ws in (("female", 1 - sex), ("male", sex)):
        for ag, wa in ages.items():
            for r, wr in race.items(): add(f"macrodetails/{r}-{sx}-{ag}", ws * wa * wr)
            for m, wm in mu.items():
                for e, wq in we.items():
                    w = ws * wa * wm * wq
                    add(f"macrodetails/universal-{sx}-{ag}-{m}-{e}", w)
                    if height != .5: add(f"macrodetails/height/{sx}-{ag}-{m}-{e}-{'minheight' if height < .5 else 'maxheight'}", w * abs(height - .5) * 2)
                    if ideal != .5: add(f"macrodetails/proportions/{sx}-{ag}-{m}-{e}-{'uncommonproportions' if ideal < .5 else 'idealproportions'}", w * abs(ideal - .5) * 2)
    for n, w in (extra or {}).items():
        for s in ("l-", "r-") if "*" in n else ("",): add(n.replace("*", s), w)
    v *= .1 * scale; o = np.stack([-v[:, 0], v[:, 2], v[:, 1]], 1); o[:, 2] -= o[np.unique([a for f in FACES["body"] for a, _ in f]), 2].min(); return o
_sk = json.load(open(os.path.join(DATA, "rigs", "default.mhskel"))); BONES = _sk["bones"]; _J = _sk["joints"]
_wj = json.load(open(os.path.join(DATA, "rigs", "default_weights.mhw")))["weights"]
def joint(v, bone, end="head"): return v[_J[BONES[bone][end]]].mean(0)
# our skeleton: name -> MakeHuman bones that fold into it (MakeHuman .L is the rider's left, at -X here)
def _limbs(s): return {
    "clav" + s: ["clavicle." + s, "shoulder01." + s], "uarm" + s: ["upperarm01." + s, "upperarm02." + s], "farm" + s: ["lowerarm01." + s, "lowerarm02." + s],
    "hand" + s: ["wrist." + s] + [f"metacarpal{i}.{s}" for i in range(1, 5)], **{f"f{i}{j}{s}": [f"finger{i}-{j}.{s}"] for i in range(1, 6) for j in range(1, 4)},
    "thigh" + s: ["upperleg01." + s, "upperleg02." + s], "shin" + s: ["lowerleg01." + s, "lowerleg02." + s], "foot" + s: ["foot." + s] + [b for b in BONES if b.startswith("toe") and b.endswith("." + s)]}
RIG = {"hips": ["root", "pelvis.L", "pelvis.R", "spine05"], "waist": ["spine04", "spine03"], "chest": ["spine02", "spine01", "breast.L", "breast.R"], "neck": ["neck01", "neck02"], "head": ["neck03", "head"], **_limbs("L"), **_limbs("R")}
PARENT = {"hips": None, "waist": "hips", "chest": "waist", "neck": "chest", "head": "neck"}
for _s in "LR":
    PARENT.update({"clav" + _s: "chest", "uarm" + _s: "clav" + _s, "farm" + _s: "uarm" + _s, "hand" + _s: "farm" + _s, "thigh" + _s: "hips", "shin" + _s: "thigh" + _s, "foot" + _s: "shin" + _s})
    for _i in range(1, 6): PARENT.update({f"f{_i}1{_s}": "hand" + _s, f"f{_i}2{_s}": f"f{_i}1{_s}", f"f{_i}3{_s}": f"f{_i}2{_s}"})
NAMES = list(RIG)
def _weights():
    W = np.zeros((len(V0), len(NAMES)), "f"); of = {b: i for i, n in enumerate(NAMES) for b in RIG[n]}; head = NAMES.index("head")
    for b, ls in _wj.items():
        a = np.array(ls); np.add.at(W[:, of.get(b, head)], a[:, 0].astype(int), a[:, 1])
    s = W.sum(1); W[s < 1e-6, 0] = 1; return W / W.sum(1, keepdims=True)
W = _weights()
def rot(axis, a):
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis); c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])
def frame(a, b, front):
    """Columns: side, down the bone, front."""
    y = np.subtract(b, a); y = y / np.linalg.norm(y); z = np.asarray(front, float) - np.dot(front, y) * y; z /= np.linalg.norm(z); return np.stack([np.cross(y, z), y, z], 1)
def _quat(R):
    w = math.sqrt(max(0, 1 + R[0, 0] + R[1, 1] + R[2, 2])) / 2
    if w > .05: return np.array([w, (R[2, 1] - R[1, 2]) / 4 / w, (R[0, 2] - R[2, 0]) / 4 / w, (R[1, 0] - R[0, 1]) / 4 / w])
    i = int(np.argmax(np.diag(R))); j, k = (i + 1) % 3, (i + 2) % 3; s = math.sqrt(1 + R[i, i] - R[j, j] - R[k, k]) * 2; q = np.zeros(4); q[0] = (R[k, j] - R[j, k]) / s; q[1 + i] = s / 4; q[1 + j] = (R[j, i] + R[i, j]) / s; q[1 + k] = (R[k, i] + R[i, k]) / s; return q
def _qm(a, b): return np.stack([a[..., 0] * b[..., 0] - a[..., 1] * b[..., 1] - a[..., 2] * b[..., 2] - a[..., 3] * b[..., 3], a[..., 0] * b[..., 1] + a[..., 1] * b[..., 0] + a[..., 2] * b[..., 3] - a[..., 3] * b[..., 2], a[..., 0] * b[..., 2] - a[..., 1] * b[..., 3] + a[..., 2] * b[..., 0] + a[..., 3] * b[..., 1], a[..., 0] * b[..., 3] + a[..., 1] * b[..., 2] - a[..., 2] * b[..., 1] + a[..., 3] * b[..., 0]], -1)
def skin(v, w, M):
    """Dual-quaternion skinning, which keeps volume at bent joints. M: name -> (R, t)."""
    q = np.stack([_quat(M[n][0]) for n in NAMES]); q[(q @ q[0]) < 0] *= -1
    for n in NAMES:                                              # keep each bone in its parent's hemisphere
        p = PARENT[n]; i = NAMES.index(n)
        if p and q[i] @ q[NAMES.index(p)] < 0: q[i] *= -1
    t = np.stack([np.r_[0, M[n][1]] for n in NAMES]); d = _qm(t, q) / 2; Q = w @ q; D = w @ d; n = np.linalg.norm(Q, axis=1, keepdims=True); Q /= n; D /= n
    c = Q * np.array([1, -1, -1, -1]); p = _qm(_qm(Q, np.c_[np.zeros(len(v)), v]), c)[:, 1:]; return p + 2 * _qm(D, c)[:, 1:]
