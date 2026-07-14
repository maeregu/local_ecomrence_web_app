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

# Event Architecture
Test-Check 'No direct notification INSERT outside notificationService' {
  $hits = Select-String -Path 'apps/api/src/**/*.js' -Pattern 'INSERT INTO notifications' -SimpleMatch |
    Where-Object { $_.Path -notmatch 'notificationService\.js' }
  if ($hits) { throw "Found direct inserts: $($hits.Path -join ', ')" }
}

Test-Check 'eventBus publishes to outbox and notificationService' {
  $bus = Get-Content 'apps/api/src/services/eventBus.js' -Raw
  if ($bus -notmatch 'domain_event_outbox') { throw 'Outbox missing' }
  if ($bus -notmatch 'processDomainEvent') { throw 'Consumer missing' }
}

Test-Check 'Business modules use publishDomainEvent' {
  $checks = @(
    @{ file = 'apps/api/src/services/checkoutService.js'; pattern = 'publishOrderCreatedEvents|publishOrderStatusEvent' },
    @{ file = 'apps/api/src/services/marketplaceService.js'; pattern = 'publishDomainEvent' },
    @{ file = 'apps/api/src/routes/auth.js'; pattern = 'publishDomainEvent' },
    @{ file = 'apps/api/src/routes/customer.js'; pattern = 'publishDomainEvent' }
  )
  foreach ($item in $checks) {
    if (-not (Test-Path $item.file)) { throw "Missing $($item.file)" }
    $content = Get-Content $item.file -Raw
    if ($content -notmatch $item.pattern) { throw "$($item.file) not wired to event bus" }
  }
}

# In-App Notifications
Test-Check 'Customer notification center page exists' {
  if (-not (Test-Path 'apps/web/app/account/notifications/page.jsx')) { throw 'Missing customer page' }
}

Test-Check 'Vendor notification center page exists' {
  if (-not (Test-Path 'apps/web/app/vendor/notifications/page.jsx')) { throw 'Missing vendor page' }
}

Test-Check 'Admin notification center page exists' {
  if (-not (Test-Path 'apps/web/app/admin/notifications/page.jsx')) { throw 'Missing admin page' }
}

Test-Check 'Unified notifications API supports list filters' {
  $route = Get-Content 'apps/api/src/routes/notifications.js' -Raw
  foreach ($param in @('archived', 'unreadOnly', 'category', 'q')) {
    if ($route -notmatch $param) { throw "Missing query param: $param" }
  }
}

# Provider Abstraction
Test-Check 'Provider registry with deliver() facade' {
  $p = Get-Content 'apps/api/src/services/notifications/providers.js' -Raw
  if ($p -notmatch 'registerProvider') { throw 'registerProvider missing' }
  if ($p -notmatch 'export async function deliver') { throw 'deliver() missing' }
}

Test-Check 'Email SMS push adapters present' {
  $p = Get-Content 'apps/api/src/services/notifications/providers.js' -Raw
  foreach ($fn in @('deliverEmail', 'deliverSms', 'deliverPush', 'deliverInApp')) {
    if ($p -notmatch $fn) { throw "$fn missing" }
  }
}

# Preferences
Test-Check 'Mandatory security channels enforced' {
  $s = Get-Content 'apps/api/src/services/notificationService.js' -Raw
  if ($s -notmatch 'MANDATORY_CHANNELS') { throw 'Mandatory channels not defined' }
  if ($s -notmatch 'cannot be disabled') { throw 'Opt-out guard missing' }
}

Test-Check 'Preferences API exists' {
  $route = Get-Content 'apps/api/src/routes/notifications.js' -Raw
  if ($route -notmatch '/preferences') { throw 'Preferences route missing' }
}

# Reliability
Test-Check 'Idempotency keys on notifications and outbox' {
  $m = Get-Content 'apps/api/src/db/migrations/009_notification_platform.sql' -Raw
  if ($m -notmatch 'idempotency_key') { throw 'Idempotency schema missing' }
}

Test-Check 'Retry with exponential backoff' {
  $s = Get-Content 'apps/api/src/services/notificationService.js' -Raw
  if ($s -notmatch 'processDeliveryRetries') { throw 'Retry processor missing' }
  if ($s -notmatch '2 \*\* row\.attempts') { throw 'Exponential backoff missing' }
}

Test-Check 'Delivery attempts logged' {
  $m = Get-Content 'apps/api/src/db/migrations/009_notification_platform.sql' -Raw
  if ($m -notmatch 'notification_deliveries') { throw 'Delivery log table missing' }
}

# Analytics
Test-Check 'Analytics captures delivery metrics' {
  $s = Get-Content 'apps/api/src/services/notificationService.js' -Raw
  foreach ($metric in @('delivered', 'opened', 'clicked', 'failed', 'optOut')) {
    if ($s -notmatch $metric) { throw "Metric $metric missing" }
  }
}

Test-Check 'Open tracking on mark read' {
  $s = Get-Content 'apps/api/src/services/notificationService.js' -Raw
  if ($s -notmatch 'recordDeliveryMetric') { throw 'Open tracking missing' }
}

# Live API checks (optional)
Test-Check 'API health' {
  $r = Invoke-RestMethod -Uri "$base/health" -Method Get -TimeoutSec 5
  if (-not $r.ok) { throw 'API not healthy' }
}

Test-Check 'Notifications route mounted (401 without auth)' {
  try {
    Invoke-RestMethod -Uri "$base/api/notifications/unread-count" -Method Get -TimeoutSec 5
    throw 'Expected 401'
  } catch {
    if ($_.Exception.Response.StatusCode.value__ -ne 401) { throw "Expected 401, got $($_.Exception.Message)" }
  }
}

Write-Host ''
$checks | ForEach-Object { Write-Host $_ }
Write-Host ''
Write-Host "Phase 8 DoD: $passed passed, $failed failed"
if ($failed -gt 0) { exit 1 }
Write-Host 'PHASE 8 DEFINITION OF DONE - READY FOR PHASE 9'
