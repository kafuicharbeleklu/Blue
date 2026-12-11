# Les calques du nouveau Blue, au format du moteur (cadre 1254 x 1254), tirés des planches du propriétaire :
#   « Cute Blue Character Parts Sheet.png » (damier peint, retiré par sa couleur) : le corps, la pousse, les deux mains, le blanc
#       de l'œil, l'iris, le sourcil, le sourire ;
#   « Blue Creature Expression Sheet.png » (vraie transparence), la case sans visage : ses proportions (les nombres ci-dessous).
# Rien n'est redessiné : chaque calque est fait des pixels des planches, mis à l'échelle et posés aux proportions de la grille.
# Il ne porte plus de voile (le propriétaire, 11/12/2026).
# Écrit dans <sortie> : corps-vierge.png, petales.png, oeil-{g,d}-{S,I}.png, sourcil-{g,d}.png, main-{g,d}.png, et corps.png
# (le Blue entier, au repos : l'image des icônes). Avec --essai <dossier> : les pièces, les mesures et la comparaison à la grille.
# python outils-image/nouveau-blue.py <dossier des planches> assets [--essai <dossier>]   (il lui faut numpy et Pillow)
import sys, os, json
from collections import deque
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)
ESSAI = sys.argv[sys.argv.index('--essai') + 1] if '--essai' in sys.argv else None
if ESSAI: os.makedirs(ESSAI, exist_ok=True)
T = 1254                                   # le cadre du moteur
CX, CY, D = 640.0, 628.0, 580.0            # le centre du corps et sa largeur dans le cadre
# le corps dans la case 1 de la grille : une ellipse, plus large que haute
GX, GY, GA, GB = 264.0, 230.0, 165.0, 151.5
S = D / (2 * GA)                           # de la case au cadre
RY = GB * S
def cadre(x, y): return CX + (x - GX) * S, CY + (y - GY) * S

P = np.asarray(Image.open(os.path.join(SRC, 'Cute Blue Character Parts Sheet.png')).convert('RGB')).astype(float)
chroma = P.max(2) - P.min(2); lum = P.mean(2)

def plus_grande(m):
    """la plus grande tache d'un masque booléen"""
    h, w = m.shape; vu = np.zeros_like(m); best = None
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            if m[y, x] and not vu[y, x]:
                q = deque([(y, x)]); vu[y, x] = True; pts = []
                while q:
                    cy, cx = q.popleft(); pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not vu[ny, nx]: vu[ny, nx] = True; q.append((ny, nx))
                if best is None or len(pts) > len(best): best = pts
    r = np.zeros_like(m)
    for y, x in best: r[y, x] = True
    return r

def plein(m):
    """le masque et tout ce qu'il enferme"""
    h, w = m.shape; dehors = np.zeros_like(m); q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if not m[y, x] and not dehors[y, x]: dehors[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not m[y, x] and not dehors[y, x]: dehors[y, x] = True; q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not m[ny, nx] and not dehors[ny, nx]: dehors[ny, nx] = True; q.append((ny, nx))
    return ~dehors

def piece(boite, alpha_de, ronge=1, remplir=True):
    """une pièce de la planche : son alpha par la couleur, sa plus grande tache, l'intérieur plein, le liseré du damier rongé"""
    x0, y0, x1, y1 = boite; rgb = P[y0:y1, x0:x1]; a = np.clip(alpha_de(chroma[y0:y1, x0:x1], lum[y0:y1, x0:x1], rgb), 0, 1)
    m = plus_grande(a > .5)
    if remplir: m = plein(m)
    garde = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
    a = np.where(m & remplir, 1.0, a) * garde
    if ronge:
        a = np.asarray(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * ronge + 1))).astype(float) / 255
    # la couleur du bord débarrassée du damier (blanc et gris clair : 240 en moyenne)
    c = np.clip(240 + (rgb - 240) / np.maximum(a, .15)[..., None], 0, 255)
    c = np.where((a > .98)[..., None], rgb, c)
    im = Image.fromarray(np.dstack([c, a * 255]).astype(np.uint8), 'RGBA')
    b = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    return im.crop(b)

