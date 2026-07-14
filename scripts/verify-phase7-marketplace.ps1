# Phase 7 Marketplace Intelligence verification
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

function Login-Customer {
  $email = "p7-$(Get-Random)@test.local"
  $phone = "+2519$((Get-Random -Maximum 99999999).ToString('00000000'))"
  Invoke-Api -Method POST -Path '/api/auth/register' -Body @{ name = 'P7 User'; email = $email; phone = $phone; password = $password; role = 'customer' } | Out-Null
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return @{ token = $v.json.data.token; id = $v.json.data.user.id }
}

try {
  if (-not (Invoke-Api -Path '/health').ok) { throw 'API down' }
} catch { Write-Host 'API unavailable'; exit 1 }

$customer = Login-Customer

$search = Invoke-Api -Path '/api/products?q=food&sort=highest_rated&page=1&limit=10'
if ($search.ok -and $search.json.meta) { Pass 'Advanced search with sort and pagination' } else { Fail 'Advanced search' }

$auto = Invoke-Api -Path '/api/marketplace/search/autocomplete?q=te'
if ($auto.ok) { Pass 'Search autocomplete' } else { Fail 'Search autocomplete' }

$trend = Invoke-Api -Path '/api/marketplace/search/trending'
if ($trend.ok) { Pass 'Trending searches' } else { Fail 'Trending searches' }

$rec = Invoke-Api -Path '/api/marketplace/recommendations?type=trending'
if ($rec.ok -and $rec.json.strategy) { Pass 'Recommendation engine' } else { Fail 'Recommendations' }

$cols = Invoke-Api -Path '/api/marketplace/collections'
if ($cols.ok -and $cols.json.data.Count -ge 1) {
  Pass 'Product collections list'
  $col = Invoke-Api -Path "/api/marketplace/collections/$($cols.json.data[0].slug)"
  if ($col.ok) { Pass 'Collection detail' } else { Fail 'Collection detail' }
} else { Fail 'Product collections' }

$products = Invoke-Api -Path '/api/products?limit=1'
if ($products.ok -and $products.json.data.Count -gt 0) {
  $productId = $products.json.data[0].id
  $rev = Invoke-Api -Method POST -Path "/api/marketplace/products/$productId/reviews" -Token $customer.token -Body @{ rating = 5; comment = 'Great product!' }
  $list = Invoke-Api -Path "/api/marketplace/products/$productId/reviews"
  if ($rev.ok -and $list.ok -and ($null -ne $list.json.meta.averageRating)) { Pass 'Reviews with rating breakdown' } else { Fail 'Reviews' }
  if ($list.json.data.Count -gt 0) {
    $revId = $list.json.data[0].id
    $help = Invoke-Api -Method POST -Path "/api/marketplace/reviews/$revId/helpful" -Token $customer.token
    if ($help.ok) { Pass 'Review helpful votes' } else { Fail 'Review helpful votes' }
  }
} else { Fail 'Reviews' 'No products' }

$wc = Invoke-Api -Path '/api/marketplace/wishlist/collections' -Token $customer.token
if ($wc.ok) { Pass 'Wishlist collections' } else { Fail 'Wishlist collections' }

$loy = Invoke-Api -Path '/api/marketplace/loyalty' -Token $customer.token
if ($loy.ok) { Pass 'Loyalty account' } else { Fail 'Loyalty' }

$refCode = Invoke-Api -Path '/api/marketplace/referrals/code' -Token $customer.token
if ($refCode.ok) { Pass 'Referral code generation' } else { Fail 'Referral code' }

$evt = Invoke-Api -Method POST -Path '/api/marketplace/events' -Body @{ eventType = 'search_performed'; payload = @{ q = 'test' } }
if ($evt.ok) { Pass 'Marketplace analytics events' } else { Fail 'Analytics events' }

$promo = Invoke-Api -Path '/api/marketplace/promotions'
if ($promo.ok) { Pass 'Promotion engine list' } else { Fail 'Promotions' }

$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object Status -eq 'FAIL')
Write-Host "Passed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) { Write-Host 'PHASE 7: NOT COMPLETE' -ForegroundColor Red; exit 1 }
Write-Host 'PHASE 7 MARKETPLACE INTELLIGENCE: COMPLETE' -ForegroundColor Green
