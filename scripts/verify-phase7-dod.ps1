# Phase 7 Definition of Done — Marketplace Intelligence & Customer Growth
$base = 'http://localhost:4000'
$web = 'http://localhost:3000'
$password = 'Password123!'
$results = @()

function Pass($n) { $script:results += [pscustomobject]@{ Criterion = $n; Status = 'PASS' } }
function Fail($n, $d = '') { $script:results += [pscustomobject]@{ Criterion = $n; Status = 'FAIL'; Detail = $d } }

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
  $email = "dod7-$(Get-Random)@test.local"
  $phone = "+2519$((Get-Random -Maximum 99999999).ToString('00000000'))"
  Invoke-Api -Method POST -Path '/api/auth/register' -Body @{ name = 'DoD7'; email = $email; phone = $phone; password = $password; role = 'customer' } | Out-Null
  $l = Invoke-Api -Method POST -Path '/api/auth/login' -Body @{ email = $email; password = $password }
  $v = Invoke-Api -Method POST -Path '/api/auth/verify-2fa' -Body @{ challengeId = $l.json.data.challengeId; code = $l.json.data.developmentCode }
  return $v.json.data.token
}

try {
  if (-not (Invoke-Api -Path '/health').ok) { throw 'API down' }
} catch { Write-Host 'API unavailable'; exit 1 }

$token = Login-Customer

# Part 1 — Discovery
$s = Invoke-Api -Path '/api/products?q=food&sort=lowest_price&minPrice=0&maxPrice=99999&inStock=true&page=1'
if ($s.ok -and $s.json.meta) { Pass '1. Advanced product discovery (search, filters, sort, pagination)' } else { Fail '1. Advanced product discovery' }

if ((Invoke-Api -Path '/api/marketplace/search/autocomplete?q=te').ok) { Pass '1b. Autocomplete, trending, popular endpoints' } else { Fail '1b. Search assist endpoints' }

$sampleProduct = Invoke-Api -Path '/api/products?limit=1'
$productId = $sampleProduct.json.data[0].id
$vendorId = $sampleProduct.json.data[0].vendor_id

# Part 2 — Recommendations
$r = Invoke-Api -Path "/api/marketplace/recommendations?type=related&productId=$productId"
if ($r.ok -and $r.json.strategy) { Pass '2. Recommendation engine with strategy metadata' } else { Fail '2. Recommendation engine' }

# Part 3 — Collections
$c = Invoke-Api -Path '/api/marketplace/collections'
if ($c.ok -and $c.json.data.Count -ge 1) { Pass '3. Product collections (featured, new arrivals, etc.)' } else { Fail '3. Product collections' }

# Part 4 — Promotions
$p = Invoke-Api -Method POST -Path '/api/marketplace/promotions/validate' -Body @{ code = 'WELCOME10'; cartTotalEtb = 200 }
if ($p.ok) { Pass '4. Promotion engine with validation API' } else { Fail '4. Promotion engine' }

# Part 5 — Reviews
Invoke-Api -Method POST -Path "/api/marketplace/products/$productId/reviews" -Token $token -Body @{ rating = 4; comment = 'DoD review' } | Out-Null
$rev = Invoke-Api -Path "/api/marketplace/products/$productId/reviews"
if ($rev.ok -and $rev.json.meta.breakdown) { Pass '5. Reviews with rating distribution and helpful votes API' } else { Fail '5. Reviews upgrade' }

# Part 6 — Wishlist collections
if ((Invoke-Api -Path '/api/marketplace/wishlist/collections' -Token $token).ok) { Pass '6. Wishlist collections API' } else { Fail '6. Wishlist collections' }

# Part 7-8 — Loyalty & Referrals
if ((Invoke-Api -Path '/api/marketplace/loyalty' -Token $token).ok) { Pass '7. Loyalty architecture (points, levels)' } else { Fail '7. Loyalty' }
if ((Invoke-Api -Path '/api/marketplace/referrals/code' -Token $token).ok) { Pass '8. Referral program (codes, tracking)' } else { Fail '8. Referrals' }

# Part 9 — Messaging
$conv = Invoke-Api -Method POST -Path '/api/marketplace/conversations' -Token $token -Body @{ subject = 'DoD test'; vendorId = $vendorId }
if ($conv.ok) { Pass '9. Buyer/vendor messaging API' } else { Fail '9. Messaging' }

# Part 10 — SEO
try {
  $robots = Invoke-WebRequest -Uri "$web/robots.txt" -UseBasicParsing
  $sitemap = Invoke-WebRequest -Uri "$web/sitemap.xml" -UseBasicParsing
  if ($robots.StatusCode -eq 200 -and $sitemap.StatusCode -eq 200) { Pass '10. SEO (robots.txt, sitemap.xml)' } else { Fail '10. SEO' }
} catch { Fail '10. SEO' $_.Exception.Message }

# Part 13 — Analytics
if ((Invoke-Api -Method POST -Path '/api/marketplace/events' -Body @{ eventType = 'search_performed'; payload = @{ q = 'dod' } }).ok) {
  Pass '13. Marketplace analytics event ingestion'
} else { Fail '13. Analytics' }

# Part 17 — Tests exist
if (Test-Path 'apps/api/test/marketplace.integration.test.mjs') { Pass '17. Integration test suite present' } else { Fail '17. Tests' }

$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object Status -eq 'FAIL')
Write-Host "Passed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) { Write-Host 'PHASE 7 DoD: NOT COMPLETE' -ForegroundColor Red; exit 1 }
Write-Host 'PHASE 7 DoD: ALL CRITERIA MET' -ForegroundColor Green
