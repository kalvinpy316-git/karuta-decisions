# Installs or updates Karuta Decisions from a package made by scripts/pack-laptop.ps1.
# It is copied into the package as install.ps1 and run by "Install Karuta Decisions.cmd".
param(
  [string]$InstallDir = (Join-Path $env:LOCALAPPDATA "Karuta Decisions"),
  [switch]$NoShortcut,
  [switch]$NoLaunch,
  [ValidateSet("ask", "keep", "replace")][string]$Data = "ask"
)
$ErrorActionPreference = "Stop"
$zip = Join-Path $PSScriptRoot "karuta-app.zip"
if (-not (Test-Path $zip)) { throw "karuta-app.zip is missing. Copy the whole package folder, not only this file." }
Unblock-File $zip  # files from a download or cloud drive are marked as from the internet

Write-Output "Installing Karuta Decisions to $InstallDir"

# Close the app if it is running from this folder (it keeps running in the tray).
$exe = Join-Path $InstallDir "node_modules\electron\dist\electron.exe"
Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | ForEach-Object {
  Write-Output "Closing the running app..."
  Stop-Process -Id $_.Id -Force
}
Start-Sleep -Milliseconds 800

# Unpack into a temporary folder next to the install, then move things into place.
$stage = "$InstallDir.new"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force $stage | Out-Null
Write-Output "Unpacking (a minute or two)..."
& (Join-Path $env:SystemRoot "System32\tar.exe") -x -f $zip -C $stage
if ($LASTEXITCODE -ne 0) { throw "Unpacking failed (tar exit code $LASTEXITCODE)." }

$oldData = Join-Path $InstallDir "data"
$newData = Join-Path $stage "data"
$hasOld = Test-Path (Join-Path $oldData "app.db")
$hasNew = Test-Path (Join-Path $newData "app.db")

# Decide whose data to keep.
$useNew = $hasNew
if ($hasOld -and $hasNew) {
  if ($Data -eq "ask") {
    Write-Output ""
    Write-Output "This PC already has Karuta data (profiles, decisions, favorites)."
    $answer = Read-Host "Replace it with the data from the package? The old data is backed up first. [y/N]"
    $useNew = $answer -match '^(y|yes)$'
  } else { $useNew = $Data -eq "replace" }
}

if (Test-Path $InstallDir) {
  if ($hasOld) {
    $backup = Join-Path $oldData ("backups\before-install-" + (Get-Date -Format "yyyy-MM-dd_HHmmss"))
    New-Item -ItemType Directory -Force $backup | Out-Null
    Get-ChildItem $oldData -Exclude backups | Copy-Item -Destination $backup -Recurse -Force
    Write-Output "Backed up this PC's data to $backup"
  }
  # Keep this PC's data, and its card art unless the package brings art.
  $keepArt = -not (Test-Path (Join-Path $stage "cache"))
  Get-ChildItem $InstallDir -Force | Where-Object {
    $_.Name -ne "data" -and -not ($keepArt -and $_.Name -eq "cache")
  } | Remove-Item -Recurse -Force
} else {
  New-Item -ItemType Directory -Force $InstallDir | Out-Null
}

# Move the new app in.
Get-ChildItem $stage -Force | Where-Object { $_.Name -ne "data" } | ForEach-Object {
  $dest = Join-Path $InstallDir $_.Name
  if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
  Move-Item $_.FullName $dest
}
if ($useNew) {
  New-Item -ItemType Directory -Force $oldData | Out-Null
  Get-ChildItem $oldData -Exclude backups | Remove-Item -Recurse -Force
  Get-ChildItem $newData -Force | ForEach-Object { Copy-Item $_.FullName $oldData -Recurse -Force }
  Write-Output "Data: from the package."
} elseif ($hasOld) {
  Write-Output "Data: kept this PC's data."
} else {
  New-Item -ItemType Directory -Force $oldData | Out-Null
  Write-Output "Data: none yet. Import a ksheet in the app to start."
}
Remove-Item -Recurse -Force $stage

if (-not $NoShortcut) {
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $InstallDir "scripts\make-shortcut.ps1")
}
Write-Output ""
Write-Output "Installed. Open Karuta Decisions from the Desktop or the Start menu."
if (-not $NoLaunch) { Start-Process $exe -ArgumentList "`"$InstallDir`"" -WorkingDirectory $InstallDir }
