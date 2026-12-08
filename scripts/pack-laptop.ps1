# Packs Karuta Decisions into a folder you can copy to another Windows PC (USB stick, OneDrive, Google Drive...).
# Run: npm run laptop:pack            (app + your data + card art)
#      npm run laptop:pack -- -NoData (app only: leaves the laptop's own data alone)
#      npm run laptop:pack -- -NoArt  (skip the card art cache, about 300 MB smaller)
# The laptop needs nothing installed first: Electron in node_modules runs the app and its builds.
param(
  [switch]$NoData,
  [switch]$NoArt,
  [string]$OutDir
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $root "laptop-package" }
if (-not (Test-Path (Join-Path $root "node_modules\electron\dist\electron.exe"))) { throw "Electron is not installed. Run npm install first." }

New-Item -ItemType Directory -Force $OutDir | Out-Null
$zip = Join-Path $OutDir "karuta-app.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }

# What goes in. node_modules and the desktop build are included so the laptop needs no Node or npm.
$items = @("src", "public", "electron", "scripts", "node_modules", ".next-desktop",
  "package.json", "package-lock.json", "next.config.ts", "postcss.config.mjs", "tsconfig.json",
  "eslint.config.mjs", "README.md", "Start Dashboard.cmd")
if (-not $NoData) { $items += "data" }
if (-not $NoArt) { $items += "cache" }
$items = $items | Where-Object { Test-Path (Join-Path $root $_) }

Write-Output "Packing: $($items -join ', ')"
Write-Output "This takes a few minutes (node_modules has many small files)..."
# Windows' own tar.exe writes a .zip with -a; it keeps file times, so the laptop only rebuilds if it must.
$tar = Join-Path $env:SystemRoot "System32\tar.exe"
Push-Location $root
try {
  & $tar -a -c -f $zip --exclude "data/backups" --exclude "*.tsbuildinfo" @items
  if ($LASTEXITCODE -ne 0) { throw "tar failed with exit code $LASTEXITCODE" }
} finally { Pop-Location }

# The installer travels next to the zip.
Copy-Item (Join-Path $PSScriptRoot "laptop-install.ps1") (Join-Path $OutDir "install.ps1") -Force
Set-Content -Encoding ascii (Join-Path $OutDir "Install Karuta Decisions.cmd") @'
@echo off
rem Double-click to install or update Karuta Decisions on this PC.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
pause
'@
$what = if ($NoData) { "app only (the laptop keeps its own data)" } else { "app + your data" }
if (-not $NoArt) { $what += " + card art" }
Set-Content -Encoding utf8 (Join-Path $OutDir "READ ME.txt") @"
Karuta Decisions - laptop package ($what)
Packed $(Get-Date -Format "yyyy-MM-dd HH:mm") from $env:COMPUTERNAME.

1. Copy this whole folder to the laptop (USB stick, OneDrive, Google Drive...).
2. On the laptop, double-click "Install Karuta Decisions.cmd".
3. Open Karuta Decisions from the Desktop or the Start menu.

Running it again later updates the app. If the laptop already has data, the installer asks
before replacing it, and backs up the old data first.
"@

$mb = [math]::Round((Get-Item $zip).Length / 1MB)
Write-Output "Done: $OutDir ($mb MB)"
if (-not $env:KARUTA_NO_EXPLORER) { Start-Process explorer.exe $OutDir }
