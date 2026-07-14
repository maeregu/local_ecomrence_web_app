$localeDir = Join-Path (Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)) 'app\[locale]'

Get-ChildItem $localeDir -Recurse -Include *.jsx,*.js | ForEach-Object {
  $relative = $_.FullName.Substring($localeDir.Length + 1)
  $depth = ($relative -split '[\\/]').Count
  $up = '../' * ($depth + 1)

  $content = Get-Content $_.FullName -Raw
  $original = $content

  $content = [regex]::Replace($content, "from ['\`"]\.\./(?:\.\./)*(lib|components|context|hooks|services)(/", "from '$up`$1/")
  $content = [regex]::Replace($content, 'from [''"]\.\./(?:\.\./)*(lib|components|context|hooks|services)/', "from '$up`$1/")

  if ($content -ne $original) {
    Set-Content -Path $_.FullName -Value $content -NoNewline
  }
}

Write-Output 'Import paths fixed'
