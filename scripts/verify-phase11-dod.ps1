# Phase 11 DoD verification (static checks)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$web = Join-Path $root 'apps\web'
$api = Join-Path $root 'apps\api'
$fail = 0

function Read-Text([string]$path) {
  return [System.IO.File]::ReadAllText($path)
}

function Check($name, $ok, $detail = '') {
  if ($ok) {
    Write-Host "PASS  $name $(if ($detail) { "- $detail" })" -ForegroundColor Green
  } else {
    Write-Host "FAIL  $name $(if ($detail) { "- $detail" })" -ForegroundColor Red
    $script:fail++
  }
}

Write-Host "`n=== Phase 11 i18n / Localization DoD ===`n"

# Languages infrastructure
Check 'Locales configured' (Test-Path -LiteralPath (Join-Path $web 'i18n\routing.js'))
$routing = Read-Text (Join-Path $web 'i18n\routing.js')
Check 'en/ti/am locales' ($routing -match "'en'" -and $routing -match "'ti'" -and $routing -match "'am'")
Check 'Middleware locale routing' (Test-Path -LiteralPath (Join-Path $web 'middleware.js'))
$localeLayout = Read-Text (Join-Path $web 'app\[locale]\layout.jsx')
Check 'Locale layout html lang' ($localeLayout -match 'lang=\{locale\}')
Check 'Language switcher hook' (Test-Path -LiteralPath (Join-Path $web 'hooks\useLocaleSwitch.js'))
Check 'Preferred language cookie sync' ((Read-Text (Join-Path $web 'context\AuthContext.jsx')) -match 'syncPreferredLanguageCookie')

# Message namespaces
$namespaces = @('common','navigation','auth','products','cart','checkout','orders','customer','vendor','admin','payments','notifications','validation','errors','emails','seo')
foreach ($locale in @('en','ti','am')) {
  $missingNs = @()
  foreach ($ns in $namespaces) {
    if (-not (Test-Path -LiteralPath (Join-Path $web "messages\$locale\$ns.json"))) { $missingNs += $ns }
  }
  Check "$locale namespaces complete" ($missingNs.Count -eq 0) ($missingNs -join ', ')
}

# Localization helpers
$formatJs = Read-Text (Join-Path $web 'lib\format.js')
$ethiopiaJs = Read-Text (Join-Path $web 'lib\ethiopia.js')
Check 'ETB formatting locale-aware' ($formatJs -match 'resolveIntlLocale' -and $formatJs -match "currency: 'ETB'")
Check 'Ethiopian phone validation' ($ethiopiaJs -match 'isValidEthiopianPhone')
Check 'Ethiopian address validation' ($ethiopiaJs -match 'validateEthiopianAddress')
Check 'Region/Zone/Woreda/Kebele terms' ($ethiopiaJs -match 'woreda' -and $ethiopiaJs -match 'kebele')
Check 'Validation messages hook' (Test-Path -LiteralPath (Join-Path $web 'hooks\useValidationMessages.js'))
Check 'Accept-Language on API client' ((Read-Text (Join-Path $web 'lib\apiClient.js')) -match 'Accept-Language')

# Notifications
$notif = Read-Text (Join-Path $api 'src\services\notificationService.js')
$engine = Read-Text (Join-Path $api 'src\services\notifications\templateEngine.js')
Check 'Notification locale resolution' ($notif -match 'preferred_language')
Check 'Templates pass locale' ($notif -match 'locale: userLocale')
Check 'In-app template localization' ($notif -match "renderNotificationTemplate\(templateSlug, 'in_app'")
Check 'Template locale fallback' ($engine -match "locale = 'en'")
Check 'TI/AM notification migration' (Test-Path -LiteralPath (Join-Path $api 'src\db\migrations\013_i18n_notification_locales.sql'))
$mig013 = Read-Text (Join-Path $api 'src\db\migrations\013_i18n_notification_locales.sql')
Check 'TI templates seeded' ($mig013 -match "'ti'")
Check 'AM templates seeded' ($mig013 -match "'am'")
Check 'Email+SMS+push+in_app channels' ($mig013 -match "'email'" -and $mig013 -match "'sms'" -and $mig013 -match "'push'" -and $mig013 -match "'in_app'")

# SEO & a11y
Check 'hreflang / alternates.languages' ($localeLayout -match 'languages:')
$sitemap = Read-Text (Join-Path $web 'app\sitemap.js')
Check 'Localized sitemap' ($sitemap -match 'alternates' -and $sitemap -match 'routing.locales')
Check 'OpenGraph locale metadata' ($localeLayout -match 'openGraph')

# Quality tooling
Check 'Translation QA script' (Test-Path -LiteralPath (Join-Path $web 'scripts\translation-qa.mjs'))
$loadMsg = Read-Text (Join-Path $web 'i18n\loadMessages.js')
Check 'Lazy-load messages' ($loadMsg -match 'messages/\$\{locale\}')
Check 'Message cache' ($loadMsg -match 'cache')
Check 'i18n unit tests' (Test-Path -LiteralPath (Join-Path $web 'lib\i18n.test.js'))
Check 'Phase 11 docs' (Test-Path -LiteralPath (Join-Path $root 'docs\PHASE11_I18N_LOCALIZATION.md'))

# Run QA
Write-Host "`nRunning translation QA...`n"
Push-Location $web
try {
  npm run i18n:qa | Out-Host
  Check 'Translation QA exit 0' ($LASTEXITCODE -eq 0)
} finally {
  Pop-Location
}

Write-Host ""
if ($fail -eq 0) {
  Write-Host "Phase 11 DoD: ALL CHECKS PASSED ($fail failures)" -ForegroundColor Green
  exit 0
} else {
  Write-Host "Phase 11 DoD: $fail CHECK(S) FAILED" -ForegroundColor Red
  exit 1
}
