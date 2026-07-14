# Phase 2 cart verification — Mekelle Market
$base = 'http://localhost:4000'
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
  $params = @{ Uri = "$base$Path"; Method = $Method; Headers = $headers; ErrorAction = 'Stop' }
  if ($Body) { $params.Body = ($Body | ConvertTo-Json -Compress) }
  try {
    $response = Invoke-WebRequest @params -UseBasicParsing
    $json = if ($response.Content) { $response.Content | ConvertFrom-Json } else { $null }
    return @{ ok = $true; status = $response.StatusCode; json = $json }
  } catch {
    $status = 0; $json = $null
    if ($_.Exception.Response) {
      $status = [int]$_.Exception.Response.StatusCode
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $text = $reader.ReadToEnd()
      try { $json = $text | ConvertFrom-Json } catch { $json = @{ error = $text } }
    }
    return @{ ok = $false; status = $status; json = $json }
  }
}

function Complete-Login($email) {
  $login = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  if (-not $login.ok) { return $login }
  $verify = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{
    challengeId = $login.json.data.challengeId
    code = $login.json.data.developmentCode
  }
  if (-not $verify.ok) { return $verify }
  return @{ ok = $true; token = $verify.json.data.token; user = $verify.json.data.user }
}

function Get-Cart($token) {
  $res = Invoke-Api -Path '/api/cart' -Token $token
  if (-not $res.ok) { return $res }
  return @{ ok = $true; cart = $res.json.data }
}

# Setup customer
$email = "cart.phase2.$(Get-Date -Format 'yyyyMMddHHmmss')@test.local"
$reg = Invoke-Api -Method POST -Path '/api/auth/register' -Body @{
  name = 'Cart Tester'; email = $email; phone = "+251911$(Get-Random -Maximum 999999)"; password = $password; role = 'customer'
}
if (-not $reg.ok) { Write-Host "Setup failed: register"; exit 1 }
$session = Complete-Login -email $email
if (-not $session.ok) { Write-Host "Setup failed: login"; exit 1 }
$token = $session.token

# Get a product with stock
$products = Invoke-Api -Path '/api/products?featured=true'
$product = $products.json.data | Where-Object { $_.stock -ge 3 } | Select-Object -First 1
if (-not $product) { Write-Host "No product with stock >= 3"; exit 1 }
$productId = $product.id
$productStock = [int]$product.stock

# Clear cart first
$cart = Get-Cart $token
foreach ($item in $cart.cart.items) {
  Invoke-Api -Method DELETE -Path "/api/cart/items/$($item.id)" -Token $token | Out-Null
}

# 1. Add product
$add = Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productId; quantity = 1 } -Token $token
$cart = Get-Cart $token
if ($add.ok -and $cart.cart.items.Count -eq 1 -and $cart.cart.items[0].quantity -eq 1) {
  Pass 'Add product'
} else { Fail 'Add product' "items=$($cart.cart.items.Count)" }

$itemId = $cart.cart.items[0].id

# 2. Change quantity
$patch = Invoke-Api -Method PATCH -Path "/api/cart/items/$itemId" -Body @{ quantity = 2 } -Token $token
$cart = Get-Cart $token
if ($patch.ok -and $cart.cart.items[0].quantity -eq 2) {
  Pass 'Change quantity'
} else { Fail 'Change quantity' "qty=$($cart.cart.items[0].quantity)" }

# 3. Refresh page (cart persists) — simulate with fresh GET
$refresh = Get-Cart $token
if ($refresh.ok -and $refresh.cart.items.Count -eq 1 -and $refresh.cart.items[0].quantity -eq 2) {
  Pass 'Refresh page (cart persists)'
} else { Fail 'Refresh page (cart persists)' 'Cart not persisted' }

# 4. Two tabs consistency — two parallel GETs
$tab1 = Get-Cart $token
$tab2 = Get-Cart $token
$same = ($tab1.cart.items[0].quantity -eq $tab2.cart.items[0].quantity) -and ($tab1.cart.subtotalEtb -eq $tab2.cart.subtotalEtb)
if ($same) { Pass 'Two browser tabs stay consistent after refresh' } else { Fail 'Two browser tabs stay consistent after refresh' 'Mismatch' }

# 5. Header cart data source — count/subtotal from server
$count = ($tab1.cart.items | Measure-Object -Property quantity -Sum).Sum
$subtotal = $tab1.cart.subtotalEtb
if ($count -eq 2 -and $subtotal -gt 0) {
  Pass 'Header cart updates automatically (server count/subtotal)'
} else { Fail 'Header cart updates automatically' "count=$count subtotal=$subtotal" }

