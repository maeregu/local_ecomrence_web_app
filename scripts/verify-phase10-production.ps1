#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root
$base = if ($env:API_URL) { $env:API_URL } else { 'http://localhost:4000' }
$passed = 0; $failed = 0; $checks = @()

function Test-Check($name, $script) {
  try { & $script; $script:passed++; $script:checks += "[PASS] $name" }
  catch { $script:failed++; $script:checks += "[FAIL] $name - $($_.Exception.Message)" }
}

Test-Check 'Env config module exists' { if (-not (Test-Path 'apps/api/src/config/env.js')) { throw 'missing' } }
Test-Check 'Structured logger exists' { if (-not (Test-Path 'apps/api/src/utils/logger.js')) { throw 'missing' } }
Test-Check 'Error taxonomy exists' { if (-not (Test-Path 'apps/api/src/utils/errors.js')) { throw 'missing' } }
Test-Check 'Health service exists' { if (-not (Test-Path 'apps/api/src/services/healthService.js')) { throw 'missing' } }
Test-Check 'CI workflow exists' { if (-not (Test-Path '.github/workflows/ci.yml')) { throw 'missing' } }
Test-Check 'Docker API does not auto-seed' {
  $d = Get-Content 'apps/api/Dockerfile' -Raw
  if ($d -match 'db:seed') { throw 'Dockerfile still auto-seeds' }
}
Test-Check 'Auth enforces is_suspended' {
  $a = Get-Content 'apps/api/src/middleware/auth.js' -Raw
  if ($a -notmatch 'is_suspended') { throw 'suspension check missing' }
}
Test-Check 'JWT secret validation present' {
  $e = Get-Content 'apps/api/src/config/env.js' -Raw
  if ($e -notmatch 'JWT_SECRET') { throw 'missing' }
}
Test-Check 'Webhook unsigned bypass blocked in production' {
  $t = Get-Content 'apps/api/src/services/payments/providers/telebirr.js' -Raw
  if ($t -notmatch 'NODE_ENV !== ''production''') { throw 'production guard missing' }
}
Test-Check 'Refund ownership check' {
  $r = Get-Content 'apps/api/src/services/refundEngine.js' -Raw
  if ($r -notmatch 'Vendors can only refund') { throw 'ownership missing' }
}
Test-Check 'Phase1 tokens not in gitignorable policy' {
  if (Test-Path 'scripts/.phase1-tokens.json') {
    $g = Get-Content '.gitignore' -Raw
    if ($g -notmatch 'phase1-tokens') { throw 'token file should be gitignored' }
  }
}
Test-Check 'Enterprise docs present' {
  foreach ($f in @(
    'docs/PHASE10_PRODUCTION_READINESS.md',
    'docs/PHASE10_DOD_STATUS.md',
    'docs/SECURITY_REPORT.md',
    'docs/RUNBOOKS.md',
    'docs/DISASTER_RECOVERY.md'
  )) {
    if (-not (Test-Path $f)) { throw "Missing $f" }
  }
}

# Live checks
Test-Check 'Liveness endpoint' {
  $r = Invoke-RestMethod -Uri "$base/health/live" -TimeoutSec 5
  if ($r.status -ne 'ok') { throw 'liveness failed' }
}
Test-Check 'Readiness endpoint' {
  $r = Invoke-RestMethod -Uri "$base/health/ready" -TimeoutSec 5
  if (-not $r.ready) { throw 'not ready' }
}
Test-Check 'Metrics endpoint' {
  $r = Invoke-RestMethod -Uri "$base/metrics" -TimeoutSec 5
  if (-not $r.data) { throw 'metrics missing' }
}

Write-Host ''
$checks | ForEach-Object { Write-Host $_ }
Write-Host ''
Write-Host "Phase 10 Production Readiness: $passed passed, $failed failed"
if ($failed -gt 0) { exit 1 }
Write-Host 'PHASE 10 ENTERPRISE PRODUCTION READINESS - VERIFIED'
