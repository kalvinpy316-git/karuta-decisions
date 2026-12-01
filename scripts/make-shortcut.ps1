# Creates "Karuta Decisions" shortcuts on the Desktop and in the Start menu that open the desktop app.
# Run: npm run desktop:shortcut
$root = Split-Path -Parent $PSScriptRoot
$electron = Join-Path $root "node_modules\electron\dist\electron.exe"
$icon = Join-Path $root "electron\icon.ico"
if (-not (Test-Path $electron)) { throw "Electron is not installed. Run npm install first." }

$shell = New-Object -ComObject WScript.Shell
$targets = @(
  (Join-Path ([Environment]::GetFolderPath("Desktop")) "Karuta Decisions.lnk"),
  (Join-Path ([Environment]::GetFolderPath("Programs")) "Karuta Decisions.lnk")
)
foreach ($lnkPath in $targets) {
  $lnk = $shell.CreateShortcut($lnkPath)
  $lnk.TargetPath = $electron
  $lnk.Arguments = "`"$root`""
  $lnk.WorkingDirectory = $root
  $lnk.IconLocation = "$icon,0"
  $lnk.Description = "Karuta Decisions: Keep, Use or Burn from your ksheet"
  $lnk.Save()
  Write-Output "Created $lnkPath"
}
