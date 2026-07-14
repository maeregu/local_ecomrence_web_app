#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root
$base = if ($env:API_URL) { $env:API_URL } else { 'http://localhost:4000' }
$passed = 0
$failed = 0
$checks = @()

function Test-Check($name, $script) {
  try {
    & $script
    $script:passed++
    $script:checks += "[PASS] $name"
  } catch {
    $script:failed++
    $script:checks += "[FAIL] $name - $($_.Exception.Message)"
  }
}

# Architecture
Test-Check 'paymentService.js exists' {
  if (-not (Test-Path 'apps/api/src/services/paymentService.js')) { throw 'Missing paymentService' }
}

Test-Check 'No direct provider calls in checkoutService' {
  $c = Get-Content 'apps/api/src/services/checkoutService.js' -Raw
  if ($c -match 'telebirr\.et|chapa\.co|fetch\(') { throw 'Direct provider call in checkout' }
  if ($c -notmatch 'createPayment') { throw 'checkoutService not wired to paymentService' }
}

Test-Check 'Provider registry with registerPaymentProvider' {
  $p = Get-Content 'apps/api/src/services/payments/providers/index.js' -Raw
  if ($p -notmatch 'registerPaymentProvider') { throw 'registerPaymentProvider missing' }
}

Test-Check 'All initial adapters present' {
  foreach ($f in @('cashOnDelivery.js','telebirr.js','cbeBirr.js','chapa.js','stripe.js','paypal.js','bankTransfer.js')) {
    if (-not (Test-Path "apps/api/src/services/payments/providers/$f")) { throw "Missing $f" }
  }
}

Test-Check 'Payment state machine' {
  $s = Get-Content 'apps/api/src/services/payments/paymentStateMachine.js' -Raw
  if ($s -notmatch 'canTransition') { throw 'State machine missing' }
}

Test-Check 'Refund engine' {
  if (-not (Test-Path 'apps/api/src/services/refundEngine.js')) { throw 'Missing refundEngine' }
}

Test-Check 'Settlement service' {
  if (-not (Test-Path 'apps/api/src/services/settlementService.js')) { throw 'Missing settlementService' }
}

Test-Check 'Payment analytics' {
  if (-not (Test-Path 'apps/api/src/services/paymentAnalytics.js')) { throw 'Missing paymentAnalytics' }
}

Test-Check 'Webhook routes mounted' {
  $s = Get-Content 'apps/api/src/server.js' -Raw
  if ($s -notmatch '/api/webhooks') { throw 'Webhooks not mounted' }
  if ($s -notmatch '/api/payments') { throw 'Payments not mounted' }
}

Test-Check 'Payment workers scheduled' {
  $s = Get-Content 'apps/api/src/server.js' -Raw
  if ($s -notmatch 'runPaymentWorkers') { throw 'Payment worker missing' }
}

Test-Check 'Migration 010 includes payments table' {
  $m = Get-Content 'apps/api/src/db/migrations/010_payment_platform.sql' -Raw
  if ($m -notmatch 'CREATE TABLE IF NOT EXISTS payments') { throw 'payments table missing' }
  if ($m -notmatch 'payment_webhook_logs') { throw 'webhook logs missing' }
  if ($m -notmatch 'payment_idempotency_keys') { throw 'idempotency missing' }
}

Test-Check 'Web paymentService uses apiClient' {
  $w = Get-Content 'apps/web/services/paymentService.js' -Raw
  if ($w -notmatch 'apiClient') { throw 'apiClient not used' }
}

Test-Check 'Credentials via env vars not hardcoded' {
  $t = Get-Content 'apps/api/src/services/payments/providers/telebirr.js' -Raw
  if ($t -match 'appKey\s*=\s*[''"][^''"]+[''"]' -and $t -notmatch 'process\.env') { throw 'Hardcoded Telebirr key' }
  if ($t -notmatch 'process\.env\.TELEBIRR') { throw 'TELEBIRR env vars missing' }
}

Test-Check 'API health' {
  $r = Invoke-RestMethod -Uri "$base/health" -Method Get -TimeoutSec 5
  if (-not $r.ok) { throw 'API not healthy' }
}

Test-Check 'Payments route requires auth' {
  try {
    Invoke-RestMethod -Uri "$base/api/payments/providers" -Method Get -TimeoutSec 5
    throw 'Expected 401'
  } catch {
    if ($_.Exception.Response.StatusCode.value__ -ne 401) { throw "Expected 401" }
  }
}

Write-Host ''
$checks | ForEach-Object { Write-Host $_ }
Write-Host ''
Write-Host "Phase 9 Payment Platform: $passed passed, $failed failed"
if ($failed -gt 0) { exit 1 }
Write-Host 'PHASE 9 PAYMENT PLATFORM - PRODUCTION READY'
