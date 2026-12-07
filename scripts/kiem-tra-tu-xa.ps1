param(
  [Parameter(Mandatory=$true)][string]$Backend,
  [Parameter(Mandatory=$true)][string]$Frontend,
  [string]$TaiKhoan,
  [string]$MatKhau,
  [string]$CronSecret
)

$Backend = $Backend.TrimEnd('/')
$Frontend = $Frontend.TrimEnd('/')
$steps = @()

function Step([string]$name, [object]$ok, [string]$detail) {
  $isOk = $false
  if ($ok -is [System.Array]) {
    $isOk = @($ok | Where-Object {$_}).Count -gt 0
  } else {
    $isOk = [bool]$ok
  }
  $script:steps += [pscustomobject]@{
    Buoc = $name
    KetQua = $(if ($isOk) {'PASS'} else {'FAIL'})
    ChiTiet = $detail
  }
}

$healthCode = curl.exe -sS -o NUL -w '%{http_code}' "$Backend/api/v1/health"
Step 'Health backend' ($healthCode -eq '200') "HTTP $healthCode."

$corsIn = curl.exe -sS -i -X OPTIONS "$Backend/api/v1/auth/login" -H "Origin: $Frontend" -H 'Access-Control-Request-Method: POST' -H 'Access-Control-Request-Headers: Authorization,Content-Type,Idempotency-Key'
Step 'CORS origin frontend' ($corsIn -match 'access-control-allow-origin') 'Kiem tra header preflight tu frontend.'

$corsOut = curl.exe -sS -i -X OPTIONS "$Backend/api/v1/auth/login" -H 'Origin: https://mien-la.vercel.app' -H 'Access-Control-Request-Method: POST'
Step 'CORS tu mien la' ($corsOut -notmatch 'access-control-allow-origin') 'Mien ngoai khong nhan header CORS.'

$cronOff = curl.exe -sS -o NUL -w '%{http_code}' "$Backend/api/v1/internal/cron/daily"
Step 'Cron khong token' ($cronOff -in @('404','401')) "HTTP $cronOff."

if ($CronSecret) {
  $cronOn = curl.exe -sS -o NUL -w '%{http_code}' -H "Authorization: Bearer $CronSecret" "$Backend/api/v1/internal/cron/daily"
  Step 'Cron co token' ($cronOn -eq '200') "HTTP $cronOn."
}

$rootCode = curl.exe -sS -L -o NUL -w '%{http_code}' "$Frontend/"
Step 'Frontend /' ($rootCode -eq '200') "HTTP $rootCode."

$spaCode = curl.exe -sS -L -o NUL -w '%{http_code}' "$Frontend/dang-nhap"
Step 'Frontend /dang-nhap' ($spaCode -eq '200') "HTTP $spaCode."

$verifyCode = curl.exe -sS -o NUL -w '%{http_code}' "$Backend/api/v1/public/verify/token-gia"
Step 'Verify token gia' ($verifyCode -ne '500' -and $verifyCode -ne '502' -and $verifyCode -ne '503' -and $verifyCode -ne '504') "HTTP $verifyCode."

if ($TaiKhoan -and $MatKhau) {
  $body = @{maSo=$TaiKhoan;matKhau=$MatKhau} | ConvertTo-Json
  $loginCode = curl.exe -sS -o NUL -w '%{http_code}' -X POST "$Backend/api/v1/auth/login" -H 'Content-Type: application/json' --data-binary $body
  Step 'Tai khoan demo' ($loginCode -ne '401' -and $loginCode -ne '403' -and $loginCode -ne '500') "HTTP $loginCode."
}

$failed = @($steps | Where-Object {$_.KetQua -eq 'FAIL'}).Count
$steps | Format-Table -AutoSize
Write-Host "TONG KET | PASS=$($steps.Count-$failed) FAIL=$failed"
if ($failed -gt 0) { exit 1 }
