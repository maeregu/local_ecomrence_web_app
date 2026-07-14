$app = Join-Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)) 'app'
$localeDir = Join-Path $app '[locale]'
New-Item -ItemType Directory -Force -Path $localeDir | Out-Null

$keep = @('layout.jsx', 'globals.css', 'sitemap.js', 'robots.js', '[locale]')
Get-ChildItem $app | Where-Object { $keep -notcontains $_.Name } | ForEach-Object {
  $dest = Join-Path $localeDir $_.Name
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  Move-Item $_.FullName $dest
}

function Fix-Imports {
  param([string]$FilePath, [int]$DepthFromApp)
  $content = Get-Content $FilePath -Raw
  $prefix = '../' * ($DepthFromApp + 1)
  $content = $content -replace "from '\.\./\.\./\.\./", "from '$prefix"
  $content = $content -replace 'from "\.\./\.\./\.\./', "from `"$prefix"
  $content = $content -replace "from '\.\./\.\./", "from '$prefix"
  $content = $content -replace 'from "\.\./\.\./', "from `"$prefix"
  $content = $content -replace "from '\.\./", "from '$prefix"
  $content = $content -replace 'from "\.\./', "from `"$prefix"
  Set-Content -Path $FilePath -Value $content -NoNewline
}

Get-ChildItem $localeDir -Recurse -Include *.jsx,*.js | ForEach-Object {
  $relative = $_.FullName.Substring($localeDir.Length + 1)
  $depth = ($relative -split '[\\/]').Count - 1
  Fix-Imports -FilePath $_.FullName -DepthFromApp $depth
}

Write-Output "Moved routes under [locale]"
