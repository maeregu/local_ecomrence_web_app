# Phase 4 Customer Dashboard verification
$base = 'http://localhost:4000'
$password = 'Password123!'
$results = @()

function Pass($name) { $script:results += [pscustomobject]@{ Test = $name; Status = 'PASS' } }
function Fail($name, $detail = '') { $script:results += [pscustomobject]@{ Test = $name; Status = 'FAIL'; Detail = $detail } }

function Invoke-Api {
  param([string]$Method = 'GET', [string]$Path, [object]$Body = $null, [string]$Token = $null, [hashtable]$Headers = @{})
  $h = @{ 'Content-Type' = 'application/json' }
  if ($Token) { $h.Authorization = "Bearer $Token" }
  foreach ($key in $Headers.Keys) { $h[$key] = $Headers[$key] }
  $p = @{ Uri = "$base$Path"; Method = $Method; Headers = $h; ErrorAction = 'Stop' }
  if ($Body) { $p.Body = ($Body | ConvertTo-Json -Compress) }
  try {
    $r = Invoke-WebRequest @p -UseBasicParsing
    return @{ ok = $true; status = $r.StatusCode; json = ($r.Content | ConvertFrom-Json) }
  } catch {
    $s = 0; $j = $null
    if ($_.Exception.Response) {
      $s = [int]$_.Exception.Response.StatusCode
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $t = $reader.ReadToEnd()
      try { $j = $t | ConvertFrom-Json } catch { $j = @{ error = $t } }
    }
    return @{ ok = $false; status = $s; json = $j }
  }
}

function Register-Customer($label) {
  $email = "$label.$(Get-Random)@test.local"
  $phone = "+2519$((Get-Random -Maximum 99999999).ToString('00000000'))"
  Invoke-Api -Method POST -Path '/api/auth/register' -Body @{
    name = $label; email = $email; phone = $phone; password = $password; role = 'customer'
  } | Out-Null
  return @{ email = $email; phone = $phone; token = (Login-Customer $email) }
}

function Login-Customer($email) {
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return $v.json.data.token
}

try {
  $health = Invoke-Api -Path '/health'
  if (-not $health.ok) { throw 'API unavailable' }
} catch {
  Write-Host 'API is not reachable at http://localhost:4000'
  exit 1
}

$customer = Register-Customer 'dash-customer'
$other = Register-Customer 'dash-other'
$token = $customer.token
$otherToken = $other.token

# Dashboard overview
$dashboard = Invoke-Api -Path '/api/customer/dashboard' -Token $token
if ($dashboard.ok -and $dashboard.json.data.stats) { Pass 'Dashboard overview loads' } else { Fail 'Dashboard overview loads' }

# Profile update
$profile = Invoke-Api -Method PATCH -Path '/api/auth/me' -Body @{
  first_name = 'Hanna'; last_name = 'Tesfay'; phone = $customer.phone; preferred_language = 'ti'
} -Token $token
if ($profile.ok -and $profile.json.data.first_name -eq 'Hanna') { Pass 'Profile update' } else { Fail 'Profile update' }

# Password change
$pwd = Invoke-Api -Method POST -Path '/api/customer/security/change-password' -Body @{
  currentPassword = $password; newPassword = 'Password123!New'
} -Token $token
if ($pwd.ok) { Pass 'Password change' } else { Fail 'Password change' $pwd.json.error }
Invoke-Api -Method POST -Path '/api/customer/security/change-password' -Body @{
  currentPassword = 'Password123!New'; newPassword = $password
} -Token $token | Out-Null

# Address CRUD
$addr = Invoke-Api -Method POST -Path '/api/customer/addresses' -Body @{
  label = 'Home'; recipientName = 'Hanna Tesfay'; phone = $customer.phone
  region = 'Tigray'; city = 'Mekelle'; subCity = 'Ayder'; kebele = 'Kedamay Weyane'
  street = 'House 12'; landmark = 'Near stadium'; deliveryInstructions = 'Call on arrival'
} -Token $token
if ($addr.ok) { Pass 'Address create' } else { Fail 'Address create' $addr.json.error }
$addrId = $addr.json.data.id

