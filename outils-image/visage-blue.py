# Les sourcils et la bouche de Blue, pour qu'ils s'animent comme ses yeux.
#
# Lancer : python -I outils-image/visage-blue.py ; lit Blue.png à côté, écrit
# dans assets/ : sourcil-g.png et sourcil-d.png (chaque sourcil avec
# son ombre, détouré), sourcil-g-L.png, sourcil-d-L.png et bouche-L.png (la peau
# reconstituée sous eux, en membrane tendue sur le bord), et imprime les
# constantes SOURCILS et BOUCHE à reporter dans src/blue.js : les boîtes des
# sourcils, et le profil de la bouche (le haut et le bas du sourire blanc,
# colonne par colonne), que le module redessine en vecteur, à l'identique au
# repos, et déforme pour l'ouvrir, la courber, l'élargir.
import struct, zlib, math, os

ICI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ICI, 'Blue.png')
OUT = os.path.normpath(os.path.join(ICI, '..', 'assets'))

def lire_png(chemin):
    d = open(chemin, 'rb').read(); p = 8; idat = []; w = h = ct = bd = None
    while p < len(d):
        n, = struct.unpack('>I', d[p:p+4]); typ = d[p+4:p+8]; corps = d[p+8:p+8+n]; p += 12 + n
        if typ == b'IHDR': w, h, bd, ct, _, _, _ = struct.unpack('>IIBBBBB', corps)
        elif typ == b'IDAT': idat.append(corps)
        elif typ == b'IEND': break
    assert bd == 8 and ct in (2, 6)
    bpp = 4 if ct == 6 else 3
    raw = zlib.decompress(b''.join(idat)); stride = w * bpp
    px = bytearray(w * h * 4); prev = bytearray(stride); pos = 0
    for y in range(h):
        f = raw[pos]; row = bytearray(raw[pos+1:pos+1+stride]); pos += 1 + stride
        if f == 1:
            for i in range(bpp, stride): row[i] = (row[i] + row[i-bpp]) & 255
        elif f == 2:
            for i in range(stride): row[i] = (row[i] + prev[i]) & 255
        elif f == 3:
            for i in range(stride): row[i] = (row[i] + (((row[i-bpp] if i >= bpp else 0) + prev[i]) >> 1)) & 255
        elif f == 4:
            for i in range(stride):
                a = row[i-bpp] if i >= bpp else 0; b = prev[i]; c = prev[i-bpp] if i >= bpp else 0
                pa = abs(b - c); pb = abs(a - c); pc = abs(a + b - 2*c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[i] = (row[i] + pr) & 255
        if bpp == 4: px[y*w*4:(y+1)*w*4] = row
        else:
            o = y * w * 4
            for x in range(w): px[o+x*4:o+x*4+3] = row[x*3:x*3+3]; px[o+x*4+3] = 255
        prev = row
    return w, h, px

def ecrire_png(chemin, w, h, px):
    raw = bytearray()
    for y in range(h): raw += b'\x00' + px[y*w*4:(y+1)*w*4]
    def chunk(t, c): return struct.pack('>I', len(c)) + t + c + struct.pack('>I', zlib.crc32(t + c) & 0xffffffff)
    open(chemin, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(bytes(raw), 6)) + chunk(b'IEND', b''))

W, H, PX = lire_png(SRC)
def pix(x, y): o = (y * W + x) * 4; return PX[o], PX[o+1], PX[o+2], PX[o+3]

def membrane(bx0, by0, bw, bh, cx, cy, rx, ry, nb=48, marge=10):
    """La peau reconstituée dans l'ellipse (cx, cy, rx, ry), dans la boîte (bx0, by0, bw, bh) :
    chaque pixel moyenne nb échantillons du bord pris à `marge` px au-delà, pondérés par
    l'inverse du carré de la distance, fondus vers l'original sur les derniers 10 %."""
    bord = []
    for j in range(nb):
        a = j * 2 * math.pi / nb; sx = cx + (rx + marge) * math.cos(a); sy = cy + (ry + marge) * math.sin(a)
        acc = [0, 0, 0]; nbp = 0
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                p = pix(int(round(sx)) + dx, int(round(sy)) + dy)
                if p[3] > 200: acc[0] += p[0]; acc[1] += p[1]; acc[2] += p[2]; nbp += 1
        # un échantillon hors du corps (transparent) ne compte pas : il tirait la
        # peau vers le noir au bord de la tête
        if nbp: bord.append((sx, sy, acc[0] / nbp, acc[1] / nbp, acc[2] / nbp))
    out = bytearray(bw * bh * 4)
    for y in range(bh):
        for x in range(bw):
            X = bx0 + x; Y = by0 + y; o = (y * bw + x) * 4; p = pix(X, Y)
            d = math.hypot((X - cx) / (rx + marge), (Y - cy) / (ry + marge))
            # la peau ne se reconstitue que sur le corps : hors de lui (le sourcil
            # droit touche le bord de la tête) le pixel reste transparent
            if d < 1 and p[3] > 200:
                sw = s0 = s1 = s2 = 0.0
                for (sx, sy, r, g, b) in bord:
                    wj = 1.0 / ((X - sx) ** 2 + (Y - sy) ** 2 + 4.0); sw += wj; s0 += wj * r; s1 += wj * g; s2 += wj * b
                mel = 1.0 if d <= .9 else (1 - d) / .1
                out[o] = int(round(s0 / sw * mel + p[0] * (1 - mel))); out[o+1] = int(round(s1 / sw * mel + p[1] * (1 - mel))); out[o+2] = int(round(s2 / sw * mel + p[2] * (1 - mel))); out[o+3] = 255
            else: out[o:o+4] = bytes(p)
    return out

