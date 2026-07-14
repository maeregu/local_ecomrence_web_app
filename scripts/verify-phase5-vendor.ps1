# Phase 5 Vendor Portal verification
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

function Login-Vendor($email) {
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return $v.json.data.token
}

function New-CustomerToken {
  $email = "vp-customer.$(Get-Random)@test.local"
  $phone = "+2519$((Get-Random -Maximum 99999999).ToString('00000000'))"
  Invoke-Api -Method POST -Path '/api/auth/register' -Body @{ name = 'VP Customer'; email = $email; phone = $phone; password = $password; role = 'customer' } | Out-Null
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return $v.json.data.token
}

try {
  if (-not (Invoke-Api -Path '/health').ok) { throw 'API down' }
} catch { Write-Host 'API unavailable'; exit 1 }

$selamToken = Login-Vendor 'selam@mekellemarket.local'
$martaToken = Login-Vendor 'marta@mekellemarket.local'
$customerToken = New-CustomerToken

# Dashboard
$d = Invoke-Api -Path '/api/vendor/dashboard' -Token $selamToken
if ($d.ok -and $d.json.data.sales) { Pass 'Dashboard overview' } else { Fail 'Dashboard overview' }

# Store
$store = Invoke-Api -Method PATCH -Path '/api/vendor/store' -Body @{ businessPhone = '+251911000001'; description = 'Updated store' } -Token $selamToken
if ($store.ok) { Pass 'Store update' } else { Fail 'Store update' }

# Products
$cats = Invoke-Api -Path '/api/vendor/categories' -Token $selamToken
$catId = $cats.json.data[0].id
$sku = "SKU-$(Get-Random)"
$prod = Invoke-Api -Method POST -Path '/api/vendor/products' -Body @{
  name = "Test Product $sku"; categoryId = $catId; priceEtb = 100; stock = 10; sku = $sku; description = 'Test'
} -Token $selamToken
if ($prod.ok) { Pass 'Product create' } else { Fail 'Product create' $prod.json.error }
$prodId = $prod.json.data.id

$upd = Invoke-Api -Method PATCH -Path "/api/vendor/products/$prodId" -Body @{ stock = 15; priceEtb = 120 } -Token $selamToken
if ($upd.ok) { Pass 'Product update' } else { Fail 'Product update' }

Invoke-Api -Method DELETE -Path "/api/vendor/products/$prodId" -Token $selamToken | Out-Null
$restore = Invoke-Api -Method POST -Path "/api/vendor/products/$prodId/restore" -Token $selamToken
if ($restore.ok) { Pass 'Product restore' } else { Fail 'Product restore' }

# Inventory
$inv = Invoke-Api -Method PATCH -Path '/api/vendor/inventory' -Body @{
  updates = @(@{ productId = $prodId; stock = 20; reason = 'Bulk test' })
} -Token $selamToken
if ($inv.ok) { Pass 'Bulk inventory update' } else { Fail 'Bulk inventory update' $inv.json.error }

# Delivery zones
$zones = Invoke-Api -Method PUT -Path '/api/vendor/delivery-zones' -Body @{
  zones = @(@{ name = "Test Zone $(Get-Random)"; city = 'Mekelle'; feeEtb = 55; estimatedMinutes = 50; isActive = $true })
} -Token $selamToken
if ($zones.ok) { Pass 'Delivery zones' } else { Fail 'Delivery zones' $zones.json.error }

# Coupons
$coupon = Invoke-Api -Method POST -Path '/api/vendor/coupons' -Body @{
  code = "SAVE$(Get-Random -Maximum 999)"; discountType = 'percentage'; discountValue = 10; minPurchaseEtb = 50
} -Token $selamToken
if ($coupon.ok) { Pass 'Coupon create' } else { Fail 'Coupon create' $coupon.json.error }

# Analytics
$analytics = Invoke-Api -Path '/api/vendor/analytics?period=month' -Token $selamToken
if ($analytics.ok) { Pass 'Analytics' } else { Fail 'Analytics' }

# Customers
$customers = Invoke-Api -Path '/api/vendor/customers' -Token $selamToken
if ($customers.ok) { Pass 'Customers list' } else { Fail 'Customers list' }

# Notifications
$notes = Invoke-Api -Path '/api/vendor/notifications' -Token $selamToken
if ($notes.ok) { Pass 'Notifications' } else { Fail 'Notifications' }

# Permission: Marta cannot access Selam product
$peek = Invoke-Api -Path "/api/vendor/products/$prodId" -Token $martaToken
if (-not $peek.ok -and $peek.status -eq 404) { Pass 'Vendor cannot access another vendor product' } else { Fail 'Vendor cannot access another vendor product' "status=$($peek.status)" }

# Orders (vendor scoped)
$orders = Invoke-Api -Path '/api/vendor/orders' -Token $selamToken
if ($orders.ok) { Pass 'Vendor orders list' } else { Fail 'Vendor orders list' }

$results | Format-Table -AutoSize -Wrap
$failed = $results | Where-Object Status -eq 'FAIL'
Write-Host "Passed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) { Write-Host 'PHASE 5 VENDOR PORTAL: NOT COMPLETE' -ForegroundColor Red; exit 1 }
Write-Host 'PHASE 5 VENDOR PORTAL: COMPLETE' -ForegroundColor Green
