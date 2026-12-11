# Les accessoires de Blue (lot 16b), découpés de la planche du propriétaire
# « Planche d’accessoires 3D lumineux pour personnages mignons.png » (un fond bleu nuit, retiré par sa couleur).
# 26 des 35 entrent : les deux cœurs sont écartés par sa règle, le livre et le sac portent un logo tiers, une étoile est
# en double, et quatre sont dessinés de trois quarts (les lunettes 3D, les deux casques audio, le casque d'astronaute).
# Rien n'est redessiné ; les lunettes de soleil retrouvent leurs verres sombres, que la couleur du fond emportait.
# Écrit dans <sortie> : acc-<nom>.png, un par accessoire.
# python outils-image/accessoires-blue.py <dossier des planches> assets   (il lui faut numpy et Pillow)
import sys, os, warnings
from collections import deque
import numpy as np
from PIL import Image, ImageFilter
SRC, OUT = sys.argv[1], sys.argv[2]; os.makedirs(OUT, exist_ok=True)

def fond(a):
    # le fond de la planche, estimé par blocs là où elle est sombre, puis étendu et adouci
    h, w, _ = a.shape; B = 32; gh, gw = (h + B - 1) // B, (w + B - 1) // B
    g = np.full((gh, gw, 3), np.nan); lum = a.mean(axis=2)
    for i in range(gh):
        for j in range(gw):
            blk = a[i*B:(i+1)*B, j*B:(j+1)*B].reshape(-1, 3); l = lum[i*B:(i+1)*B, j*B:(j+1)*B].reshape(-1)
            s = blk[l < 32]
            if len(s) > B * B * 0.4: g[i, j] = np.median(s, axis=0)
    for _ in range(64):
        vide = np.isnan(g[..., 0])
        if not vide.any(): break
        p = np.pad(g, ((1, 1), (1, 1), (0, 0)), constant_values=np.nan)
        with np.errstate(all='ignore'), warnings.catch_warnings():
            warnings.simplefilter('ignore'); moy = np.nanmean(np.stack([p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]]), axis=0)
        g[vide] = moy[vide]
    g = np.nan_to_num(g, nan=10.0)
    return np.asarray(Image.fromarray(np.clip(g, 0, 255).astype(np.uint8)).resize((w, h), Image.BILINEAR).filter(ImageFilter.GaussianBlur(24))).astype(float)

def detoure(fichier):
    a = np.asarray(Image.open(os.path.join(SRC, fichier)).convert('RGB')).astype(float); f = fond(a)
    d = np.sqrt(((a - f) ** 2).sum(axis=2)); alpha = np.clip((d - 8) / 70.0, 0, 1)
    return np.clip(f + (a - f) / np.maximum(alpha, 1e-3)[..., None], 0, 255), alpha

def taches(masque):
    h, w = masque.shape; vu = np.zeros_like(masque, dtype=bool); out = []
    for y in range(h):
        for x in range(w):
            if masque[y, x] and not vu[y, x]:
                q = deque([(y, x)]); vu[y, x] = True; pts = []
                while q:
                    cy, cx = q.popleft(); pts.append((cy, cx))
                    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and masque[ny, nx] and not vu[ny, nx]: vu[ny, nx] = True; q.append((ny, nx))
                out.append(pts)
    return out

def garder(c, alpha, boite, part, seuil=100):
    # dans la boîte : les taches qui pèsent au moins `part` de la plus grande, avec leur lueur
    x0, y0, x1, y1 = boite; al = alpha[y0:y1, x0:x1].copy(); cc = c[y0:y1, x0:x1]; h, w = al.shape
    petit = np.asarray(Image.fromarray((al * 255).astype(np.uint8)).resize((max(1, w // 2), max(1, h // 2)), Image.BILINEAR)) > seuil
    ts = taches(petit); gros = max(len(t) for t in ts); m = np.zeros(petit.shape, dtype=np.uint8)
    for t in ts:
        if len(t) >= gros * part:
            for y, x in t: m[y, x] = 255
    g = np.asarray(Image.fromarray(m).resize((w, h), Image.NEAREST).filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.GaussianBlur(5))).astype(float) / 255
    im = Image.fromarray(np.dstack([cc, al * g * 255]).astype(np.uint8), 'RGBA')
    return im.crop(im.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox())

def verres(im):
    # tout pixel transparent qui ne touche pas le bord de l'image est un verre : il redevient sombre
    a = np.asarray(im).astype(np.float64); H, W = a.shape[:2]
    vide = a[..., 3] < 40; dehors = np.zeros((H, W), bool); q = deque()
    for x in range(W):
        for y in (0, H - 1):
            if vide[y, x] and not dehors[y, x]: dehors[y, x] = True; q.append((y, x))
    for y in range(H):
        for x in (0, W - 1):
            if vide[y, x] and not dehors[y, x]: dehors[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < H and 0 <= nx < W and vide[ny, nx] and not dehors[ny, nx]: dehors[ny, nx] = True; q.append((ny, nx))
    v = np.asarray(Image.fromarray(((vide & ~dehors) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 0
    k = (1 - a[..., 3] / 255)[..., None] * v[..., None]
    a[..., :3] = a[..., :3] * (1 - k) + np.array([22, 24, 38.]) * k; a[..., 3] = np.maximum(a[..., 3], v * 232)
    return Image.fromarray(a.astype(np.uint8), 'RGBA')

# le nom du fichier, et sa boîte dans la planche (1536 × 1024)
ACC = [('beret', (30, 50, 295, 240)), ('couronne', (310, 50, 500, 210)), ('lunettes-rondes', (515, 80, 750, 210)), ('lunettes-soleil', (770, 90, 1005, 185)),
       ('etoile', (45, 265, 195, 405)), ('planete', (228, 258, 470, 410)), ('lune', (490, 252, 640, 405)), ('baguette-etoile', (690, 228, 820, 435)), ('baguette-magique', (870, 228, 1012, 436)),
       ('cape-violette', (992, 268, 1248, 436)), ('cape-rouge', (1254, 278, 1485, 432)), ('echarpe-bleue', (30, 434, 252, 602)), ('echarpe-rayee', (262, 440, 474, 612)),
       ('noeud-rouge', (488, 456, 660, 570)), ('noeud-rose', (676, 454, 874, 578)), ('ailes', (886, 464, 1114, 594)), ('aureole', (1120, 482, 1306, 588)), ('antennes', (1315, 444, 1514, 600)),
       ('notes', (718, 616, 890, 762)), ('fusee', (908, 606, 1058, 775)), ('lunettes-etoiles', (1088, 638, 1314, 756)), ('appareil-photo', (1330, 614, 1508, 770)),
       ('casquette', (22, 788, 268, 980)), ('fleur', (288, 794, 458, 964)), ('gobelet', (1188, 782, 1316, 970)), ('pot', (1358, 802, 1494, 974))]
c, alpha = detoure('Planche d’accessoires 3D lumineux pour personnages mignons.png')
for nom, boite in ACC:
    im = garder(c, alpha, boite, .05)
    if nom == 'lunettes-soleil': im = verres(im)
    im.save(os.path.join(OUT, 'acc-' + nom + '.png'))
print(len(ACC), 'accessoires')
