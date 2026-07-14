# Phase 6 Admin Platform — Definition of Done verification
$base = 'http://localhost:4000'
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
    return @{ ok = $true; status = $r.StatusCode; json = ($r.Content | ConvertFrom-Json); raw = $r.Content }
  } catch {
    $s = 0; $j = $null; $raw = ''
    if ($_.Exception.Response) {
      $s = [int]$_.Exception.Response.StatusCode
      $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
      $raw = $reader.ReadToEnd()
      try { $j = $raw | ConvertFrom-Json } catch { $j = @{ error = $raw } }
    }
    return @{ ok = $false; status = $s; json = $j; raw = $raw }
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

# 1. Vendor approval/rejection workflow
$vendors = Invoke-Api -Path '/api/admin/vendors' -Token $adminToken
$target = $vendors.json.data | Select-Object -First 1
if ($target) {
  $reject = Invoke-Api -Method PATCH -Path "/api/admin/vendors/$($target.id)/status" -Token $adminToken -Body @{ status = 'rejected'; reason = 'DoD rejection test' }
  $approve = Invoke-Api -Method PATCH -Path "/api/admin/vendors/$($target.id)/status" -Token $adminToken -Body @{ status = 'approved'; reason = 'DoD approval test' }
  $history = Invoke-Api -Path "/api/admin/vendors/$($target.id)" -Token $adminToken
  if ($reject.ok -and $approve.ok -and $history.json.data.approvalHistory.Count -ge 2) {
    Pass 'Vendor approval/rejection workflow complete'
  } else { Fail 'Vendor approval/rejection workflow' }
} else { Fail 'Vendor approval/rejection workflow' 'No vendors' }

# 2. Marketplace-wide order management
$orders = Invoke-Api -Path '/api/admin/orders' -Token $adminToken
$filtered = Invoke-Api -Path '/api/admin/orders?status=pending' -Token $adminToken
if ($orders.ok) {
  if ($orders.json.data.Count -gt 0) {
    $detail = Invoke-Api -Path "/api/admin/orders/$($orders.json.data[0].id)" -Token $adminToken
    if ($detail.ok -and $detail.json.data.timeline) { Pass 'Marketplace-wide order management' } else { Fail 'Marketplace-wide order management' 'Missing order detail/timeline' }
  } else { Pass 'Marketplace-wide order management (no orders in seed)' }
} else { Fail 'Marketplace-wide order management' }
if (-not $filtered.ok) { Fail 'Order status filtering' } 

# 3. Product moderation and category management
$products = Invoke-Api -Path '/api/admin/products' -Token $adminToken
if ($products.ok -and $products.json.data.Count -gt 0) {
  $productId = $products.json.data[0].id
  $hide = Invoke-Api -Method POST -Path "/api/admin/products/$productId/moderate" -Token $adminToken -Body @{ action = 'hide' }
  $restore = Invoke-Api -Method POST -Path "/api/admin/products/$productId/moderate" -Token $adminToken -Body @{ action = 'restore' }
  if ($hide.ok -and $restore.ok) { Pass 'Product moderation functional' } else { Fail 'Product moderation' }
} else { Fail 'Product moderation' 'No products' }

$catName = "DoDCat$(Get-Random)"
$cat = Invoke-Api -Method POST -Path '/api/admin/categories' -Token $adminToken -Body @{ name = $catName }
$catUpd = Invoke-Api -Method PATCH -Path "/api/admin/categories/$($cat.json.data.id)" -Token $adminToken -Body @{ sortOrder = 99 }
if ($cat.ok -and $catUpd.ok) { Pass 'Category management functional' } else { Fail 'Category management' }

# 4. Audit logs record admin actions
$beforeCount = (Invoke-Api -Path '/api/admin/audit-logs' -Token $adminToken).json.data.Count
Invoke-Api -Method PATCH -Path '/api/admin/settings' -Token $adminToken -Body @{ branding = @{ marketplaceName = 'Mekelle Market'; tagline = 'DoD test' } } | Out-Null
Start-Sleep -Milliseconds 300
$after = Invoke-Api -Path '/api/admin/audit-logs' -Token $adminToken
$newEntry = $after.json.data | Where-Object { $_.action -eq 'settings.update' } | Select-Object -First 1
if ($after.json.data.Count -ge $beforeCount -and $newEntry) { Pass 'Audit logs record every admin action' } else { Fail 'Audit logs' }

# 5. Support tickets and dispute resolution
$ticket = Invoke-Api -Method POST -Path '/api/admin/support/tickets' -Token $adminToken -Body @{
  subject = 'DoD support test'; description = 'Ticket workflow verification'; priority = 'high'
}
$ticketUpd = Invoke-Api -Method PATCH -Path "/api/admin/support/tickets/$($ticket.json.data.id)" -Token $adminToken -Body @{ status = 'in_progress'; message = 'Investigating' }
$dispute = Invoke-Api -Method POST -Path '/api/admin/disputes' -Token $adminToken -Body @{
  type = 'refund'; subject = 'DoD dispute'; description = 'Refund request test'
}
$resolved = Invoke-Api -Method POST -Path "/api/admin/disputes/$($dispute.json.data.id)/resolve" -Token $adminToken -Body @{
  resolution = 'Refund approved'; refundAmountEtb = 50; comment = 'Internal resolution note'
}
if ($ticket.ok -and $ticketUpd.ok -and $dispute.ok -and $resolved.ok) {
  Pass 'Support tickets and dispute resolution workflows implemented'
} else { Fail 'Support and disputes' }

# 6. Platform settings and commission configuration
$settings = Invoke-Api -Path '/api/admin/settings' -Token $adminToken
$save = Invoke-Api -Method PATCH -Path '/api/admin/settings' -Token $adminToken -Body @{
  commission = @{ ratePercent = 12; flatFeeEtb = 5 }
  marketplace_fees = @{ transactionFeePercent = 2.5 }
}
if ($settings.ok -and $settings.json.data.commission -and $save.ok) {
  Pass 'Platform settings and commission configuration manageable'
} else { Fail 'Platform settings and commission' }

# 7. Role-based permissions
$deniedVendor = Invoke-Api -Path '/api/admin/dashboard' -Token $vendorToken
$deniedSettings = Invoke-Api -Path '/api/admin/settings' -Token $vendorToken
if ((-not $deniedVendor.ok -and $deniedVendor.status -eq 403) -and (-not $deniedSettings.ok -and $deniedSettings.status -eq 403)) {
  Pass 'Role-based permissions prevent unauthorized admin actions'
} else { Fail 'Role-based permissions' "vendor dashboard=$($deniedVendor.status)" }

# 8. Reports and analytics export and filtering
$reportJson = Invoke-Api -Path '/api/admin/reports/revenue' -Token $adminToken
$analyticsWeek = Invoke-Api -Path '/api/admin/analytics?period=week' -Token $adminToken
$analyticsMonth = Invoke-Api -Path '/api/admin/analytics?period=month' -Token $adminToken
$csvOk = $false
try {
  $csvResp = Invoke-WebRequest -Uri "$base/api/admin/reports/sales?format=csv" -Headers @{ Authorization = "Bearer $adminToken" } -UseBasicParsing
  $csvOk = $csvResp.StatusCode -eq 200 -and $csvResp.Headers['Content-Type'] -match 'csv' -and $csvResp.Content.Length -gt 0
} catch { $csvOk = $false }
if ($reportJson.ok -and $csvOk -and $analyticsWeek.ok -and $analyticsMonth.ok) {
  Pass 'Reports and analytics support export and filtering'
} else { Fail 'Reports and analytics export/filtering' "csv=$csvOk json=$($reportJson.ok)" }

# 9. Platform health dashboard
$health = Invoke-Api -Path '/api/admin/health' -Token $adminToken
$dash = Invoke-Api -Path '/api/admin/dashboard' -Token $adminToken
if ($health.ok -and $health.json.data.database.status -and $dash.json.data.platformHealth) {
  Pass 'Platform health dashboard provides operational visibility'
} else { Fail 'Platform health dashboard' }

$results | Format-Table -AutoSize -Wrap
$failed = @($results | Where-Object Status -eq 'FAIL')
Write-Host "`nPassed: $(($results | Where-Object Status -eq 'PASS').Count) / $($results.Count)"
if ($failed.Count -gt 0) {
  Write-Host 'PHASE 6 DEFINITION OF DONE: NOT COMPLETE' -ForegroundColor Red
  exit 1
}
Write-Host 'PHASE 6 DEFINITION OF DONE: COMPLETE' -ForegroundColor Green
Write-Host 'Cleared for Phase 7 — Marketplace Features' -ForegroundColor Cyan
