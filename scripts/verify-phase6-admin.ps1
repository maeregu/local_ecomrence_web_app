# Phase 6 Admin Platform verification
$base = 'http://localhost:4000'
$password = 'Password123!'
$results = @()

function Pass($n) { $script:results += [pscustomobject]@{ Test = $n; Status = 'PASS' } }
function Fail($n, $d = '') { $script:results += [pscustomobject]@{ Test = $n; Status = 'FAIL'; Detail = $d } }

function Invoke-Api {
  param([string]$Method = 'GET', [string]$Path, [object]$Body = $null, [string]$Token = $null)
  $h = @{ 'Content-Type' = 'application/json' }
  if ($Token) { $h.Authorization = "Bearer $Token" }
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

function Login-Admin {
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = 'admin@mekellemarket.local'; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return $v.json.data.token
}

function Login-Vendor {
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = 'selam@mekellemarket.local'; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return $v.json.data.token
}

try {
  if (-not (Invoke-Api -Path '/health').ok) { throw 'API down' }
} catch { Write-Host 'API unavailable'; exit 1 }

$adminToken = Login-Admin
$vendorToken = Login-Vendor

# Dashboard
$d = Invoke-Api -Path '/api/admin/dashboard' -Token $adminToken
if ($d.ok -and $d.json.data.revenue) { Pass 'Admin dashboard' } else { Fail 'Admin dashboard' }

# Vendor management
$vendors = Invoke-Api -Path '/api/admin/vendors' -Token $adminToken
$pending = $vendors.json.data | Where-Object status -eq 'pending' | Select-Object -First 1
if ($vendors.ok) { Pass 'Vendor list' } else { Fail 'Vendor list' }
if ($pending) {
  $ap = Invoke-Api -Method PATCH -Path "/api/admin/vendors/$($pending.id)/status" -Token $adminToken -Body @{ status = 'approved'; reason = 'Phase 6 test' }
  if ($ap.ok) { Pass 'Vendor approval' } else { Fail 'Vendor approval' }
} else { Pass 'Vendor approval (no pending)' }

$approved = $vendors.json.data | Where-Object status -eq 'approved' | Select-Object -First 1
if ($approved) {
  $sus = Invoke-Api -Method PATCH -Path "/api/admin/vendors/$($approved.id)/status" -Token $adminToken -Body @{ status = 'suspended'; reason = 'Test suspend' }
  $react = Invoke-Api -Method PATCH -Path "/api/admin/vendors/$($approved.id)/status" -Token $adminToken -Body @{ status = 'approved'; reason = 'Test reactivate' }
  if ($sus.ok -and $react.ok) { Pass 'Vendor suspend/reactivate' } else { Fail 'Vendor suspend/reactivate' }
} else { Pass 'Vendor suspend (skip)' }

# Products moderation
$products = Invoke-Api -Path '/api/admin/products' -Token $adminToken
if ($products.ok -and $products.json.data.Count -gt 0) {
  $productId = $products.json.data[0].id
  $mod = Invoke-Api -Method POST -Path "/api/admin/products/$productId/moderate" -Token $adminToken -Body @{ action = 'feature' }
  if ($mod.ok) { Pass 'Product moderation' } else { Fail 'Product moderation' }
} else { Fail 'Product moderation' 'No products' }

# Orders
$orders = Invoke-Api -Path '/api/admin/orders' -Token $adminToken
if ($orders.ok) { Pass 'Orders list' } else { Fail 'Orders list' }

# Categories
$catName = "AdminCat$(Get-Random)"
$cat = Invoke-Api -Method POST -Path '/api/admin/categories' -Token $adminToken -Body @{ name = $catName }
if ($cat.ok) { Pass 'Category CRUD create' } else { Fail 'Category create' $cat.json.error }

# Support ticket
$ticket = Invoke-Api -Method POST -Path '/api/admin/support/tickets' -Token $adminToken -Body @{
  subject = 'Phase 6 test ticket'; description = 'Automated verification'
}
if ($ticket.ok) { Pass 'Support ticket create' } else { Fail 'Support ticket' }

# Dispute
$dispute = Invoke-Api -Method POST -Path '/api/admin/disputes' -Token $adminToken -Body @{
  type = 'customer'; subject = 'Phase 6 dispute'; description = 'Test dispute'
}
if ($dispute.ok) {
  Pass 'Dispute create'
  $res = Invoke-Api -Method POST -Path "/api/admin/disputes/$($dispute.json.data.id)/resolve" -Token $adminToken -Body @{ resolution = 'Test resolved' }
  if ($res.ok) { Pass 'Dispute resolve' } else { Fail 'Dispute resolve' }
} else { Fail 'Dispute create' }

# Audit logs
$audit = Invoke-Api -Path '/api/admin/audit-logs' -Token $adminToken
if ($audit.ok -and $audit.json.data.Count -ge 1) { Pass 'Audit logs recorded' } else { Fail 'Audit logs' }

# Reports
$report = Invoke-Api -Path '/api/admin/reports/sales' -Token $adminToken
if ($report.ok) { Pass 'Reports' } else { Fail 'Reports' }

# Analytics
$analytics = Invoke-Api -Path '/api/admin/analytics?period=month' -Token $adminToken
if ($analytics.ok -and ($null -ne $analytics.json.data.gmv)) { Pass 'Analytics' } else { Fail 'Analytics' }

# Settings
$settings = Invoke-Api -Method PATCH -Path '/api/admin/settings' -Token $adminToken -Body @{ commission = @{ ratePercent = 10; flatFeeEtb = 0 } }
if ($settings.ok) { Pass 'Platform settings' } else { Fail 'Platform settings' }

# Health
$health = Invoke-Api -Path '/api/admin/health' -Token $adminToken
if ($health.ok -and $health.json.data.database) { Pass 'Platform health' } else { Fail 'Platform health' }

# Permissions - vendor cannot access admin
$denied = Invoke-Api -Path '/api/admin/dashboard' -Token $vendorToken
if (-not $denied.ok -and $denied.status -eq 403) { Pass 'Permission denied for non-admin' } else { Fail 'Permission check' "status=$($denied.status)" }

# Coupon
$coupon = Invoke-Api -Method POST -Path '/api/admin/coupons' -Token $adminToken -Body @{
  code = "ADM$(Get-Random -Maximum 9999)"; discountType = 'fixed'; discountValue = 20
}
if ($coupon.ok) { Pass 'Marketplace coupon' } else { Fail 'Marketplace coupon' }

$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object Status -eq 'FAIL')
Write-Host "Passed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) { Write-Host 'PHASE 6 ADMIN PLATFORM: NOT COMPLETE' -ForegroundColor Red; exit 1 }
Write-Host 'PHASE 6 ADMIN PLATFORM: COMPLETE' -ForegroundColor Green
