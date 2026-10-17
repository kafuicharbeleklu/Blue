# Découpe Blue.png en trois couches sans laisser de jour entre elles.
#
# La première découpe (decoupe-blue.ps1) classait chaque pixel dans une couche
# et une seule : le bord anti-crénelé de la vague restait dans le corps, les
# pixels du bord du corps partaient avec les nageoires et les pétales. Dès que
# les couches bougeaient, un filet transparent apparaissait entre elles et le
# fond noir de l'île passait au travers (le propriétaire : « des traits noirs »).
#
# Ici : le corps garde tout son disque (rayon mesuré), reconstitué sous ce qui
# le recouvre ; l'enveloppe et les pétales prennent leurs pixels avec une marge
# de deux pixels, et l'enveloppe recouvre en plus le bord du corps à la base des
# nageoires. Deux couches peuvent partager un pixel ; aucune ne laisse de trou.
import struct, zlib, sys, os, math, base64

# Lancer : python -I outils-image/decoupe-blue.py ; lit Blue.png à côté, écrit
# corps.png, enveloppe.png et petales.png dans assets/.
ICI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ICI, 'Blue.png')
OUT = os.path.normpath(os.path.join(ICI, '..', 'assets'))

def lire_png(chemin):
    d = open(chemin, 'rb').read()
    assert d[:8] == b'\x89PNG\r\n\x1a\n'
    p = 8; idat = []; w = h = ct = bd = il = None
    while p < len(d):
        n, = struct.unpack('>I', d[p:p+4]); typ = d[p+4:p+8]; corps = d[p+8:p+8+n]; p += 12 + n
        if typ == b'IHDR': w, h, bd, ct, _, _, il = struct.unpack('>IIBBBBB', corps)
        elif typ == b'IDAT': idat.append(corps)
        elif typ == b'IEND': break
    assert bd == 8 and ct in (2, 6) and il == 0, (bd, ct, il)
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
            for i in range(stride):
                a = row[i-bpp] if i >= bpp else 0
                row[i] = (row[i] + ((a + prev[i]) >> 1)) & 255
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
CX, CY = 640, 620
def pix(x, y):
    o = (y * W + x) * 4; return PX[o], PX[o+1], PX[o+2], PX[o+3]

# 1. Le rayon du corps, mesuré sur des rayons où rien ne dépasse de la sphère
rayons = {}
for ang in range(30, 151, 15):
    a = math.radians(ang); r_bord = 0
    for r in range(250, 420):
        x = int(round(CX + r * math.cos(a))); y = int(round(CY - r * math.sin(a)))
        if pix(x, y)[3] > 128: r_bord = r
    rayons[ang] = r_bord
print('rayon du bord par angle :', rayons)
# un cercle ajusté (moindres carrés, forme algébrique) sur les six mesures
# propres, de 30° à 105° : le corps n'est pas centré sur l'ancre (640, 620)
pts = [(CX + rayons[a] * math.cos(math.radians(a)), CY - rayons[a] * math.sin(math.radians(a))) for a in range(30, 106, 15)]
M = [[0.0] * 4 for _ in range(3)]
for (x, y) in pts:
    row = [x, y, 1.0]; b = -(x * x + y * y)
    for i in range(3):
        for j in range(3): M[i][j] += row[i] * row[j]
        M[i][3] += row[i] * b
for i in range(3):
    piv = M[i][i]
    for j in range(i, 4): M[i][j] /= piv
    for k in range(3):
        if k != i:
            f = M[k][i]
            for j in range(i, 4): M[k][j] -= f * M[i][j]
D, E, F = M[0][3], M[1][3], M[2][3]
FX, FY = -D / 2, -E / 2; FR = math.sqrt(FX * FX + FY * FY - F)
print('cercle ajusté : centre (%.1f, %.1f), rayon %.1f' % (FX, FY, FR))
RB = FR + 1.5
def dist(x, y): return math.hypot(x - FX, y - FY)

