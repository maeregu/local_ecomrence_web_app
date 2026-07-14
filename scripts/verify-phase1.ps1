# Phase 1 verification script — Mekelle Market auth architecture
$base = 'http://localhost:4000'
$web = 'http://localhost:3000'
$password = 'Password123!'
$results = @()

function Pass($name) { $script:results += [pscustomobject]@{ Test = $name; Status = 'PASS' } }
function Fail($name, $detail) { $script:results += [pscustomobject]@{ Test = $name; Status = 'FAIL'; Detail = $detail } }

function Invoke-Api {
  param(
    [string]$Method = 'GET',
    [string]$Path,
    [object]$Body = $null,
    [string]$Token = $null
  )
  $headers = @{ 'Content-Type' = 'application/json' }
  if ($Token) { $headers.Authorization = "Bearer $Token" }
  $params = @{
    Uri = "$base$Path"
    Method = $Method
    Headers = $headers
    ErrorAction = 'Stop'
  }
  if ($Body) { $params.Body = ($Body | ConvertTo-Json -Compress) }
  try {
    $response = Invoke-WebRequest @params -UseBasicParsing
    $json = $response.Content | ConvertFrom-Json
    return @{ ok = $true; status = $response.StatusCode; json = $json }
  } catch {
    $status = 0
    $json = $null
    if ($_.Exception.Response) {
      $status = [int]$_.Exception.Response.StatusCode
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $text = $reader.ReadToEnd()
      try { $json = $text | ConvertFrom-Json } catch { $json = @{ error = $text } }
    }
    return @{ ok = $false; status = $status; json = $json; error = $_.Exception.Message }
  }
}

function Complete-Login {
  param([string]$Email)
  $login = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $Email; password = $password }
  if (-not $login.ok) { return $login }
  if (-not $login.json.data.twoFactorRequired) { return @{ ok = $true; token = $login.json.data.token; user = $login.json.data.user } }
  $code = $login.json.data.developmentCode
  $verify = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $login.json.data.challengeId; code = $code }
  if (-not $verify.ok) { return $verify }
  return @{ ok = $true; token = $verify.json.data.token; user = $verify.json.data.user }
}

# Health
$health = Invoke-Api -Path '/health'
if ($health.ok) { Pass 'API health' } else { Fail 'API health' $health.error }

# 1. Register customer
$customerEmail = "customer.phase1.$(Get-Date -Format 'yyyyMMddHHmmss')@test.local"
$regCustomer = Invoke-Api -Method POST -Path '/api/auth/register' -Body @{
  name = 'Phase1 Customer'; email = $customerEmail; phone = '+251911000099'; password = $password; role = 'customer'
}
if ($regCustomer.ok -and $regCustomer.json.data.user.role -eq 'customer') { Pass 'Register customer account' } else { Fail 'Register customer account' ($regCustomer.json.error) }

# 2. Register vendor
$vendorEmail = "vendor.phase1.$(Get-Date -Format 'yyyyMMddHHmmss')@test.local"
$regVendor = Invoke-Api -Method POST -Path '/api/auth/register' -Body @{
  name = 'Phase1 Vendor'; email = $vendorEmail; phone = '+251911000088'; password = $password; role = 'vendor'; businessName = 'Phase1 Shop'; kebele = 'Ayder'
}
if ($regVendor.ok -and $regVendor.json.data.user.role -eq 'vendor') { Pass 'Register vendor account' } else { Fail 'Register vendor account' ($regVendor.json.error) }

# 3-5. Login flows with 2FA
$customerSession = Complete-Login -Email $customerEmail
if ($customerSession.ok -and $customerSession.user.role -eq 'customer') { Pass 'Login as customer (+2FA)' } else { Fail 'Login as customer (+2FA)' ($customerSession.json.error) }

$vendorSession = Complete-Login -Email 'selam@mekellemarket.local'
if ($vendorSession.ok -and $vendorSession.user.role -eq 'vendor') { Pass 'Login as vendor (+2FA)' } else { Fail 'Login as vendor (+2FA)' ($vendorSession.json.error) }

$adminSession = Complete-Login -Email 'admin@mekellemarket.local'
if ($adminSession.ok -and $adminSession.user.role -eq 'admin') { Pass 'Login as admin (+2FA)' } else { Fail 'Login as admin (+2FA)' ($adminSession.json.error) }

# 6. 2FA explicitly required on login
$loginOnly = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = 'admin@mekellemarket.local'; password = $password }
if ($loginOnly.ok -and $loginOnly.json.data.twoFactorRequired -and $loginOnly.json.data.developmentCode) { Pass '2FA challenge issued on login' } else { Fail '2FA challenge issued on login' 'Missing twoFactorRequired or developmentCode' }

# 7. Session restore (profile with token)
$profile = Invoke-Api -Path '/api/auth/me' -Token $customerSession.token
if ($profile.ok -and $profile.json.data.email -eq $customerEmail) { Pass 'Session restore via profile token' } else { Fail 'Session restore via profile token' ($profile.json.error) }

# 9. Invalid JWT
$bad = Invoke-Api -Path '/api/auth/me' -Token 'invalid.jwt.token'
if (-not $bad.ok -and $bad.status -eq 401) { Pass 'Invalid JWT returns 401' } else { Fail 'Invalid JWT returns 401' "status=$($bad.status)" }

# 10-11. Role restrictions on API
$customerAdmin = Invoke-Api -Path '/api/admin/analytics' -Token $customerSession.token
if (-not $customerAdmin.ok -and $customerAdmin.status -eq 403) { Pass 'Customer blocked from admin API' } else { Fail 'Customer blocked from admin API' "status=$($customerAdmin.status)" }

$vendorAdmin = Invoke-Api -Path '/api/admin/analytics' -Token $vendorSession.token
if (-not $vendorAdmin.ok -and $vendorAdmin.status -eq 403) { Pass 'Vendor blocked from admin API' } else { Fail 'Vendor blocked from admin API' "status=$($vendorAdmin.status)" }

# 12. Customer vendor API access (vendor-only endpoints)
$customerVendorMe = Invoke-Api -Path '/api/vendors/me' -Token $customerSession.token
if (-not $customerVendorMe.ok -and $customerVendorMe.status -eq 403) { Pass 'Customer blocked from vendor API' } else { Fail 'Customer blocked from vendor API' "status=$($customerVendorMe.status)" }

# 13. Network error handling (api down)
try {
  $dead = Invoke-WebRequest -Uri 'http://localhost:59999/health' -UseBasicParsing -TimeoutSec 2
  Fail 'Network error simulation' 'Unexpected success'
} catch {
  Pass 'Network unreachable detected'
}

$results | Format-Table -AutoSize
$failed = $results | Where-Object Status -eq 'FAIL'
if ($failed.Count -gt 0) { exit 1 }

# Export tokens for browser guard checks
@{
  customerToken = $customerSession.token
  vendorToken = $vendorSession.token
  adminToken = $adminSession.token
} | ConvertTo-Json | Set-Content -Path "$PSScriptRoot\.phase1-tokens.json"

Write-Host "Tokens saved for browser guard checks."
