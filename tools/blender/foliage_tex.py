"""Paint the 4x2 foliage atlas (public/textures/foliage.png). Row 0: broadleaf, citrus, cherry, pine. Row 1: cedar, bamboo, palm, grass."""
import math, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")); OUT = os.path.join(ROOT, "public", "textures"); os.makedirs(OUT, exist_ok=True)
T, SS = 512, 3; rng = np.random.default_rng(11); W = T * SS
def jit(c, v): 
    k = 1 + rng.normal(0, v); h = rng.normal(0, v * 22); return tuple(int(max(0, min(255, a))) for a in (c[0] * k + h, c[1] * k, c[2] * k - h * .4))
def leaf(d, x, y, a, L, w, c, vein=True, tip=1.0, n=9):
    ca, sa = math.cos(a), math.sin(a); P = lambda u, v: (x + ca * u - sa * v, y + sa * u + ca * v); up, dn = [], []
    for i in range(n + 1): t = i / n; q = math.sin(math.pi * t ** tip) * w / 2; up.append((t * L, q)); dn.append((t * L, -q))
    dk = tuple(int(q * .80) for q in c); d.polygon([P(*q) for q in up] + [P(L, 0), P(0, 0)], fill=c + (255,)); d.polygon([P(*q) for q in dn] + [P(L, 0), P(0, 0)], fill=dk + (255,))
    if vein: d.line([P(0, 0), P(L * .92, 0)], fill=tuple(min(255, int(q * 1.25)) for q in c) + (255,), width=max(1, int(w * .06)))
def tile(fn):
    im = Image.new("RGBA", (W, W), (0, 0, 0, 0)); fn(ImageDraw.Draw(im)); im = im.resize((T, T), Image.LANCZOS)
    a = np.asarray(im).astype(float); rgb, al = a[..., :3], a[..., 3:]                    # bleed colour under transparent pixels
    k = (rgb * al).sum((0, 1)) / max(al.sum(), 1); f = Image.fromarray(np.concatenate([np.where(al > 40, rgb, k), al], 2).astype("uint8")); return f
def cluster(cols, n, L, w, R=.44, vein=True, tip=.8, twig=(84, 66, 48), extra=None):
    def f(d):
        c = W / 2
        for k in range(9): a = k / 9 * math.tau + rng.normal(0, .2); d.line([(c, c), (c + math.cos(a) * W * R * .8, c + math.sin(a) * W * R * .8)], fill=twig + (255,), width=int(W * .006))
        for i in range(n):
            r = math.sqrt(1 - i / n) * R * W * .82 * (1 if i % 5 else .6); a = rng.uniform(0, math.tau); dep = .62 + .45 * i / n
            col = jit(tuple(q * dep for q in cols[rng.integers(len(cols))]), .08); leaf(d, c + math.cos(a) * r, c + math.sin(a) * r, a + rng.normal(0, .7), L * W * rng.uniform(.75, 1.2), w * W * rng.uniform(.8, 1.15), col, vein, tip)
        if extra: extra(d)
    return f
def fruit(d):
    for _ in range(9):
        x, y = rng.uniform(.2, .78, 2) * W; r = W * .036; c = [(244, 148, 30), (250, 196, 40)][rng.integers(2)]
        d.ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(q * .82) for q in c) + (255,)); d.ellipse([x - r * .85, y - r * .95, x + r * .75, y + r * .7], fill=c + (255,)); d.ellipse([x - r * .45, y - r * .6, x, y - r * .2], fill=(255, 226, 150, 255))
def blossoms(d):
    c = W / 2
    for k in range(9): a = k / 9 * math.tau; d.line([(c, c), (c + math.cos(a) * W * .36, c + math.sin(a) * W * .36)], fill=(72, 52, 48, 255), width=int(W * .007))
    for i in range(330):
        r = math.sqrt(rng.uniform(0, 1)) * W * .43; a = rng.uniform(0, math.tau); x, y = c + math.cos(a) * r, c + math.sin(a) * r; s = W * rng.uniform(.016, .025); k = .80 + .2 * i / 330; col = jit((255 * k, 218 * k, 228 * k), .03); a0 = rng.uniform(0, 6)
        for p in range(5): q = a0 + p / 5 * math.tau; d.ellipse([x + math.cos(q) * s - s * .72, y + math.sin(q) * s - s * .72, x + math.cos(q) * s + s * .72, y + math.sin(q) * s + s * .72], fill=col + (255,))
        d.ellipse([x - s * .35, y - s * .35, x + s * .35, y + s * .35], fill=(206, 96, 128, 255))
