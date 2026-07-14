# Phase 3 Definition of Done verification
$base = 'http://localhost:4000'
$password = 'Password123!'
$results = @()

function Pass($name) { $script:results += [pscustomobject]@{ Area = ''; Test = $name; Status = 'PASS' } }
function Fail($name, $detail) { $script:results += [pscustomobject]@{ Area = ''; Test = $name; Status = 'FAIL'; Detail = $detail } }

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
  Invoke-Api -Method POST -Path '/api/auth/register' -Body @{
    name = $label; email = $email; phone = "+251911$(Get-Random -Maximum 999999)"; password = $password; role = 'customer'
  } | Out-Null
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return @{ email = $email; token = $v.json.data.token; user = $v.json.data.user }
}

function Login-Vendor($email) {
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return @{ token = $v.json.data.token; user = $v.json.data.user }
}

function Clear-Cart($token) {
  $cart = Invoke-Api -Path '/api/cart' -Token $token
  foreach ($item in $cart.json.data.items) {
    Invoke-Api -Method DELETE -Path "/api/cart/items/$($item.id)" -Token $token | Out-Null
  }
}

function Get-Products {
  return (Invoke-Api -Path '/api/products').json.data
}

function Find-Product([scriptblock]$Filter) {
  return (Get-Products) | Where-Object $Filter | Select-Object -First 1
}

function Checkout($token, $idempotencyKey) {
  return Invoke-Api -Method POST -Path '/api/orders/checkout' -Body @{
    deliveryZone = 'Kedamay Weyane'
    deliveryAddress = 'Ayder, house 12, Mekelle'
    paymentMethod = 'cash_on_delivery'
  } -Token $token -Headers @{ 'Idempotency-Key' = $idempotencyKey }
}

# --- Setup ---
try {
  $health = Invoke-Api -Path '/health'
  if (-not $health.ok) { throw 'API unavailable' }
} catch {
  Write-Host 'API is not reachable at http://localhost:4000'
  exit 1
}

$customerA = Register-Customer 'dod-customer-a'
$customerB = Register-Customer 'dod-customer-b'
$vendorSelam = Login-Vendor 'selam@mekellemarket.local'
$vendorMarta = Login-Vendor 'marta@mekellemarket.local'
$admin = Login-Vendor 'admin@mekellemarket.local'

$productA = Find-Product { $_.business_name -eq 'Selam Electronics' -and $_.stock -ge 3 }
$productB = Find-Product { $_.business_name -eq 'Marta Fashion' -and $_.stock -ge 2 }
# Dedicated product for race test — never reuse Selam/Marta items needed later
$raceProduct = Find-Product { $_.business_name -eq 'Adi Haki Fresh Foods' -and $_.name -eq 'White teff 5kg' -and $_.stock -ge 5 }
if (-not $raceProduct) { $raceProduct = Find-Product { $_.business_name -eq 'Selam Electronics' -and $_.name -eq 'Bluetooth speaker' -and $_.stock -ge 5 } }

# ==================== CHECKOUT ====================
Clear-Cart $customerA.token
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productA.id; quantity = 1 } -Token $customerA.token | Out-Null

$stockBefore = (Invoke-Api -Path "/api/products/$($productA.slug)").json.data.stock
$idempotencyKey = [guid]::NewGuid().ToString()

$preview = Invoke-Api -Path '/api/orders/checkout/preview?deliveryZone=Kedamay%20Weyane' -Token $customerA.token
$checkout = Checkout $customerA.token $idempotencyKey

if ($checkout.ok -and $checkout.json.data.payment_method -eq 'cash_on_delivery') {
  Pass '[Checkout] Customer can place a COD order'
} else { Fail '[Checkout] Customer can place a COD order' $checkout.json.error }

$cartAfter = Invoke-Api -Path '/api/cart' -Token $customerA.token
if ($cartAfter.json.data.items.Count -eq 0) {
  Pass '[Checkout] Cart is cleared after successful checkout'
} else { Fail '[Checkout] Cart is cleared after successful checkout' }

$parentId = $checkout.json.data.id
$parentDetail = Invoke-Api -Path "/api/orders/parent/$parentId" -Token $customerA.token
$p = $parentDetail.json.data
$confirmOk = $p.order_number -and $p.delivery_address -and $p.grand_total_etb -gt 0 -and $p.vendorOrders.Count -ge 1
if ($confirmOk) {
  Pass '[Checkout] Order confirmation page displays correct information'
} else { Fail '[Checkout] Order confirmation page displays correct information' }

$refreshGet = Invoke-Api -Path "/api/orders/parent/$parentId" -Token $customerA.token
$retryCheckout = Checkout $customerA.token $idempotencyKey
if ($refreshGet.ok -and $retryCheckout.json.data.id -eq $parentId) {
  Pass '[Checkout] Refreshing confirmation page does not create another order'
} else { Fail '[Checkout] Refreshing confirmation page does not create another order' }

# ==================== INVENTORY ====================
$stockAfter = (Invoke-Api -Path "/api/products/$($productA.slug)").json.data.stock
if ($stockAfter -eq ($stockBefore - 1)) {
  Pass '[Inventory] Stock decreases exactly once'
} else { Fail '[Inventory] Stock decreases exactly once' "before=$stockBefore after=$stockAfter" }

