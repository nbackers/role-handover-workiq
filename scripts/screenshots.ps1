# Captures the six demo views with headless Microsoft Edge.
# Usage: pwsh -File scripts/screenshots.ps1   (or Windows PowerShell 5.1)
param(
  [string]$Edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
  [int]$Width = 1440,
  [int]$Height = 900
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'docs\screenshots'
New-Item -ItemType Directory -Force -Path $out | Out-Null

if (-not (Test-Path $Edge)) { throw "Microsoft Edge not found at $Edge. Pass -Edge <path>." }

$index = (Join-Path $root 'demo\index.html') -replace '\\', '/'
$base = 'file:///' + ($index -replace ' ', '%20')

foreach ($view in 'cowork', 'review', 'manager', 'pack', 'successor', 'dashboard') {
  $png = Join-Path $out "$view.png"
  if (Test-Path $png) { Remove-Item $png }
  $edgeArgs = @('--headless=new', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=2000',
    "--window-size=$Width,$Height", "--screenshot=`"$png`"", "`"$base#$view`"")
  Start-Process -FilePath $Edge -ArgumentList $edgeArgs -Wait -NoNewWindow -RedirectStandardError (Join-Path $out '.edge-stderr.txt')
  Remove-Item (Join-Path $out '.edge-stderr.txt') -ErrorAction SilentlyContinue
  if (-not (Test-Path $png)) { throw "Screenshot failed for $view" }
  Write-Host "Wrote docs/screenshots/$view.png"
}