def pine(d):
    for j in range(16):
        r = W * .30 * math.sqrt(rng.uniform(0, 1)); a = rng.uniform(0, 6.28); x, y = W / 2 + math.cos(a) * r, W / 2 + math.sin(a) * r
        for i in range(110): q = rng.uniform(0, math.tau); L = W * rng.uniform(.09, .17); k = .55 + .5 * j / 16; d.line([(x, y), (x + math.cos(q) * L, y + math.sin(q) * L)], fill=jit((72 * k, 104 * k, 52 * k), .12) + (255,), width=int(W * .0042))
        d.ellipse([x - W * .01, y - W * .01, x + W * .01, y + W * .01], fill=(118, 84, 54, 255))
def cedar(d):
    for j in range(46):
        a = rng.uniform(0, math.tau); r0 = W * rng.uniform(0, .2); x, y = W / 2 + math.cos(a) * r0, W / 2 + math.sin(a) * r0; L = W * rng.uniform(.18, .27); k = .55 + .55 * j / 46
        for i in range(26):
            t = i / 26; px, py = x + math.cos(a) * L * t, y + math.sin(a) * L * t; h = W * .035 * (1 - t * .7)
            for s in (-1, 1): q = a + s * .75; d.line([(px, py), (px + math.cos(q) * h, py + math.sin(q) * h)], fill=jit((56 * k, 92 * k, 50 * k), .1) + (255,), width=int(W * .008))
def bamboo(d):
    for j in range(150): a = rng.uniform(.2, 2.9) if j % 3 else rng.uniform(0, 6.28); r = W * .33 * math.sqrt(rng.uniform(0, 1)); b = rng.uniform(0, 6.28); k = .6 + .5 * j / 150; leaf(d, W / 2 + math.cos(b) * r, W / 2 + math.sin(b) * r, a, W * rng.uniform(.13, .19), W * .024, jit((142 * k, 168 * k, 72 * k), .08), False, .7)
def palm(d):
    pts = [(W * .5 + W * .02 * math.sin(t * 3), W * (.98 - .95 * t)) for t in np.linspace(0, 1, 60)]
    for i, (x, y) in enumerate(pts[4:]):
        t = i / 56; L = W * .40 * math.sin(math.pi * min(1, .16 + t * .84)) ** .6
        for s in (-1, 1): a = -math.pi / 2 + s * (1.05 - .55 * t); leaf(d, x, y, a, L, W * .019, jit((96, 128, 58), .1), False, .6)
    d.line(pts, fill=(150, 146, 86, 255), width=int(W * .012))
def grass(d):
    for i in range(120):
        x = rng.uniform(.08, .92) * W; h = W * rng.uniform(.35, .93) * (1 - abs(x / W - .5) * .7); b = rng.normal(0, .16) * W; w = W * rng.uniform(.007, .014); k = .62 + .45 * i / 120; c = jit((128 * k, 150 * k, 66 * k), .1); L, R_ = [], []
        for t in np.linspace(0, 1, 9): px = x + b * t * t; py = W - h * t; q = w * (1 - t ** 1.6); L.append((px - q, py)); R_.append((px + q, py))
        d.polygon(L + R_[::-1], fill=c + (255,))
    for i in range(7): x, y = rng.uniform(.15, .85) * W, rng.uniform(.25, .6) * W; r = W * .016; c = [(250, 214, 60), (244, 240, 236), (214, 150, 200)][i % 3]; d.line([(x, y), (x + rng.normal(0, 20), W)], fill=(92, 120, 54, 255), width=int(W * .005)); [d.ellipse([x + math.cos(q) * r - r * .7, y + math.sin(q) * r - r * .7, x + math.cos(q) * r + r * .7, y + math.sin(q) * r + r * .7], fill=c + (255,)) for q in np.linspace(0, 5.02, 5)]
tiles = [cluster([(78, 104, 48), (92, 118, 52), (66, 92, 46), (118, 132, 60)], 330, .085, .040), cluster([(62, 98, 40), (74, 112, 44), (54, 86, 38)], 230, .115, .048, extra=fruit), blossoms, pine, cedar, bamboo, palm, grass]
A = Image.new("RGBA", (T * 4, T * 2)); [A.paste(tile(f), (i % 4 * T, i // 4 * T)) for i, f in enumerate(tiles)]; A.save(os.path.join(OUT, "foliage.png")); print("foliage", os.path.getsize(os.path.join(OUT, "foliage.png")) // 1000, "kB")