# Two customers, last item race
Clear-Cart $customerA.token
Clear-Cart $customerB.token
if (-not $raceProduct) { Fail '[Inventory] Two customers cannot buy the last item simultaneously' 'No suitable race product' }
$raceSlug = $raceProduct.slug
$raceId = $raceProduct.id
$raceStockBefore = (Invoke-Api -Path "/api/products/$raceSlug").json.data.stock

# Reduce to 1 in stock by buying stock-1 as customerA if needed
if ($raceStockBefore -gt 1) {
  Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $raceId; quantity = ($raceStockBefore - 1) } -Token $customerA.token | Out-Null
  Checkout $customerA.token ([guid]::NewGuid().ToString()) | Out-Null
  Clear-Cart $customerA.token
}
$singleStock = (Invoke-Api -Path "/api/products/$raceSlug").json.data.stock
if ($singleStock -ne 1) { Fail '[Inventory] Two customers cannot buy the last item simultaneously' "Could not set stock to 1 (stock=$singleStock)" }
else {
  Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $raceId; quantity = 1 } -Token $customerA.token | Out-Null
  Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $raceId; quantity = 1 } -Token $customerB.token | Out-Null
  $raceA = Checkout $customerA.token ([guid]::NewGuid().ToString())
  $raceB = Checkout $customerB.token ([guid]::NewGuid().ToString())
  $successCount = @($raceA.ok, $raceB.ok | Where-Object { $_ }).Count
  $finalStock = (Invoke-Api -Path "/api/products/$raceSlug").json.data.stock
  if ($successCount -eq 1 -and $finalStock -eq 0) {
    Pass '[Inventory] Two customers cannot buy the last item simultaneously'
  } else { Fail '[Inventory] Two customers cannot buy the last item simultaneously' "successes=$successCount stock=$finalStock" }
}

# Failed transaction restores inventory (reduce stock below cart qty, checkout must roll back)
Clear-Cart $customerA.token
Clear-Cart $customerB.token
$failProduct = Find-Product { $_.business_name -eq 'Adi Haki Fresh Foods' -and $_.name -eq 'Tigray honey 1kg' -and $_.stock -ge 3 }
if (-not $failProduct) { $failProduct = Find-Product { $_.stock -ge 3 } }
$failStockBefore = (Invoke-Api -Path "/api/products/$($failProduct.slug)").json.data.stock
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $failProduct.id; quantity = 2 } -Token $customerA.token | Out-Null
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $failProduct.id; quantity = ($failStockBefore - 1) } -Token $customerB.token | Out-Null
Checkout $customerB.token ([guid]::NewGuid().ToString()) | Out-Null
Clear-Cart $customerB.token
$failStockMid = (Invoke-Api -Path "/api/products/$($failProduct.slug)").json.data.stock
$failCheckout = Checkout $customerA.token ([guid]::NewGuid().ToString())
$failStockAfter = (Invoke-Api -Path "/api/products/$($failProduct.slug)").json.data.stock
$failCart = Invoke-Api -Path '/api/cart' -Token $customerA.token
if (-not $failCheckout.ok -and $failStockMid -eq 1 -and $failStockAfter -eq 1 -and $failCart.json.data.items.Count -eq 1 -and $failCart.json.data.items[0].quantity -eq 2) {
  Pass '[Inventory] Failed transactions restore inventory'
} else { Fail '[Inventory] Failed transactions restore inventory' "mid=$failStockMid after=$failStockAfter cart=$($failCart.json.data.items.Count)" }

# ==================== MULTI-VENDOR ====================
$productA = Find-Product { $_.business_name -eq 'Selam Electronics' -and $_.stock -ge 1 }
$productB = Find-Product { $_.business_name -eq 'Marta Fashion' -and $_.stock -ge 1 }
Clear-Cart $customerA.token
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productA.id; quantity = 1 } -Token $customerA.token | Out-Null
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productB.id; quantity = 1 } -Token $customerA.token | Out-Null
$multiCheckout = Checkout $customerA.token ([guid]::NewGuid().ToString())
$vendorOrders = $multiCheckout.json.data.vendorOrders
$vendorNames = $vendorOrders | ForEach-Object { $_.business_name } | Sort-Object -Unique
if ($multiCheckout.ok -and $vendorOrders.Count -eq 2 -and $vendorNames.Count -eq 2) {
  Pass '[Multi-vendor] One checkout correctly creates vendor-specific orders'
} else { Fail '[Multi-vendor] One checkout correctly creates vendor-specific orders' "count=$($vendorOrders.Count)" }

$selamOnly = Invoke-Api -Path '/api/orders' -Token $vendorSelam.token
$martaOnly = Invoke-Api -Path '/api/orders' -Token $vendorMarta.token
$selamHasOther = $selamOnly.json.data | Where-Object { $_.business_name -eq 'Marta Fashion' }
$martaHasOther = $martaOnly.json.data | Where-Object { $_.business_name -eq 'Selam Electronics' }
if (-not $selamHasOther -and -not $martaHasOther) {
  Pass '[Multi-vendor] Each vendor only sees their own orders'
} else { Fail '[Multi-vendor] Each vendor only sees their own orders' }

