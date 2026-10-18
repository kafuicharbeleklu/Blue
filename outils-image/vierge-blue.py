# Le corps de Blue sans son visage, pour qu'il le porte de face et tourne la tête.
#
# Dans Blue.png, Blue est de trois quarts : son visage, peint sur le corps, est
# décalé vers sa gauche et penché d'environ 15°, et il ne pouvait ni se
# redresser ni bouger. Ici, la peau est reconstituée (la même membrane que
# visage-blue.py : chaque pixel moyenne le bord de la zone, pondéré par
# l'inverse du carré de la distance) sur ses deux yeux, leurs plis de paupière,
# ses sourcils, sa bouche et ses joues roses. Le module repose ensuite ses vrais yeux, sourcils
# et bouche (les couches de yeux-blue.ps1 et visage-blue.py) où il veut : de
# face, et déplacés quand il tourne la tête. Rien n'est redessiné.
#
# Lancer : python -I outils-image/vierge-blue.py ; lit assets/corps.png, écrit
# assets/corps-vierge.png.
import struct, zlib, math, os

ICI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(ICI, '..', 'assets', 'corps.png'))
OUT = os.path.normpath(os.path.join(ICI, '..', 'assets', 'corps-vierge.png'))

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

# les zones : les yeux avec leur pli de paupière, les sourcils, la bouche
# (centres et rayons tirés des mesures de yeux-blue.ps1 et visage-blue.py)
ZONES = [
    ('œil gauche', 579, 614, 96, 100),
    ('œil droit', 826, 548, 94, 104),
    ('sourcil gauche', 541.5, 496.5, 52, 40),
    ('sourcil droit', 821, 401, 75, 38),
    ('bouche', 720, 673, 62, 42),
    # les joues roses, peintes pour le visage de trois quarts : redressé, elles
    # tomberaient à côté (et le propriétaire ne veut pas de rougeur)
    ('joue gauche', 532, 708, 78, 52),
    ('joue droite', 902, 606, 64, 64),
]
for nom, cx, cy, rx, ry in ZONES:
    bx0 = int(cx - rx - 2); by0 = int(cy - ry - 2); bw = int(2 * rx + 5); bh = int(2 * ry + 5)
    peau = membrane(bx0, by0, bw, bh, cx, cy, rx - 10, ry - 10)
    for y in range(bh):
        o0 = ((by0 + y) * W + bx0) * 4
        PX[o0:o0 + bw * 4] = peau[y * bw * 4:(y + 1) * bw * 4]
    print(nom, ': peau reconstituée')

# le pied des pétales : de trois quarts, les pétales couvraient le haut gauche
# du bord, où l'image n'a qu'une bosse et des traînées ; de face ils sont posés
# au sommet, et ce bout de bord est refait avec le bord de la sphère pris
# 35° plus loin (tourné autour du centre), fondu sur 16° de chaque côté et vers l'intérieur.
DX, DY, DR = 646.3, 605.3, 308.7
A0, A1, DEC, FONDU = math.radians(-162), math.radians(-112), math.radians(55), math.radians(16)
SRC_PX = bytes(PX)
def echantillon(x, y):
    x0 = int(math.floor(x)); y0 = int(math.floor(y)); fx = x - x0; fy = y - y0; r = [0.0] * 4
    for (xx, yy, wgt) in ((x0, y0, (1 - fx) * (1 - fy)), (x0 + 1, y0, fx * (1 - fy)), (x0, y0 + 1, (1 - fx) * fy), (x0 + 1, y0 + 1, fx * fy)):
        o = (yy * W + xx) * 4; a = SRC_PX[o + 3] / 255.0
        for i in range(3): r[i] += SRC_PX[o + i] * a * wgt
        r[3] += a * wgt
    return [r[i] / r[3] if r[3] > 1e-6 else 0 for i in range(3)] + [r[3] * 255]
for Y in range(int(DY - DR - 30), int(DY)):
    for X in range(int(DX - DR - 30), int(DX)):
        dx = X - DX; dy = Y - DY; rr = math.hypot(dx, dy); a = math.atan2(dy, dx)
        if rr < 235 or rr > DR + 25 or a < A0 - FONDU or a > A1 + FONDU: continue
        m = 1.0 if A0 <= a <= A1 else 1 - min(abs(a - A0), abs(a - A1)) / FONDU
        m *= 1.0 if rr > 285 else ((rr - 235) / 50) ** 2
        b = a + DEC; q = echantillon(DX + rr * math.cos(b), DY + rr * math.sin(b))
        o = (Y * W + X) * 4
        for i in range(4): PX[o + i] = int(round(PX[o + i] * (1 - m) + q[i] * m))
print('pied des pétales : bord refait')
ecrire_png(OUT, W, H, PX)
print('écrit', OUT)
