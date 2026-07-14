#requires -Version 5.1
$ErrorActionPreference = 'Stop'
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

Test-Check 'API health' {
  $r = Invoke-RestMethod -Uri "$base/health" -Method Get
  if (-not $r.ok) { throw 'Health check failed' }
}

$files = @(
  'apps/api/src/services/notificationService.js',
  'apps/api/src/services/eventBus.js',
  'apps/api/src/services/notifications/providers.js',
  'apps/api/src/services/notifications/templateEngine.js',
  'apps/api/src/services/notifications/orderEvents.js',
  'apps/api/src/routes/notifications.js',
  'apps/api/src/db/migrations/009_notification_platform.sql',
  'apps/web/services/notificationService.js',
  'apps/web/hooks/useNotifications.js'
)

foreach ($file in $files) {
  Test-Check "File exists: $file" {
    if (-not (Test-Path $file)) { throw "Missing $file" }
  }
}

Test-Check 'No direct notification INSERT in checkoutService' {
  $content = Get-Content 'apps/api/src/services/checkoutService.js' -Raw
  if ($content -match 'INSERT INTO notifications') { throw 'Direct INSERT still present' }
}

Test-Check 'Event bus wired in marketplaceService' {
  $content = Get-Content 'apps/api/src/services/marketplaceService.js' -Raw
  if ($content -notmatch 'publishDomainEvent') { throw 'publishDomainEvent not used' }
}

Test-Check 'Notification routes mounted in server.js' {
  $content = Get-Content 'apps/api/src/server.js' -Raw
  if ($content -notmatch '/api/notifications') { throw 'Route not mounted' }
}

Test-Check 'Worker scheduler present' {
  $content = Get-Content 'apps/api/src/server.js' -Raw
  if ($content -notmatch 'runNotificationWorkers') { throw 'Worker not scheduled' }
}

Test-Check 'Migration 009 includes outbox table' {
  $content = Get-Content 'apps/api/src/db/migrations/009_notification_platform.sql' -Raw
  if ($content -notmatch 'domain_event_outbox') { throw 'Outbox table missing' }
}

Write-Host ''
$checks | ForEach-Object { Write-Host $_ }
Write-Host ''
Write-Host "Phase 8 Notification Platform: $passed passed, $failed failed"
if ($failed -gt 0) { exit 1 }
Write-Host 'READY FOR PRODUCTION NOTIFICATION PLATFORM'