sature = lambda ch, lu, rgb: (ch - 95) / 50.0                       # la fourrure bleue, la pousse : des couleurs franches
sombre = lambda ch, lu, rgb: np.maximum((ch - 40) / 40.0, (150 - lu) / 50.0)
PIECES = {
    'corps': piece((30, 70, 660, 700), sature, 1), 'pousse': piece((750, 60, 1060, 300), sature, 1),
    'main-g': piece((20, 735, 240, 935), sature, 1), 'main-d': piece((340, 735, 565, 935), sature, 1),
    'iris': piece((760, 735, 950, 925), sombre, 1), 'sourcil': piece((1055, 722, 1212, 792), lambda ch, lu, rgb: (ch - 60) / 50.0, 0),
    'sourire': piece((45, 1040, 185, 1110), lambda ch, lu, rgb: (170 - lu) / 60.0, 0),
    'ferme': piece((990, 795, 1225, 900), lambda ch, lu, rgb: (170 - lu) / 60.0, 0)}
# le blanc de l'œil : un disque blanc cerclé de lavande, que la couleur ne sépare pas du damier ; son cercle est ajusté sur le liseré
x0, y0, x1, y1 = 570, 735, 760, 925
ys, xs = np.where((chroma[y0:y1, x0:x1] > 22) & (lum[y0:y1, x0:x1] > 120))
bx, by, br = 665.0 - x0, 828.0 - y0, 83.0
for tol in (12, 8, 5, 4, 3):
    d = np.sqrt((xs - bx) ** 2 + (ys - by) ** 2); ok = np.abs(d - br) < tol
    # le cercle des moindres carrés sur les points du liseré
    A = np.c_[2 * xs[ok], 2 * ys[ok], np.ones(ok.sum())]; sol = np.linalg.lstsq(A, xs[ok] ** 2 + ys[ok] ** 2, rcond=None)[0]
    bx, by = sol[0], sol[1]; br = np.sqrt(sol[2] + bx ** 2 + by ** 2)
yy, xx = np.mgrid[0:y1 - y0, 0:x1 - x0]; dist = np.sqrt((xx - bx) ** 2 + (yy - by) ** 2)
ab = np.clip(br + 1.5 - dist, 0, 1)
blanc = Image.fromarray(np.dstack([P[y0:y1, x0:x1], ab * 255]).astype(np.uint8), 'RGBA')
PIECES['blanc'] = blanc.crop(blanc.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox())
print('blanc : centre', round(bx + x0, 1), round(by + y0, 1), 'rayon', round(br, 1))
print({n: p.size for n, p in PIECES.items()})
if ESSAI:
    for n, p in PIECES.items(): p.save(os.path.join(ESSAI, 'piece-' + n + '.png'))

def taille(p, w, h=None):
    h = h if h else p.size[1] * w / p.size[0]; return p.resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS)
def vide(): return Image.new('RGBA', (T, T), (0, 0, 0, 0))

M = {'cadre': T, 'disque': {'x': CX, 'y': CY, 'rx': D / 2, 'ry': round(RY, 1)}}

# --- le corps : la boule de la planche, à la largeur et à la hauteur du corps de la grille
corps = vide(); c = taille(PIECES['corps'], D + 10, 2 * RY + 10); corps.alpha_composite(c, (round(CX - c.size[0] / 2), round(CY - c.size[1] / 2)))
corps.save(os.path.join(OUT, 'corps-vierge.png'))

# --- la pousse : ses deux feuilles, au sommet de la tête ; son pied est le pivot
px0, py0 = cadre(205, 5); pw = (306 - 205) * S
pousse = vide(); c = taille(PIECES['pousse'], pw); pousse.alpha_composite(c, (round(px0), round(py0)))
pousse.save(os.path.join(OUT, 'petales.png'))
a = np.asarray(c.getchannel('A')); bas = np.where(a[-6:].max(0) > 128)[0]
M['pousse'] = {'pied': {'x': round(px0 + (bas.mean() if len(bas) else c.size[0] * .65), 1), 'y': round(py0 + c.size[1] - 4, 1)}, 'boite': [round(px0), round(py0), c.size[0], c.size[1]]}