def taches(pts):
    """Les taches d'un ensemble de pixels (voisins en 8-connexité)."""
    reste = set(pts); out = []
    while reste:
        p = reste.pop(); t = {p}; pile = [p]
        while pile:
            x, y = pile.pop()
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    q = (x + dx, y + dy)
                    if q in reste: reste.discard(q); t.add(q); pile.append(q)
        out.append(t)
    return out

constantes = []
# 1. Les sourcils : les pixels clairs (R > 140) au-dessus de chaque œil ; le
#    masque est dilaté de 2 px pour emporter l'ombre et l'anticrénelage, puis
#    fondu sur 2 px de plus.
for nom, (zx0, zx1, zy0, zy1) in (('g', (480, 620, 440, 545)), ('d', (740, 880, 380, 450))):
    pts = set((x, y) for y in range(zy0, zy1) for x in range(zx0, zx1) if pix(x, y)[0] > 140 and pix(x, y)[3] > 200)
    # seulement le sourcil, sa plus grande tache : la zone du sourcil droit
    # attrapait aussi un bout du reflet de la sphère, qui flottait sur le
    # front une fois le visage redressé et les sourcils mobiles (30/10/2026)
    pts = max(taches(pts), key=len)
    xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    M = 10; bx0 = x0 - M; by0 = y0 - M; bw = x1 - x0 + 1 + 2 * M; bh = y1 - y0 + 1 + 2 * M
    cx = (x0 + x1) / 2; cy = (y0 + y1) / 2; rx = (x1 - x0) / 2 + 5; ry = (y1 - y0) / 2 + 5
    dist = {}
    for (x, y) in pts: dist[(x, y)] = 0
    for k in (1, 2, 3, 4):
        front = [p for p, dd in dist.items() if dd == k - 1]
        for (x, y) in front:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    q = (x + dx, y + dy)
                    if q not in dist: dist[q] = k
    spr = bytearray(bw * bh * 4)
    for y in range(bh):
        for x in range(bw):
            X = bx0 + x; Y = by0 + y; o = (y * bw + x) * 4; dd = dist.get((X, Y))
            if dd is None: continue
            a = 1.0 if dd <= 2 else (.5 if dd == 3 else .2)
            p = pix(X, Y); spr[o:o+3] = bytes(p[:3]); spr[o+3] = int(round(255 * a))
    ecrire_png(os.path.join(OUT, 'sourcil-%s.png' % nom), bw, bh, spr)
    ecrire_png(os.path.join(OUT, 'sourcil-%s-L.png' % nom), bw, bh, membrane(bx0, by0, bw, bh, cx, cy, rx, ry))
    constantes.append("{ nom: '%s', x0: %d, y0: %d, w: %d, h: %d, cx: %.1f, cy: %.1f }" % (nom, bx0, by0, bw, bh, cx, cy))
    print('sourcil %s : %d px, x %d..%d, y %d..%d' % (nom, len(pts), x0, x1, y0, y1))

# 2. La bouche : le sourire blanc, son profil colonne par colonne, et la peau dessous.
pts = [(x, y) for y in range(640, 710) for x in range(660, 780) if min(pix(x, y)[:3]) > 200 and pix(x, y)[3] > 200]
xs = [p[0] for p in pts]; ys = [p[1] for p in pts]
x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
cols = {}
for x, y in pts: cols.setdefault(x, []).append(y)
cx = (x0 + x1) / 2; cy = (y0 + y1) / 2
prof_x = []; prof_h = []; prof_b = []
for x in range(x0, x1 + 1, 2):
    v = cols.get(x) or cols.get(x + 1) or cols.get(x - 1)
    if not v: continue
    prof_x.append(round(x - cx, 1)); prof_h.append(round(min(v) - .5 - cy, 1)); prof_b.append(round(max(v) + .5 - cy, 1))
M = 12; bx0 = x0 - M; by0 = y0 - M; bw = x1 - x0 + 1 + 2 * M; bh = y1 - y0 + 1 + 2 * M
ecrire_png(os.path.join(OUT, 'bouche-L.png'), bw, bh, membrane(bx0, by0, bw, bh, cx, cy, (x1 - x0) / 2 + 6, (y1 - y0) / 2 + 6))
print('bouche : %d px, x %d..%d, y %d..%d, centre (%.1f, %.1f)' % (len(pts), x0, x1, y0, y1, cx, cy))
print('\nconst SOURCILS = [' + ', '.join(constantes) + '];')
print("const BOUCHE = { cx: %.1f, cy: %.1f, L: { x0: %d, y0: %d, w: %d, h: %d }, x: [%s], haut: [%s], bas: [%s] };" % (cx, cy, bx0, by0, bw, bh, ', '.join(str(v) for v in prof_x), ', '.join(str(v) for v in prof_h), ', '.join(str(v) for v in prof_b)))
