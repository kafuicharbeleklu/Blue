[CmdletBinding()]
param(
    [switch]$BuildOnly
)

$ErrorActionPreference = 'Stop'

if ($env:OS -ne 'Windows_NT') {
    throw 'Ce script doit être lancé sous Windows.'
}

$root = $PSScriptRoot
$bureau = Join-Path $root 'bureau'
$package = Join-Path $bureau 'package.json'

if (-not (Test-Path -LiteralPath $package)) {
    throw "Le dossier bureau de Blue est introuvable : $bureau"
}

$npm = Get-Command 'npm.cmd' -ErrorAction SilentlyContinue
if (-not $npm) {
    $npm = Get-Command 'npm' -ErrorAction SilentlyContinue
}
if (-not $npm) {
    throw 'Node.js et npm sont requis pour construire l’installateur. Installez Node.js 22 ou plus récent, puis relancez ce script.'
}

Push-Location $bureau
try {
    Write-Host 'Installation des dépendances de Blue…' -ForegroundColor Cyan
    & $npm.Source ci
    if ($LASTEXITCODE -ne 0) { throw "npm ci a échoué (code $LASTEXITCODE)." }

    Write-Host 'Construction de l’installateur Windows…' -ForegroundColor Cyan
    & $npm.Source run installateur -- --win nsis --publish never
    if ($LASTEXITCODE -ne 0) { throw "La construction de l’installateur a échoué (code $LASTEXITCODE)." }

    $dist = Join-Path $bureau 'dist'
    $installer = Get-ChildItem -LiteralPath $dist -Filter '*.exe' -File |
        Where-Object { $_.Name -like 'Blue Setup*.exe' } |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if (-not $installer) {
        throw "La construction s’est terminée, mais aucun installateur Blue Setup*.exe n’a été trouvé dans $dist"
    }

    Write-Host "Installateur créé : $($installer.FullName)" -ForegroundColor Green
    if (-not $BuildOnly) {
        Write-Host 'Ouverture de l’assistant d’installation…' -ForegroundColor Cyan
        Start-Process -FilePath $installer.FullName -Wait
        Write-Host 'Blue est installé. Vous le trouverez dans le menu Démarrer et sur le Bureau.' -ForegroundColor Green
    }
}
finally {
    Pop-Location
}