# --- les yeux : le blanc (S) et l'iris (I), dans la même boîte ; l'iris, plus petit que le blanc, regarde un peu vers le nez
RB = 46 * S                                   # le rayon du blanc dans le cadre
RI = RB * .85                                 # celui de l'iris
EX, EY = 72 * S, -35.5 * S                    # l'écart d'un œil au centre du corps
VERS = 13 * S                                 # l'iris au repos, vers le nez
bo = int(round(RB + 6)) * 2
YEUX = []
for nom, cote in (('g', -1), ('d', 1)):
    cx, cy = CX + cote * EX, CY + EY
    x0, y0 = round(cx - bo / 2), round(cy - bo / 2)
    s_ = Image.new('RGBA', (bo, bo), (0, 0, 0, 0)); b_ = taille(PIECES['blanc'], 2 * RB + 2); s_.alpha_composite(b_, (round(cx - x0 - b_.size[0] / 2), round(cy - y0 - b_.size[1] / 2)))
    i_ = Image.new('RGBA', (bo, bo), (0, 0, 0, 0)); ir = taille(PIECES['iris'], 2 * RI); i_.alpha_composite(ir, (round(cx - cote * VERS - x0 - ir.size[0] / 2), round(cy + 2 * S - y0 - ir.size[1] / 2)))
    s_.save(os.path.join(OUT, 'oeil-%s-S.png' % nom)); i_.save(os.path.join(OUT, 'oeil-%s-I.png' % nom))
    YEUX.append({'nom': nom, 'x0': x0, 'y0': y0, 'w': bo, 'h': bo, 'cx': round(cx, 1), 'cy': round(cy, 1), 'rx': round(RB, 1), 'ry': round(RB, 1), 'icx': round(cx, 1), 'icy': round(cy, 1), 'irx': round(RB * .965, 1), 'iry': round(RB * .965, 1)})
M['yeux'] = YEUX

# --- les sourcils : celui de la planche à gauche, son miroir à droite
SW = 44 * S; SX, SY = 75 * S, -104 * S
SOURCILS = []
for nom, cote in (('g', -1), ('d', 1)):
    s_ = taille(PIECES['sourcil'], SW)
    if cote > 0: s_ = s_.transpose(Image.FLIP_LEFT_RIGHT)
    cx, cy = CX + cote * SX, CY + SY; x0, y0 = round(cx - s_.size[0] / 2), round(cy - s_.size[1] / 2)
    s_.save(os.path.join(OUT, 'sourcil-%s.png' % nom))
    SOURCILS.append({'nom': nom, 'x0': x0, 'y0': y0, 'w': s_.size[0], 'h': s_.size[1], 'cx': round(cx, 1), 'cy': round(cy, 1)})
M['sourcils'] = SOURCILS

# --- les mains : chacune des deux boules de la planche, éclaircie comme celles de la grille, à la taille de celles-ci
MW = 86 * S
MAINS = []
for nom, cote in (('g', -1), ('d', 1)):
    m_ = taille(PIECES['main-' + nom], MW); a = np.asarray(m_).astype(float)
    a[..., :3] = a[..., :3] + (255 - a[..., :3]) * .12
    m_ = Image.fromarray(a.astype(np.uint8), 'RGBA'); m_.save(os.path.join(OUT, 'main-%s.png' % nom))
    MAINS.append({'nom': nom, 'w': m_.size[0], 'h': m_.size[1]})
M['mains'] = MAINS