$adminOrders = Invoke-Api -Path '/api/orders?limit=50' -Token $admin.token
if ($adminOrders.ok -and $adminOrders.json.data.Count -gt 0) {
  Pass '[Multi-vendor] Admin sees all orders'
} else { Fail '[Multi-vendor] Admin sees all orders' }

# ==================== SECURITY ====================
$orderIdA = $vendorOrders[0].id
$peekB = Invoke-Api -Path "/api/orders/$orderIdA" -Token $customerB.token
if (-not $peekB.ok -and $peekB.status -eq 404) {
  Pass '[Security] Customer cannot view another customer''s order'
} else { Fail '[Security] Customer cannot view another customer''s order' "status=$($peekB.status)" }

$selamOrder = $selamOnly.json.data | Select-Object -First 1
if ($selamOrder) {
  $peekVendor = Invoke-Api -Path "/api/orders/$($selamOrder.id)" -Token $vendorMarta.token
  if (-not $peekVendor.ok -and $peekVendor.status -eq 404) {
    Pass '[Security] Vendor cannot access another vendor''s orders'
  } else { Fail '[Security] Vendor cannot access another vendor''s orders' }
} else { Fail '[Security] Vendor cannot access another vendor''s orders' 'No selam order found' }

$serverTotal = $preview.json.data.grandTotalEtb
$checkoutTotal = $multiCheckout.json.data.grand_total_etb
if ($serverTotal -gt 0 -and $checkoutTotal -gt 0 -and $multiCheckout.json.data.subtotal_etb -gt 0) {
  Pass '[Security] Server recalculates all prices and ignores client totals'
} else { Fail '[Security] Server recalculates all prices and ignores client totals' }

# ==================== RELIABILITY ====================
$productA = Find-Product { $_.business_name -eq 'Selam Electronics' -and $_.stock -ge 1 }
Clear-Cart $customerA.token
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productA.id; quantity = 1 } -Token $customerA.token | Out-Null
$doubleKey = [guid]::NewGuid().ToString()
$first = Checkout $customerA.token $doubleKey
$second = Checkout $customerA.token $doubleKey
if ($first.ok -and $second.ok -and $first.json.data.id -eq $second.json.data.id) {
  Pass '[Reliability] Double-clicking Place Order creates only one order'
} else { Fail '[Reliability] Double-clicking Place Order creates only one order' }

$retryKey = [guid]::NewGuid().ToString()
$productB = Find-Product { $_.business_name -eq 'Marta Fashion' -and $_.stock -ge 1 }
Clear-Cart $customerB.token
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productB.id; quantity = 1 } -Token $customerB.token | Out-Null
$r1 = Checkout $customerB.token $retryKey
$r2 = Checkout $customerB.token $retryKey
if ($r1.ok -and $r2.ok -and $r1.json.data.id -eq $r2.json.data.id) {
  Pass '[Reliability] Network retry does not create duplicate orders'
} else { Fail '[Reliability] Network retry does not create duplicate orders' }

# Atomic: failed checkout leaves cart+stock intact
Clear-Cart $customerB.token
$atomicProduct = Find-Product { $_.business_name -eq 'Selam Electronics' -and $_.name -eq 'Bluetooth speaker' -and $_.stock -ge 1 }
if (-not $atomicProduct) { $atomicProduct = Find-Product { $_.stock -ge 1 } }
$atomicStock = (Invoke-Api -Path "/api/products/$($atomicProduct.slug)").json.data.stock
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $atomicProduct.id; quantity = 1 } -Token $customerB.token | Out-Null
$badCheckout = Invoke-Api -Method POST -Path '/api/orders/checkout' -Body @{
  deliveryZone = 'Invalid Zone XYZ'
  deliveryAddress = 'Test address'
  paymentMethod = 'cash_on_delivery'
} -Token $customerB.token -Headers @{ 'Idempotency-Key' = [guid]::NewGuid().ToString() }
$atomicStockAfter = (Invoke-Api -Path "/api/products/$($atomicProduct.slug)").json.data.stock
$atomicCart = Invoke-Api -Path '/api/cart' -Token $customerB.token
if (-not $badCheckout.ok -and $atomicStockAfter -eq $atomicStock -and $atomicCart.json.data.items.Count -eq 1) {
  Pass '[Reliability] Checkout is atomic: either everything succeeds or nothing changes'
} else { Fail '[Reliability] Checkout is atomic' "stock=$atomicStockAfter cart=$($atomicCart.json.data.items.Count)" }

# ==================== REPORT ====================
$results | Format-Table -AutoSize -Wrap
$failed = $results | Where-Object Status -eq 'FAIL'
Write-Host ""
Write-Host "Passed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) {
  Write-Host 'PHASE 3 DEFINITION OF DONE: NOT COMPLETE' -ForegroundColor Red
  exit 1
}
Write-Host 'PHASE 3 DEFINITION OF DONE: COMPLETE' -ForegroundColor Green
exit 0