# 2. Les masques
N = W * H
petale = bytearray(N); vague = bytearray(N); dehors = bytearray(N); bande = bytearray(N)
for y in range(H):
    for x in range(W):
        o = (y * W + x) * 4; r, g, b, al = PX[o], PX[o+1], PX[o+2], PX[o+3]
        if al < 8 or y >= 960: continue
        i = y * W + x; d = dist(x, y)
        if y < 440 and x < 540 and r > 170 and g > 140 and b < 130: petale[i] = 1; continue
        clair = (g > 120 and b > 170 and r < 200 and (g + b) / 2 > r + 35) or (r > 130 and b > 205 and g > 125 and r < 215)
        if d > RB + 1:
            if y >= 440: dehors[i] = 1
        else:
            # dans le disque, la vague : ce qui est clair sous la ligne 700, et
            # tout ce qui est sous la ligne 770, où le bas du corps est caché
            if (y >= 700 and clair) or y >= 770: vague[i] = 1
            # plus de bande de recouvrement à la base des nageoires : elle portait
            # l'ombre du bord du corps, qui se redessinait en arc sur la joue dès
            # que l'enveloppe traînait (les « traits noirs »). C'est le dessin qui
            # ferme le jour : l'enveloppe est posée derrière le corps (les
            # nageoires), puis devant lui dans son disque (la vague).
            pass

def dilater(m, x0, y0, x1, y1, k=2):
    t = bytearray(m)
    for y in range(y0, y1):
        for x in range(x0, x1):
            i = y * W + x
            if not m[i]:
                for dx in range(-k, k + 1):
                    if m[i + dx]: t[i] = 1; break
    u = bytearray(t)
    for y in range(y0, y1):
        for x in range(x0, x1):
            i = y * W + x
            if not t[i]:
                for dy in range(-k, k + 1):
                    if t[i + dy * W]: u[i] = 1; break
    return u
petale2 = dilater(petale, 280, 200, 560, 460)
vague2 = dilater(vague, 260, 680, 1070, 965)

# 3. Les couches
corps = bytearray(N * 4); env = bytearray(N * 4); pet = bytearray(N * 4)
nC = nE = nP = nI = 0
for y in range(H):
    for x in range(W):
        i = y * W + x; o = i * 4
        if PX[o+3] < 8: continue
        d = dist(x, y)
        if petale2[i]: pet[o:o+4] = PX[o:o+4]; nP += 1
        if vague2[i] or dehors[i] or bande[i]: env[o:o+4] = PX[o:o+4]; nE += 1
        if d <= RB + 1 and y < 960:
            if not (petale2[i] or vague2[i]): corps[o:o+4] = PX[o:o+4]; nC += 1
# la peau sous la vague : la couleur du corps juste au-dessus, colonne par colonne ;
# sous les pétales : celle juste au-dessous
for x in range(W):
    dernier = None
    for y in range(H):
        i = y * W + x; o = i * 4
        if corps[o+3] > 200 and not (vague2[i] or petale2[i]): dernier = corps[o:o+4]
        elif vague2[i] and dist(x, y) <= RB + 1 and dernier is not None:
            corps[o:o+3] = dernier[:3]; corps[o+3] = 255; nI += 1
    dernier = None
    for y in range(H - 1, -1, -1):
        i = y * W + x; o = i * 4
        if corps[o+3] > 200 and not (vague2[i] or petale2[i]): dernier = corps[o:o+4]
        elif petale2[i] and not vague2[i] and dist(x, y) <= RB + 1 and dernier is not None:
            corps[o:o+3] = dernier[:3]; corps[o+3] = 255; nI += 1
print('corps %d px (dont %d reconstitués) · enveloppe %d px · pétales %d px' % (nC, nI, nE, nP))
ecrire_png(os.path.join(OUT, 'corps.png'), W, H, corps)
ecrire_png(os.path.join(OUT, 'enveloppe.png'), W, H, env)
ecrire_png(os.path.join(OUT, 'petales.png'), W, H, pet)
print('écrit')
