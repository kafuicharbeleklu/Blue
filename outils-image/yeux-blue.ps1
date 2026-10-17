# Mesure les deux yeux peints de Blue.png et en tire, pour chacun, trois
# vignettes : S (l'oeil tel que peint, l'iris rempli de blanc), I (l'iris avec sa
# pupille et ses reflets, détouré), L (la paupière : la peau reconstituée par
# dessus l'oeil, pour cligner et pour les expressions). Les yeux restent ceux de
# l'image ; seul l'iris bouge.
Add-Type -AssemblyName System.Drawing
# Lancer depuis PowerShell : & docs\compagnon\yeux-blue.ps1 ; lit Blue.png a cote,
# ecrit les six vignettes dans assets\compagnon\ et imprime les mesures a reporter
# dans la constante YEUX de js\compagnon.js. (Pas de lettre accentuee hors des
# commentaires : PowerShell 5.1 lit ce fichier en ANSI.)
$src = Join-Path $PSScriptRoot 'Blue.png'
$out = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\assets'))
$bmp = New-Object System.Drawing.Bitmap $src
$W = $bmp.Width; $H = $bmp.Height
$rect = New-Object System.Drawing.Rectangle 0, 0, $W, $H
$data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$stride = $data.Stride; $n = $stride * $H
$px = New-Object byte[] $n
[System.Runtime.InteropServices.Marshal]::Copy($data.Scan0, $px, 0, $n)
$bmp.UnlockBits($data); $bmp.Dispose()

# 1. Les composantes blanches de la zone du visage : les deux plus grandes sont
#    les anneaux des yeux (les reflets sont des îlots, la bouche vient après).
$X0 = 480; $X1 = 920; $Y0 = 450; $Y1 = 720; $RW = $X1 - $X0; $RH = $Y1 - $Y0
$isW = New-Object bool[] ($RW * $RH)
for ($y = 0; $y -lt $RH; $y++) { for ($x = 0; $x -lt $RW; $x++) {
  $i = ($y + $Y0) * $stride + ($x + $X0) * 4
  if ($px[$i + 3] -gt 200 -and $px[$i] -gt 225 -and $px[$i + 1] -gt 225 -and $px[$i + 2] -gt 225) { $isW[$y * $RW + $x] = $true }
} }
$lab = New-Object int[] ($RW * $RH); $comps = @(); $id = 0
$q = New-Object System.Collections.Generic.Queue[int]
for ($s = 0; $s -lt $RW * $RH; $s++) {
  if (-not $isW[$s] -or $lab[$s] -ne 0) { continue }
  $id++; $lab[$s] = $id; $q.Enqueue($s); $cnt = 0; $mnx = $RW; $mxx = 0; $mny = $RH; $mxy = 0
  while ($q.Count -gt 0) {
    $c = $q.Dequeue(); $cnt++; $cx = $c % $RW; $cy = [math]::Floor($c / $RW)
    if ($cx -lt $mnx) { $mnx = $cx }; if ($cx -gt $mxx) { $mxx = $cx }; if ($cy -lt $mny) { $mny = $cy }; if ($cy -gt $mxy) { $mxy = $cy }
    if ($cx -gt 0) { $nb = $c - 1; if ($isW[$nb] -and $lab[$nb] -eq 0) { $lab[$nb] = $id; $q.Enqueue($nb) } }
    if ($cx -lt $RW - 1) { $nb = $c + 1; if ($isW[$nb] -and $lab[$nb] -eq 0) { $lab[$nb] = $id; $q.Enqueue($nb) } }
    if ($cy -gt 0) { $nb = $c - $RW; if ($isW[$nb] -and $lab[$nb] -eq 0) { $lab[$nb] = $id; $q.Enqueue($nb) } }
    if ($cy -lt $RH - 1) { $nb = $c + $RW; if ($isW[$nb] -and $lab[$nb] -eq 0) { $lab[$nb] = $id; $q.Enqueue($nb) } }
  }
  $comps += [pscustomobject]@{ id = $id; n = $cnt; x0 = $mnx + $X0; x1 = $mxx + $X0; y0 = $mny + $Y0; y1 = $mxy + $Y0 }
}
$rings = $comps | Sort-Object n -Descending | Select-Object -First 2 | Sort-Object x0
"composantes blanches : " + (($comps | Sort-Object n -Descending | Select-Object -First 5 | ForEach-Object { "$($_.n) px x $($_.x0)..$($_.x1) y $($_.y0)..$($_.y1)" }) -join ' | ')

