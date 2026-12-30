"""Paints a face: colour for the head part of MakeHuman's UV layout, computed from where each texel sits on this person's head."""
import os
import numpy as np
from PIL import Image
import human as H
CROP = (.632, .142, .996, .830)                                     # u0, v0, u1, v1 of the head island
def _noise(p, f, seed=0):
    q = p * f; i = np.floor(q).astype(np.int64); f_ = q - i; f_ = f_ * f_ * (3 - 2 * f_)
    def h(a): n = (a[..., 0] * 73856093) ^ (a[..., 1] * 19349663) ^ (a[..., 2] * 83492791) ^ (seed * 7919); n = (n ^ (n >> 13)) * 1274126177; return ((n ^ (n >> 16)) & 0xffff) / 65535.
    o = 0
    for c in range(8):
        d = np.array([(c >> k) & 1 for k in range(3)]); o = o + h(i + d) * np.prod(np.where(d, f_, 1 - f_), -1)
    return o
def raster(v, w, h):
    """Position on the head for every texel."""
    P = np.full((h, w, 3), np.nan); u0, v0, u1, v1 = CROP
    for f in H.FACES["body"]:
        t = np.array([H.UV[b] for _, b in f])
        if t[:, 0].mean() < .63 or t[:, 1].mean() < .142: continue
        x = np.stack([(t[:, 0] - u0) / (u1 - u0) * w, (v1 - t[:, 1]) / (v1 - v0) * h], 1); p = v[[a for a, _ in f]]
        for tri in ((0, 1, 2), (0, 2, 3)):
            a, b, c = x[list(tri)]; lo = np.maximum(np.floor(np.min([a, b, c], 0)).astype(int) - 1, 0); hi = np.minimum(np.ceil(np.max([a, b, c], 0)).astype(int) + 2, (w, h))
            if (hi <= lo).any(): continue
            X, Y = np.meshgrid(np.arange(lo[0], hi[0]) + .5, np.arange(lo[1], hi[1]) + .5); d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9: continue
            s = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; r = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d; k = (s >= -.12) & (r >= -.12) & (s + r <= 1.12); q = p[list(tri)]
            R = P[lo[1]:hi[1], lo[0]:hi[0]]; R[k] = (q[0] + s[..., None] * (q[1] - q[0]) + r[..., None] * (q[2] - q[0]))[k]
    return P
