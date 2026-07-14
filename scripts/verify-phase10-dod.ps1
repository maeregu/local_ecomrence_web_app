#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root
$passed = 0; $failed = 0; $checks = @()

function Test-Check($name, $script) {
  try { & $script; $script:passed++; $script:checks += "[PASS] $name" }
  catch { $script:failed++; $script:checks += "[FAIL] $name - $($_.Exception.Message)" }
}

Test-Check 'DoD status doc exists' { if (-not (Test-Path 'docs/PHASE10_DOD_STATUS.md')) { throw 'missing' } }
Test-Check 'Monitoring alerts configured' { if (-not (Test-Path 'ops/monitoring/alerts.yml')) { throw 'missing' } }
Test-Check 'Monitoring dashboard configured' { if (-not (Test-Path 'ops/monitoring/dashboard.json')) { throw 'missing' } }
Test-Check 'Backup restore script exists' { if (-not (Test-Path 'scripts/verify-backup-restore.sh')) { throw 'missing' } }
Test-Check 'Rollback script exists' { if (-not (Test-Path 'scripts/rollback-api.sh')) { throw 'missing' } }
Test-Check 'Performance indexes migration' { if (-not (Test-Path 'apps/api/src/db/migrations/011_performance_indexes.sql')) { throw 'missing' } }
Test-Check 'Playwright E2E specs' { if (-not (Test-Path 'apps/web/e2e/critical.spec.js')) { throw 'missing' } }
Test-Check 'CI has coverage + deploy jobs' {
  $ci = Get-Content '.github/workflows/ci.yml' -Raw
  if ($ci -notmatch 'unit-coverage') { throw 'coverage job missing' }
  if ($ci -notmatch 'deploy-staging') { throw 'deploy job missing' }
}
Test-Check 'Finance RBAC on payments' {
  $p = Get-Content 'apps/api/src/routes/payments.js' -Raw
  if ($p -notmatch 'requirePaymentsAdmin') { throw 'missing finance gate' }
}
Test-Check 'Capture policy in paymentService' {
  $s = Get-Content 'apps/api/src/services/paymentService.js' -Raw
  if ($s -notmatch 'canCapturePayment') { throw 'capture policy missing' }
}
Test-Check 'Backend unit coverage gate configured' {
  $p = Get-Content 'apps/api/package.json' -Raw
  if ($p -notmatch 'test:coverage' -or $p -notmatch 'check-coverage') { throw 'c8 gate missing' }
}
Test-Check 'Frontend coverage gate configured' {
  $p = Get-Content 'apps/web/package.json' -Raw
  if ($p -notmatch 'test:coverage') { throw 'vitest coverage missing' }
}

Write-Host 'Running backend coverage...'
Test-Check 'Backend coverage ≥90% (critical path)' {
  npm run test:coverage --workspace=@mekelle-market/api
  if ($LASTEXITCODE -ne 0) { throw "coverage exit $LASTEXITCODE" }
}

Write-Host 'Running frontend coverage...'
Test-Check 'Frontend coverage ≥80% (critical path)' {
  npm run test:coverage --workspace=@mekelle-market/web
  if ($LASTEXITCODE -ne 0) { throw "coverage exit $LASTEXITCODE" }
}

Write-Host ''
$checks | ForEach-Object { Write-Host $_ }
Write-Host ''
Write-Host "Phase 10 DoD: $passed passed, $failed failed"
if ($failed -gt 0) { exit 1 }
Write-Host 'PHASE 10 DEFINITION OF DONE - SATISFIED'
Write-Host 'Proceed to Phase 11 (i18n) then Phase 12 (production deploy).'
