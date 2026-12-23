param(
  [string]$HomeDir = '',
  [string]$EdgePath = '',
  [switch]$Headless,
  [int]$TimeoutSeconds = 30
)
# Fallback launcher for hosts where Node cannot start Edge directly. It only starts a
# dedicated-profile Microsoft Edge with a localhost DevTools port; later work uses CDP.
# Adapted from 66Union/ucampus-auto (MIT). ASCII-only for Windows PowerShell 5.1.
$ErrorActionPreference = 'Stop'
function Emit-Json($obj) { $obj | ConvertTo-Json -Compress -Depth 6 }
try {
  if (-not $HomeDir) {
    if ($env:DSH_UNIPUS_HOME) { $HomeDir = $env:DSH_UNIPUS_HOME }
    else { $HomeDir = Join-Path (Get-Location).Path '.unipus-study-companion' }
  }
  $HomeDir = [System.IO.Path]::GetFullPath($HomeDir)
  $prof = Join-Path $HomeDir 'edge-profile'
  New-Item -ItemType Directory -Force -Path $prof | Out-Null
  $portFile = Join-Path $prof 'DevToolsActivePort'

  function Read-ActivePort {
    if (Test-Path -LiteralPath $portFile) {
      try { $line = Get-Content -LiteralPath $portFile -TotalCount 1 -ErrorAction Stop; return [int]$line } catch { return 0 }
    }
    return 0
  }
  function Test-CdpPort([int]$port) {
    if ($port -le 0) { return $false }
    try {
      $req = [System.Net.WebRequest]::Create('http://127.0.0.1:' + $port + '/json/version')
      $req.Timeout = 2000
      $resp = $req.GetResponse()
      $ok = [bool]$resp
      $resp.Close()
      return $ok
    } catch { return $false }
  }

  $curPort = Read-ActivePort
  if (Test-CdpPort $curPort) {
    Emit-Json @{ ok = $true; alreadyRunning = $true; port = $curPort; home = $HomeDir; profileDir = $prof }
    exit 0
  }

  if (-not $EdgePath) {
    if ($env:DSH_UNIPUS_EDGE_PATH) { $EdgePath = $env:DSH_UNIPUS_EDGE_PATH }
    else {
      $cands = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'),
        (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\Application\msedge.exe')
      )
      foreach ($c in $cands) { if ($c -and (Test-Path -LiteralPath $c)) { $EdgePath = $c; break } }
    }
  }
  if (-not $EdgePath -or -not (Test-Path -LiteralPath $EdgePath)) {
    Emit-Json @{ ok = $false; error = 'Microsoft Edge not found. Install Edge or set DSH_UNIPUS_EDGE_PATH.' }
    exit 2
  }

  # Only remove a stale port file in this plugin's dedicated profile.
  try { if (Test-Path -LiteralPath $portFile) { Remove-Item -LiteralPath $portFile -Force -ErrorAction SilentlyContinue } } catch {}

  $windowSize = '1400,1000'
  if ($env:DSH_UNIPUS_WINDOW_SIZE) { $windowSize = $env:DSH_UNIPUS_WINDOW_SIZE }
  $al = New-Object System.Collections.ArrayList
  if ($Headless) { [void]$al.Add('--headless=new'); [void]$al.Add('--disable-gpu') } else { [void]$al.Add('--start-maximized') }
  foreach ($a in @(
    '--remote-debugging-port=0',
    '--remote-allow-origins=*',
    ('--user-data-dir=' + $prof),
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--no-service-autorun',
    '--disable-session-crashed-bubble',
    '--hide-crash-restore-bubble',
    '--disable-features=msEdgeFirstRunExperience,msEdgeSidebarV2',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    ('--window-size=' + $windowSize)
  )) {
    if ($a -match '\s') { [void]$al.Add('"' + $a + '"') } else { [void]$al.Add($a) }
  }

  $proc = Start-Process -FilePath $EdgePath -ArgumentList $al -PassThru
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  $port = 0
  while ((Get-Date) -lt $deadline) {
    Start-Sleep -Milliseconds 300
    $port = Read-ActivePort
    if (Test-CdpPort $port) { break }
    $port = 0
  }
  if ($port -le 0) {
    $alive = $false
    try { $alive = [bool](Get-Process -Id $proc.Id -ErrorAction SilentlyContinue) } catch {}
    Emit-Json @{ ok = $false; error = 'Edge did not open a DevTools port in time. Close only this plugin profile window and retry.'; pid = $proc.Id; processAlive = $alive; profileDir = $prof; edgePath = $EdgePath }
    exit 1
  }

  try {
    $pages = Invoke-RestMethod -Uri ('http://127.0.0.1:' + $port + '/json/list') -TimeoutSec 3
    foreach ($pg in @($pages)) {
      if ($pg.type -ne 'page') { continue }
      $u = [string]$pg.url
      if ($u -match '^(edge|chrome)://' -or $u -match '^about:blank$' -or $u -match '^https://ntp\.msn\.') {
        try { Invoke-WebRequest -UseBasicParsing -Uri ('http://127.0.0.1:' + $port + '/json/close/' + $pg.id) -TimeoutSec 3 | Out-Null } catch {}
      }
    }
  } catch {}

  Emit-Json @{ ok = $true; alreadyRunning = $false; pid = $proc.Id; port = $port; home = $HomeDir; profileDir = $prof; headless = [bool]$Headless; edgePath = $EdgePath }
  exit 0
} catch {
  Emit-Json @{ ok = $false; error = [string]$_.Exception.Message }
  exit 1
}