# --- la bouche : le profil du sourire (son haut et son bas tous les 2 px depuis son centre), à la largeur de celui de la grille
so = taille(PIECES['sourire'], 88); a = np.asarray(so.getchannel('A')) > 110
xs = list(range(-43, 44, 2)); haut, bas = [], []
cxs = so.size[0] / 2; cys = None
cols = [np.where(a[:, int(min(so.size[0] - 1, max(0, round(cxs + x))))])[0] for x in xs]
milieu = cols[len(cols) // 2]; cys = (milieu.min() + milieu.max()) / 2 if len(milieu) else so.size[1] / 2
prec = (0, 1)
for col in cols:
    if len(col): prec = (col.min() - cys, col.max() + 1 - cys)
    haut.append(round(prec[0], 1)); bas.append(round(prec[1], 1))
# les bouts : rattrapés depuis l'intérieur
for i in range(len(xs) // 2 - 1, -1, -1):
    if not len(cols[i]): haut[i], bas[i] = haut[i + 1], haut[i + 1] + 1
arr = np.asarray(PIECES['sourire']).astype(float); op = arr[..., 3] > 200
M['bouche'] = {'cx': CX, 'cy': round(CY + 10 * S, 1), 'x': xs, 'haut': haut, 'bas': bas, 'trait': [int(v) for v in arr[op][:, :3].mean(0)]}
if ESSAI: json.dump(M, open(os.path.join(ESSAI, 'mesures.json'), 'w'), indent=1, default=float)

# --- le Blue entier, au repos : l'image des icônes (la zone de notification, l'application)
def remonte(visage=True):
    f = vide(); f.alpha_composite(corps)
    if visage:
        for e_ in YEUX:
            f.alpha_composite(Image.open(os.path.join(OUT, 'oeil-%s-S.png' % e_['nom'])), (e_['x0'], e_['y0']))
            i_ = Image.open(os.path.join(OUT, 'oeil-%s-I.png' % e_['nom'])); m_ = Image.new('L', i_.size, 0)
            ImageDraw.Draw(m_).ellipse((e_['icx'] - e_['x0'] - e_['irx'], e_['icy'] - e_['y0'] - e_['iry'], e_['icx'] - e_['x0'] + e_['irx'], e_['icy'] - e_['y0'] + e_['iry']), fill=255)
            i_.putalpha(Image.fromarray((np.asarray(i_.getchannel('A')).astype(float) * np.asarray(m_) / 255).astype(np.uint8))); f.alpha_composite(i_, (e_['x0'], e_['y0']))
        for s_ in SOURCILS: f.alpha_composite(Image.open(os.path.join(OUT, 'sourcil-%s.png' % s_['nom'])), (s_['x0'], s_['y0']))
        f.alpha_composite(so, (round(M['bouche']['cx'] - so.size[0] / 2), round(M['bouche']['cy'] - cys)))
    # ses mains là où le moteur les pose au repos (MAINS dans src/blue.js : rayon 327, angle 0,1, un peu aplaties)
    for m2, cote in zip(MAINS, (-1, 1)):
        im = Image.open(os.path.join(OUT, 'main-%s.png' % m2['nom'])); im = im.resize((im.size[0], round(im.size[1] * .84)), Image.LANCZOS)
        f.alpha_composite(im, (round(CX + cote * 325.4 - im.size[0] / 2), round(CY + 32.6 - im.size[1] / 2)))
    f.alpha_composite(pousse)
    return f
r = remonte(); r.save(os.path.join(OUT, 'corps.png'))
if ESSAI:
    G = Image.open(os.path.join(SRC, 'Blue Creature Expression Sheet.png')).convert('RGBA')
    case2 = G.crop((512, 0, 1024, 384)); case1 = G.crop((0, 0, 512, 384))
    k = (2 * GA * 2) / D
    def vue_de(f): c = f.crop((274, 228, 1054, 960)); return c.resize((round(c.size[0] * k), round(c.size[1] * k)), Image.LANCZOS)
    for nom, ref, f in (('compare', case2, r), ('compare-vierge', case1, remonte(False))):
        vue = Image.new('RGBA', (1024 + 900, 840), (38, 38, 36, 255))
        vue.alpha_composite(ref.resize((1024, 768), Image.LANCZOS), (0, 36)); vue.alpha_composite(vue_de(f), (1024, 0))
        vue.convert('RGB').resize((1443, 630), Image.LANCZOS).save(os.path.join(ESSAI, nom + '.png'))
print('ok', M['pousse'])