def _mask(name, w, h):
    m = Image.open(os.path.join(os.environ.get("MPFB", os.path.join(os.path.dirname(H.HOME), "mpfb2")), "src", "mpfb", "data", "textures", f"mpfb_{name}.jpg")).convert("L"); W, HH = m.size; u0, v0, u1, v1 = CROP
    return np.asarray(m.crop((int(u0 * W), int((1 - v1) * HH), int(u1 * W), int((1 - v0) * HH))).resize((w, h), Image.LANCZOS), float) / 255
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def paint(v, tone, lips, hair, out, sex=0., old=0., child=False, brow=1.0, w=768, h=1408):
    P = raster(v, w, h); hole = np.isnan(P[..., 0]); P[hole] = 0; eL, eR = H.joint(v, "eye.L"), H.joint(v, "eye.R"); c = (eL + eR) / 2; d = abs(eL[0] - eR[0]) / 2; k = d / .031
    X, Y, Z = np.abs(P[..., 0]) / k, (P[..., 1] - c[1]) / k, (P[..., 2] - c[2]) / k      # metres on an average adult face, from between the eyes
    n1, n2, n3 = _noise(P / k, 28), _noise(P / k, 95, 3), _noise(P / k, 420, 7); C = np.array(tone)[None, None] * np.ones((h, w, 1)); red = np.array([1.10, .86, .82])
    def tint(m, col, a): nonlocal C; m = np.clip(m * a, 0, 1)[..., None]; C = C * (1 - m) + C * col * m
    front = sm(-.05, .0, Y); g = lambda x0, z0, sx, sz: np.exp(-((X - x0) / sx) ** 2 - ((Z - z0) / sz) ** 2) * front
    tint(g(.034, -.036, .019, .017), red, .8 if not child else .8); tint(g(0, -.040, .013, .013), red, .65); tint(g(0, -.10, .016, .012), red, .3); tint(_mask("ears", w, h), red, .7); tint(sm(.03, -.03, Y) * sm(-.09, -.05, Z) * sm(.06, .08, X), red, .2)
    C = C * (1 + (.10 * (n1 - .5) + .06 * (n2 - .5) + .06 * (n3 - .5)) * (.45 if child else 1))[..., None]
    tint(g(.031, -.013, .013, .006), np.array([.80, .74, .78]), .55 + .5 * old)                       # under the eyes
    tint(g(.031, .010, .017, .006), np.array([.84, .74, .70]), .7)                                    # upper lids
    if sex > .5 and not child: tint(sm(-.040, -.062, Z) * front * (1 - sm(.045, .068, X) * sm(-.07, -.04, Z)) * (.55 + .45 * n3), np.array([.76, .80, .84]), .55)
    if old: tint(sm(.6, .75, _noise(P / k, 60, 11)) * sm(.02, .05, X), np.array([.82, .74, .68]), old * .5); tint(np.exp(-((X - .024 - (-.035 - Z) * .45) / .0022) ** 2) * sm(-.064, -.055, Z) * sm(-.030, -.036, Z) * front, np.array([.78, .68, .66]), old * .8)
    lp = _mask("lips", w, h)[..., None]; C = C * (1 - lp) + np.array(lips) * (1 + .18 * (n3[..., None] - .5)) * lp
    lid = np.exp(-((Z - .0045 - .0042 * np.sqrt(np.clip(1 - ((X - .031) / .0165) ** 2, 0, 1))) / .0016) ** 2) * (np.abs(X - .031) < .0165) * front       # lash line
    tint(lid, np.array([.16, .13, .13]), .95); tint(np.exp(-((Z + .0062 - .001 * np.abs(X - .031) / .016) / .0011) ** 2) * (np.abs(X - .031) < .014) * front, np.array([.45, .36, .36]), .55)
    t = (X - .0135) / (.052 - .0135); z0 = .0222 + .0032 * np.sin(np.clip(t, 0, 1) * 2.4) - .004 * np.clip(t, 0, 1) ** 2; th = (.0046 * (1 - .62 * np.clip(t, 0, 1)) + .0008) * brow; sh = sm(-.03, .07, t) * sm(1.02, .80, t)
    bm = np.exp(-(np.abs(Z - z0) / th) ** 2.6) * sh * front * (.55 + .75 * _noise(np.stack([P[..., 0] * 1.0 + P[..., 2] * .8, P[..., 2] * .12, P[..., 1] * .1], -1) / k, 1500, 5)); bm = np.clip(bm, 0, .92)[..., None]; C = C * (1 - bm) + np.array(hair) * 1.3 * bm
    hl = sm(.052, .066, Z + .010 * np.cos(np.clip(X / .07, 0, 1) * 3.1) + .006 * (n2 - .5)) + sm(.004, -.022, Y + .055 + .5 * np.clip(-.01 - Z, 0, .03)) * sm(-.075, -.045, Z + .35 * np.clip(Y + .09, -.05, 0)) * (1 - _mask("ears", w, h)); hl = np.clip(hl, 0, 1)
    hs = (np.array(hair) * (.7 + .8 * _noise(np.stack([P[..., 0], P[..., 1] * .1, P[..., 2] * .08], -1) / k, 1300, 9))[..., None]); hl = hl[..., None] * .96; C = C * (1 - hl) + hs * hl
    from scipy import ndimage
    if hole.any(): i = ndimage.distance_transform_edt(hole, return_distances=False, return_indices=True); C = C[tuple(i)]
    C = np.clip(C, 0, 1); s = np.where(C <= .0031308, C * 12.92, 1.055 * C ** (1 / 2.4) - .055); Image.fromarray((s * 255 + .5).astype("uint8")).save(out, quality=82, method=6); return out