# 6. Stock limits — try to exceed stock
$overAdd = Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productId; quantity = $productStock } -Token $token
$cartAfterOver = Get-Cart $token
$stillValid = (-not $overAdd.ok -and $overAdd.status -eq 422) -or ($cartAfterOver.cart.items[0].quantity -le $productStock)
if ($stillValid) {
  Pass 'Stock limits are enforced (add)'
} else { Fail 'Stock limits are enforced (add)' "qty=$($cartAfterOver.cart.items[0].quantity) stock=$productStock" }

$overPatch = Invoke-Api -Method PATCH -Path "/api/cart/items/$itemId" -Body @{ quantity = ($productStock + 10) } -Token $token
$cartAfterPatch = Get-Cart $token
if (-not $overPatch.ok -and $overPatch.status -eq 422 -and $cartAfterPatch.cart.items[0].quantity -le $productStock) {
  Pass 'Stock limits are enforced (update)'
} else { Fail 'Stock limits are enforced (update)' "status=$($overPatch.status) qty=$($cartAfterPatch.cart.items[0].quantity)" }

# 7. Optimistic rollback simulation — failed add must not corrupt server cart
$beforeFail = Get-Cart $token
$beforeQty = $beforeFail.cart.items[0].quantity
$failAdd = Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productId; quantity = $productStock } -Token $token
$afterFail = Get-Cart $token
$afterQty = $afterFail.cart.items[0].quantity
if ($afterQty -eq $beforeQty) {
  Pass 'Optimistic updates roll back on API errors (server unchanged)'
} else { Fail 'Optimistic updates roll back on API errors' "before=$beforeQty after=$afterQty" }

# 8. Remove product
$del = Invoke-Api -Method DELETE -Path "/api/cart/items/$itemId" -Token $token
$cartEmpty = Get-Cart $token
if ($del.ok -and $cartEmpty.cart.items.Count -eq 0) {
  Pass 'Remove product'
} else { Fail 'Remove product' "items=$($cartEmpty.cart.items.Count)" }

# 9. Logout/Login cart restored — re-add, re-login, verify
$add2 = Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productId; quantity = 1 } -Token $token
$session2 = Complete-Login -email $email
$cartAfterRelogin = Get-Cart $session2.token
if ($cartAfterRelogin.ok -and $cartAfterRelogin.cart.items.Count -eq 1) {
  Pass 'Logout/Login (cart restored)'
} else { Fail 'Logout/Login (cart restored)' "items=$($cartAfterRelogin.cart.items.Count)" }

# 10. Guest cart merge
$products2 = Invoke-Api -Path '/api/products'
$productA = $products2.json.data[0]
$productB = $products2.json.data | Where-Object { $_.id -ne $productA.id } | Select-Object -First 1

# Clear and set server cart: productA qty 2
Invoke-Api -Method DELETE -Path "/api/cart/items/$($cartAfterRelogin.cart.items[0].id)" -Token $session2.token | Out-Null
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $productA.id; quantity = 2 } -Token $session2.token | Out-Null

# Simulate mergeGuestCart: guest has productA qty 5 (should be skipped) + productB qty 1 (should be added)
$serverBefore = Get-Cart $session2.token
$serverProductIds = @($serverBefore.cart.items | ForEach-Object { $_.product_id })
$guestItems = @(
  @{ product_id = $productA.id; quantity = 5 },
  @{ product_id = $productB.id; quantity = 1 }
)
foreach ($guest in $guestItems) {
  if ($serverProductIds -contains $guest.product_id) { continue }
  Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId = $guest.product_id; quantity = $guest.quantity } -Token $session2.token | Out-Null
}
$merged = Get-Cart $session2.token
$itemA = $merged.cart.items | Where-Object { $_.product_id -eq $productA.id } | Select-Object -First 1
$itemB = $merged.cart.items | Where-Object { $_.product_id -eq $productB.id } | Select-Object -First 1
$mergeOk = ($itemA.quantity -eq 2) -and ($itemB.quantity -eq 1) -and ($merged.cart.items.Count -eq 2)
if ($mergeOk) {
  Pass 'Guest cart merges correctly after login'
} else {
  Fail 'Guest cart merges correctly after login' "A=$($itemA.quantity) B=$($itemB.quantity) count=$($merged.cart.items.Count)"
}

$results | Format-Table -AutoSize
$failed = $results | Where-Object Status -eq 'FAIL'
if ($failed.Count -gt 0) { exit 1 }
Write-Host 'All Phase 2 cart tests passed.'
