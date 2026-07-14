$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$messages = Join-Path $root 'messages'
$en = Join-Path $messages 'en'
$ti = Join-Path $messages 'ti'
$am = Join-Path $messages 'am'
New-Item -ItemType Directory -Force -Path $ti | Out-Null
New-Item -ItemType Directory -Force -Path $am | Out-Null
Get-ChildItem $en -Filter *.json | ForEach-Object {
  $tiTarget = Join-Path $ti $_.Name
  $amTarget = Join-Path $am $_.Name
  if (-not (Test-Path $tiTarget)) { Copy-Item $_.FullName $tiTarget }
  if (-not (Test-Path $amTarget)) { Copy-Item $_.FullName $amTarget }
}
Write-Output "ti=$((Get-ChildItem $ti -Filter *.json).Count) am=$((Get-ChildItem $am -Filter *.json).Count)"
