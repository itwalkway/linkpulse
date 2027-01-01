param(
  [Parameter(Mandatory = $true)]
  [string]$AppUrl,

  [Parameter(Mandatory = $false)]
  [ValidateSet("true", "false")]
  [string]$AllowIndexing = "false"
)

$ErrorActionPreference = "Stop"

# Validate AppUrl: must start with https:// and have no trailing slash
if ($AppUrl -notmatch '^https://') {
  Write-Error "AppUrl must start with https:// (got: $AppUrl)"
  exit 1
}
if ($AppUrl.EndsWith('/')) {
  Write-Error "AppUrl must NOT have a trailing slash (got: $AppUrl)"
  exit 1
}

$repoRoot = (Get-Location).Path
$deployDir = Join-Path $repoRoot "deploy_cpanel"
$archivePath = Join-Path $repoRoot "descradar-cpanel.tar.gz"
$standaloneDir = Join-Path $repoRoot ".next\standalone"
$staticDir = Join-Path $repoRoot ".next\static"
$publicDir = Join-Path $repoRoot "public"

Write-Host "Building DescRadar for cPanel..." -ForegroundColor Cyan
Write-Host "  NEXT_PUBLIC_APP_URL=$AppUrl"
Write-Host "  NEXT_PUBLIC_ALLOW_INDEXING=$AllowIndexing"

# Override only in current PowerShell process (never modify .env.local)
$env:NEXT_PUBLIC_APP_URL = $AppUrl
$env:NEXT_PUBLIC_ALLOW_INDEXING = $AllowIndexing

npm run build
if ($LASTEXITCODE -ne 0) {
  Write-Error "npm run build failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

if (-not (Test-Path $standaloneDir)) {
  Write-Error "Expected standalone output at $standaloneDir, but it was not found. Ensure output: 'standalone' is set in next.config.ts."
  exit 1
}

# Clean and recreate deploy_cpanel
if (Test-Path $deployDir) {
  Remove-Item -Path $deployDir -Recurse -Force
}
New-Item -ItemType Directory -Path $deployDir -Force | Out-Null

# Copy standalone contents (including dotfiles via -Force)
Get-ChildItem -Path $standaloneDir -Force | ForEach-Object {
  Copy-Item -Path $_.FullName -Destination $deployDir -Recurse -Force
}

# Copy .next/static into deploy_cpanel/.next/static
$targetNextDir = Join-Path $deployDir ".next"
if (-not (Test-Path $targetNextDir)) {
  New-Item -ItemType Directory -Path $targetNextDir -Force | Out-Null
}
if (Test-Path $staticDir) {
  Copy-Item -Path $staticDir -Destination $targetNextDir -Recurse -Force
} else {
  Write-Error "Expected .next\static at $staticDir, but it was not found."
  exit 1
}

# Copy public/ if present
if (Test-Path $publicDir) {
  Copy-Item -Path $publicDir -Destination $deployDir -Recurse -Force
}

# Defense-in-depth: remove ALL .env* files recursively from deploy_cpanel
Get-ChildItem -Path $deployDir -Recurse -Force -File | Where-Object { $_.Name -like ".env*" } | ForEach-Object {
  Write-Host "Removing env file from deploy_cpanel: $($_.FullName)" -ForegroundColor Yellow
  Remove-Item -Path $_.FullName -Force
}

# Remove previous archive if present
if (Test-Path $archivePath) {
  Remove-Item -Path $archivePath -Force
}

# Create Linux-compatible tar.gz archive at repo root
& tar.exe -czf $archivePath -C $deployDir .
if ($LASTEXITCODE -ne 0) {
  Write-Error "tar.exe failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

# Verify archive contents
$entries = & tar.exe -tzf $archivePath
if ($LASTEXITCODE -ne 0) {
  Write-Error "tar.exe -tzf verification failed with exit code $LASTEXITCODE"
  exit $LASTEXITCODE
}

$hasServerJs = $entries -contains "./server.js" -or $entries -contains "server.js"
$hasStatic = ($entries | Where-Object { $_ -match '^(\./)?\.next/static/' }).Count -gt 0
$hasNodeModules = ($entries | Where-Object { $_ -match '^(\./)?node_modules/' }).Count -gt 0
$envMatches = $entries | Where-Object { $_ -match '(^|/)\.env' }
$nativeMatches = $entries | Where-Object { $_ -match '(\.node|\.exe|\.dll)$' -or $_ -match 'win32' }

Write-Host "`nArchive verification:" -ForegroundColor Cyan
Write-Host "  server.js at root : $hasServerJs"
Write-Host "  .next/static/     : $hasStatic"
Write-Host "  node_modules/     : $hasNodeModules"
Write-Host "  .env* count       : $($envMatches.Count)"

if (-not $hasServerJs -or -not $hasStatic -or -not $hasNodeModules) {
  Write-Error "Archive verification failed: missing required root entries (server.js, .next/static/, or node_modules/)."
  exit 1
}

if ($envMatches.Count -gt 0) {
  Write-Error "Archive verification failed: found .env* files inside archive: $($envMatches -join ', ')"
  exit 1
}

if ($nativeMatches.Count -gt 0) {
  Write-Host "  Native/platform binary entries found ($($nativeMatches.Count)):" -ForegroundColor Yellow
  $nativeMatches | ForEach-Object { Write-Host "    - $_" -ForegroundColor Yellow }
} else {
  Write-Host "  Native/platform binaries (.node/.exe/.dll/win32): None" -ForegroundColor Green
}

$sizeMb = [Math]::Round((Get-Item $archivePath).Length / 1MB, 2)
Write-Host "`nCreated $archivePath ($sizeMb MB)" -ForegroundColor Green