# 2. Pour chaque anneau : l'intérieur non blanc atteint depuis le centre, c'est l'iris.
$yeux = @()
foreach ($r in $rings) {
  $bx0 = $r.x0; $bx1 = $r.x1; $by0 = $r.y0; $by1 = $r.y1; $BW = $bx1 - $bx0 + 1; $BH = $by1 - $by0 + 1
  $seen = New-Object bool[] ($BW * $BH)
  $scx = [math]::Floor(($bx0 + $bx1) / 2); $scy = [math]::Floor(($by0 + $by1) / 2)
  $s0 = ($scy - $by0) * $BW + ($scx - $bx0); $seen[$s0] = $true; $q.Clear(); $q.Enqueue($s0)
  $mnx = $BW; $mxx = 0; $mny = $BH; $mxy = 0; $cnt = 0
  while ($q.Count -gt 0) {
    $c = $q.Dequeue(); $cnt++; $cx = $c % $BW; $cy = [math]::Floor($c / $BW)
    if ($cx -lt $mnx) { $mnx = $cx }; if ($cx -gt $mxx) { $mxx = $cx }; if ($cy -lt $mny) { $mny = $cy }; if ($cy -gt $mxy) { $mxy = $cy }
    foreach ($d in @(@(-1, 0), @(1, 0), @(0, -1), @(0, 1))) {
      $nx = $cx + $d[0]; $ny = $cy + $d[1]
      if ($nx -lt 0 -or $ny -lt 0 -or $nx -ge $BW -or $ny -ge $BH) { continue }
      $nb = $ny * $BW + $nx; if ($seen[$nb]) { continue }
      $i = ($ny + $by0) * $stride + ($nx + $bx0) * 4
      $blanc = ($px[$i] -gt 225 -and $px[$i + 1] -gt 225 -and $px[$i + 2] -gt 225)
      if ($blanc) { continue }
      $seen[$nb] = $true; $q.Enqueue($nb)
    }
  }
  $yeux += [pscustomobject]@{ x0 = $bx0; x1 = $bx1; y0 = $by0; y1 = $by1; ix0 = $mnx + $bx0; ix1 = $mxx + $bx0; iy0 = $mny + $by0; iy1 = $mxy + $by0; irisPx = $cnt }
}
$yeux | ForEach-Object { "oeil : anneau x $($_.x0)..$($_.x1) y $($_.y0)..$($_.y1) · iris x $($_.ix0)..$($_.ix1) y $($_.iy0)..$($_.iy1) ($($_.irisPx) px)" }

