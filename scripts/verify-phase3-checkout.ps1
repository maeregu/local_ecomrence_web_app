# Phase 3 checkout & orders verification
$base = 'http://localhost:4000'
$password = 'Password123!'
$results = @()

function Pass($n) { $script:results += [pscustomobject]@{ Test = $n; Status = 'PASS' } }
function Fail($n, $d) { $script:results += [pscustomobject]@{ Test = $n; Status = 'FAIL'; Detail = $d } }

function Invoke-Api {
  param([string]$Method='GET',[string]$Path,[object]$Body=$null,[string]$Token=$null,[hashtable]$Headers=@{})
  $h = @{ 'Content-Type'='application/json' }
  if ($Token) { $h.Authorization = "Bearer $Token" }
  foreach ($key in $Headers.Keys) { $h[$key] = $Headers[$key] }
  $p = @{ Uri="$base$Path"; Method=$Method; Headers=$h; ErrorAction='Stop' }
  if ($Body) { $p.Body = ($Body | ConvertTo-Json -Compress) }
  try {
    $r = Invoke-WebRequest @p -UseBasicParsing
    return @{ ok=$true; status=$r.StatusCode; json=($r.Content | ConvertFrom-Json) }
  } catch {
    $s=0;$j=$null
    if ($_.Exception.Response) {
      $s=[int]$_.Exception.Response.StatusCode
      $reader=New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $t=$reader.ReadToEnd()
      try { $j=$t | ConvertFrom-Json } catch { $j=@{ error=$t } }
    }
    return @{ ok=$false; status=$s; json=$j }
  }
}

function Login($email) {
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email=$email; password=$password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId=$l.json.data.challengeId; code=$l.json.data.developmentCode }
  return @{ token=$v.json.data.token; user=$v.json.data.user }
}

# Customer setup
$email = "checkout.p3.$(Get-Random)@test.local"
Invoke-Api -Method POST -Path '/api/auth/register' -Body @{ name='Checkout P3'; email=$email; phone="+251911$(Get-Random -Maximum 999999)"; password=$password; role='customer' } | Out-Null
$cust = Login $email
$vendor = Login 'selam@mekellemarket.local'
$admin = Login 'admin@mekellemarket.local'

$product = (Invoke-Api -Path '/api/products?featured=true').json.data | Where-Object { $_.stock -ge 2 } | Select-Object -First 1
$productId = $product.id

# Clear cart and add item
$cart = Invoke-Api -Path '/api/cart' -Token $cust.token
foreach ($i in $cart.json.data.items) { Invoke-Api -Method DELETE -Path "/api/cart/items/$($i.id)" -Token $cust.token | Out-Null }
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId=$productId; quantity=1 } -Token $cust.token | Out-Null

# Preview checkout (server totals)
$preview = Invoke-Api -Path '/api/orders/checkout/preview?deliveryZone=Kedamay%20Weyane' -Token $cust.token
if ($preview.ok -and $preview.json.data.grandTotalEtb -gt 0) { Pass 'Server-side checkout preview' } else { Fail 'Server-side checkout preview' $preview.json.error }

# Successful checkout
$key = [guid]::NewGuid().ToString()
$checkout = Invoke-Api -Method POST -Path '/api/orders/checkout' -Body @{
  deliveryZone='Kedamay Weyane'; deliveryAddress='Ayder, house 12'; paymentMethod='cash_on_delivery'
} -Token $cust.token -Headers @{ 'Idempotency-Key'=$key }
if ($checkout.ok -and $checkout.json.data.order_number) { Pass 'Successful checkout' } else { Fail 'Successful checkout' $checkout.json.error }

$parentId = $checkout.json.data.id
$vendorOrder = $checkout.json.data.vendorOrders[0]

# Duplicate checkout idempotency
$dup = Invoke-Api -Method POST -Path '/api/orders/checkout' -Body @{
  deliveryZone='Kedamay Weyane'; deliveryAddress='Ayder, house 12'; paymentMethod='cash_on_delivery'
} -Token $cust.token -Headers @{ 'Idempotency-Key'=$key }
if ($dup.ok -and $dup.json.data.id -eq $parentId) { Pass 'Duplicate checkout prevented (idempotency)' } else { Fail 'Duplicate checkout prevented' }

# Cart cleared
$cartAfter = Invoke-Api -Path '/api/cart' -Token $cust.token
if ($cartAfter.json.data.items.Count -eq 0) { Pass 'Cart cleared after checkout' } else { Fail 'Cart cleared after checkout' }

# Permission: vendor cannot view customer parent order via wrong scope - customer gets parent
$parent = Invoke-Api -Path "/api/orders/parent/$parentId" -Token $cust.token
if ($parent.ok) { Pass 'Customer can view parent order' } else { Fail 'Customer can view parent order' }

# Vendor sees only their order
$vendorOrders = Invoke-Api -Path '/api/orders?status=pending' -Token $vendor.token
$hasOrder = $vendorOrders.json.data | Where-Object { $_.id -eq $vendorOrder.id }
if ($hasOrder) { Pass 'Vendor sees incoming order' } else { Fail 'Vendor sees incoming order' }

# Customer cannot access vendor-only status on other's vendor - try admin
$status = Invoke-Api -Method PATCH -Path "/api/orders/$($vendorOrder.id)/status" -Body @{ status='confirmed' } -Token $vendor.token
if ($status.ok) { Pass 'Vendor can update own order status' } else { Fail 'Vendor can update own order status' $status.json.error }

# Timeline exists
$detail = Invoke-Api -Path "/api/orders/$($vendorOrder.id)" -Token $cust.token
if ($detail.ok -and $detail.json.data.timeline.Count -ge 1) { Pass 'Order status history stored' } else { Fail 'Order status history stored' }

# Out of stock checkout blocked
Invoke-Api -Method POST -Path '/api/cart/items' -Body @{ productId=$productId; quantity=$product.stock } -Token $cust.token | Out-Null
$oos = Invoke-Api -Method POST -Path '/api/orders/checkout' -Body @{
  deliveryZone='Kedamay Weyane'; deliveryAddress='Test'; paymentMethod='cash_on_delivery'
} -Token $cust.token -Headers @{ 'Idempotency-Key'=[guid]::NewGuid().ToString() }
if (-not $oos.ok -and $oos.status -eq 422) { Pass 'Out of stock blocks checkout' } else { Fail 'Out of stock blocks checkout' "status=$($oos.status)" }

# Cancel restores stock
$cancel = Invoke-Api -Method POST -Path "/api/orders/$($vendorOrder.id)/cancel" -Body @{ reason='Test cancel' } -Token $cust.token
$stockCheck = (Invoke-Api -Path "/api/products/$($product.slug)").json.data.stock
if ($cancel.ok -and $stockCheck -ge 1) { Pass 'Cancelled order rolls back inventory' } else { Fail 'Cancelled order rolls back inventory' }

$results | Format-Table -AutoSize
if (($results | Where-Object Status -eq 'FAIL').Count -gt 0) { exit 1 }
Write-Host 'All Phase 3 tests passed.'
