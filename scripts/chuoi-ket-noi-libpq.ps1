param(
  [string]$Url,
  [switch]$ChoPhepHienMatKhau
)

if ([string]::IsNullOrWhiteSpace($Url)) {
  $Url = $env:DATABASE_URL
}
if ([string]::IsNullOrWhiteSpace($Url)) {
  throw 'Pass -Url or set the DATABASE_URL environment variable.'
}

$uri = $null
if (-not [System.Uri]::TryCreate($Url, [System.UriKind]::Absolute, [ref]$uri) -or
    $uri.Scheme -notin @('postgres', 'postgresql') -or
    [string]::IsNullOrWhiteSpace($uri.Host)) {
  throw 'DATABASE_URL must be a valid PostgreSQL URI.'
}

$questionIndex = $Url.IndexOf('?')
$baseUrl = if ($questionIndex -ge 0) { $Url.Substring(0, $questionIndex) } else { $Url }
$query = if ($questionIndex -ge 0) { $Url.Substring($questionIndex + 1) } else { '' }
$keptParameters = @()
foreach ($parameter in ($query -split '&')) {
  if ([string]::IsNullOrWhiteSpace($parameter)) { continue }
  $key = ($parameter -split '=', 2)[0]
  $decodedKey = [System.Uri]::UnescapeDataString($key)
  if ($decodedKey -in @('schema', 'pgbouncer', 'connection_limit')) { continue }
  $keptParameters += $parameter
}

$libpqUrl = $baseUrl
if ($keptParameters.Count -gt 0) {
  $libpqUrl += '?' + ($keptParameters -join '&')
}

if (-not $ChoPhepHienMatKhau) {
  $atIndex = $libpqUrl.IndexOf('@')
  $schemeIndex = $libpqUrl.IndexOf('://')
  if ($atIndex -gt $schemeIndex) {
    $userinfoStart = $schemeIndex + 3
    $userinfo = $libpqUrl.Substring($userinfoStart, $atIndex - $userinfoStart)
    $colonIndex = $userinfo.IndexOf(':')
    if ($colonIndex -ge 0) {
      $libpqUrl = $libpqUrl.Substring(0, $userinfoStart + $colonIndex + 1) +
        '****' + $libpqUrl.Substring($atIndex)
    }
  }
}

Write-Output $libpqUrl