# 3. Les vignettes.
function Lire($x, $y) { $i = $y * $stride + $x * 4; return @($px[$i], $px[$i + 1], $px[$i + 2], $px[$i + 3]) } # b g r a
# marge de 26 px : la paupière doit couvrir le halo clair qui entoure l'anneau
# (il dessinait un cercle autour de l'oeil fermé), soit 14 px au-delà de l'anneau
$M = 26; $json = @(); $k = 0
foreach ($e in $yeux) {
  $k++; $nom = if ($k -eq 1) { 'g' } else { 'd' }
  $bx0 = $e.x0 - $M; $by0 = $e.y0 - $M; $BW = $e.x1 - $e.x0 + 1 + 2 * $M; $BH = $e.y1 - $e.y0 + 1 + 2 * $M
  $cx = ($e.x0 + $e.x1) / 2; $cy = ($e.y0 + $e.y1) / 2; $rx = ($e.x1 - $e.x0) / 2 + .5; $ry = ($e.y1 - $e.y0) / 2 + .5
  $icx = ($e.ix0 + $e.ix1) / 2; $icy = ($e.iy0 + $e.iy1) / 2; $irx = ($e.ix1 - $e.ix0) / 2 + .5; $iry = ($e.iy1 - $e.iy0) / 2 + .5
  $S = New-Object byte[] ($BW * $BH * 4); $I = New-Object byte[] ($BW * $BH * 4); $L = New-Object byte[] ($BW * $BH * 4)
  # la paupière : la peau est lue sur le bord de l'ellipse (16 px au-delà de
  # l'anneau, au-delà du halo clair), un échantillon par degré moyenné sur 3 × 3 ;
  # chaque pixel intérieur fond la couleur du bord dans sa direction vers la
  # moyenne au centre. La paupière rejoint ainsi la peau exactement sur tout son
  # bord : quatre moyennes fondues en bilinéaire laissaient un cercle visible.
  # (la virgule lie plus fort que la division : parenthèses autour de chaque terme)
  # 48 échantillons du bord à 22 px au-delà de l'anneau ; l'intérieur est une
  # membrane : chaque pixel moyenne les 48, pondérés par l'inverse du carré de
  # la distance (un fondu vers la moyenne dessinait un cône depuis la lueur du
  # coin supérieur gauche). $w est banni : ce serait $W, la largeur de l'image.
  $NB = 48; $Bx = New-Object double[] $NB; $By = New-Object double[] $NB; $Bc = New-Object object[] $NB
  for ($j = 0; $j -lt $NB; $j++) {
    $ra = $j * 2 * [math]::PI / $NB; $Bx[$j] = $cx + ($rx + 22) * [math]::Cos($ra); $By[$j] = $cy + ($ry + 22) * [math]::Sin($ra)
    $bxi = [int][math]::Round($Bx[$j]); $byi = [int][math]::Round($By[$j]); $acc = @(0.0, 0.0, 0.0)
    for ($ddy = -1; $ddy -le 1; $ddy++) { for ($ddx = -1; $ddx -le 1; $ddx++) { $pp = Lire ($bxi + $ddx) ($byi + $ddy); $acc[0] += $pp[0]; $acc[1] += $pp[1]; $acc[2] += $pp[2] } }
    $Bc[$j] = @(($acc[0] / 9), ($acc[1] / 9), ($acc[2] / 9))
  }
  for ($y = 0; $y -lt $BH; $y++) { for ($x = 0; $x -lt $BW; $x++) {
    $ax = $x + $bx0; $ay = $y + $by0; $o = ($y * $BW + $x) * 4
    $p = Lire $ax $ay
    $dI = [math]::Sqrt((($ax - $icx) / $irx) * (($ax - $icx) / $irx) + (($ay - $icy) / $iry) * (($ay - $icy) / $iry))
    $dO = [math]::Sqrt((($ax - $cx) / ($rx + 22)) * (($ax - $cx) / ($rx + 22)) + (($ay - $cy) / ($ry + 22)) * (($ay - $cy) / ($ry + 22)))
    # S : l'oeil peint, l'iris rempli de blanc (un peu au-delà de son bord, pour couvrir son anticrénelage)
    if ($dI -lt 1.04) { $S[$o] = 255; $S[$o + 1] = 255; $S[$o + 2] = 255; $S[$o + 3] = 255 } else { $S[$o] = $p[0]; $S[$o + 1] = $p[1]; $S[$o + 2] = $p[2]; $S[$o + 3] = $p[3] }
    # I : l'iris détouré, bord fondu sur deux pixels
    $a = (1 - $dI) * $irx / 2 + .5; if ($a -gt 1) { $a = 1 }; if ($a -lt 0) { $a = 0 }
    $I[$o] = $p[0]; $I[$o + 1] = $p[1]; $I[$o + 2] = $p[2]; $I[$o + 3] = [byte]([math]::Round(255 * $a))
    # L : la paupière, membrane tendue sur les 48 échantillons du bord, fondue vers l'original sur les derniers 10 %
    if ($dO -lt 1) {
      $sw = 0.0; $s0 = 0.0; $s1 = 0.0; $s2 = 0.0
      for ($j = 0; $j -lt $NB; $j++) { $ddx = $ax - $Bx[$j]; $ddy = $ay - $By[$j]; $wj = 1.0 / ($ddx * $ddx + $ddy * $ddy + 4.0); $sw += $wj; $s0 += $wj * $Bc[$j][0]; $s1 += $wj * $Bc[$j][1]; $s2 += $wj * $Bc[$j][2] }
      $mel = 1.0; if ($dO -gt .9) { $mel = (1.0 - $dO) / .1 }
      $mem = @(($s0 / $sw), ($s1 / $sw), ($s2 / $sw))
      for ($ch = 0; $ch -lt 3; $ch++) { $val = [math]::Round(($mem[$ch] * $mel) + ($p[$ch] * (1.0 - $mel))); if ($val -lt 0) { $val = 0 }; if ($val -gt 255) { $val = 255 }; $L[$o + $ch] = [byte]$val }
      $L[$o + 3] = 255
    } else { $L[$o] = $p[0]; $L[$o + 1] = $p[1]; $L[$o + 2] = $p[2]; $L[$o + 3] = $p[3] }
  } }
  foreach ($v in @(@('S', $S), @('I', $I), @('L', $L))) {
    $b = New-Object System.Drawing.Bitmap $BW, $BH, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $rc = New-Object System.Drawing.Rectangle 0, 0, $BW, $BH
    $d = $b.LockBits($rc, [System.Drawing.Imaging.ImageLockMode]::WriteOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    for ($y = 0; $y -lt $BH; $y++) { [System.Runtime.InteropServices.Marshal]::Copy($v[1], $y * $BW * 4, [IntPtr]::Add($d.Scan0, $y * $d.Stride), $BW * 4) }
    $b.UnlockBits($d)
    $f = Join-Path $out ("oeil-$nom-" + $v[0] + ".png"); $b.Save($f, [System.Drawing.Imaging.ImageFormat]::Png); $b.Dispose()
  }
  $json += ('{{nom:"{0}",x0:{1},y0:{2},w:{3},h:{4},cx:{5},cy:{6},rx:{7},ry:{8},icx:{9},icy:{10},irx:{11},iry:{12}}}' -f $nom, $bx0, $by0, $BW, $BH, $cx, $cy, $rx, $ry, $icx, $icy, $irx, $iry)
}
'YEUX (a reporter dans js\compagnon.js) : [' + ($json -join ',') + ']'