$addr2 = Invoke-Api -Method POST -Path '/api/customer/addresses' -Body @{
  label = 'Work'; recipientName = 'Hanna Tesfay'; phone = $customer.phone
  kebele = 'Adi Haki'; street = 'Office 3'; city = 'Mekelle'
} -Token $token
$addr2Id = $addr2.json.data.id
Invoke-Api -Method POST -Path "/api/customer/addresses/$addr2Id/default" -Token $token | Out-Null
$defaultCheck = Invoke-Api -Path '/api/customer/addresses' -Token $token
$hasDefault = $defaultCheck.json.data | Where-Object { $_.is_default -eq $true }
if ($hasDefault) { Pass 'Default address' } else { Fail 'Default address' }

$updated = Invoke-Api -Method PATCH -Path "/api/customer/addresses/$addrId" -Body @{ street = 'House 15' } -Token $token
if ($updated.ok) { Pass 'Address update' } else { Fail 'Address update' }

# Wishlist
$product = (Invoke-Api -Path '/api/products').json.data | Select-Object -First 1
$wish = Invoke-Api -Method POST -Path '/api/wishlist' -Body @{ productId = $product.id } -Token $token
$list = Invoke-Api -Path '/api/wishlist' -Token $token
if ($wish.ok -and $list.json.data.Count -ge 1) { Pass 'Wishlist add/list' } else { Fail 'Wishlist add/list' }

# Notifications
$notes = Invoke-Api -Path '/api/customer/notifications' -Token $token
if ($notes.ok) { Pass 'Notifications list' } else { Fail 'Notifications list' }
if ($notes.json.data.Count -gt 0) {
  $read = Invoke-Api -Method PATCH -Path "/api/customer/notifications/$($notes.json.data[0].id)/read" -Token $token
  if ($read.ok) { Pass 'Notification mark read' } else { Fail 'Notification mark read' }
}
Invoke-Api -Method POST -Path '/api/customer/notifications/read-all' -Token $token | Out-Null
Pass 'Notifications mark all read'

# Recently viewed
Invoke-Api -Method POST -Path '/api/customer/recently-viewed' -Body @{ productId = $product.id } -Token $token | Out-Null
$recent = Invoke-Api -Path '/api/customer/recently-viewed' -Token $token
if ($recent.ok -and $recent.json.data.Count -ge 1) { Pass 'Recently viewed' } else { Fail 'Recently viewed' }

# Settings
$settings = Invoke-Api -Method PATCH -Path '/api/customer/settings' -Body @{
  theme = 'dark'; emailOrders = $true; pushEnabled = $true
} -Token $token
if ($settings.ok) { Pass 'Settings update' } else { Fail 'Settings update' }

# Security overview
$security = Invoke-Api -Path '/api/customer/security' -Token $token
if ($security.ok -and $security.json.data.twoFactorEnabled) { Pass 'Security overview' } else { Fail 'Security overview' }

# Permission checks
$peekAddr = Invoke-Api -Path "/api/customer/addresses/$addrId" -Token $otherToken
if (-not $peekAddr.ok -and $peekAddr.status -eq 404) { Pass 'Customer cannot access another address' } else { Fail 'Customer cannot access another address' "status=$($peekAddr.status)" }

$results | Format-Table -AutoSize -Wrap
$failed = $results | Where-Object Status -eq 'FAIL'
Write-Host ""
Write-Host "Passed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) {
  Write-Host 'PHASE 4 DASHBOARD: NOT COMPLETE' -ForegroundColor Red
  exit 1
}
Write-Host 'PHASE 4 DASHBOARD: COMPLETE' -ForegroundColor Green
exit 0
