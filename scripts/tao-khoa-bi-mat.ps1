param(
  [int]$JwtBytes = 48,
  [int]$SignatureBytes = 48,
  [int]$CronBytes = 40
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function New-RandomSecret([int]$Bytes) {
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try {
    $buffer = New-Object byte[] $Bytes
    $rng.GetBytes($buffer)
    return ([BitConverter]::ToString($buffer).Replace('-', '')).ToLowerInvariant()
  } finally {
    $rng.Dispose()
  }
}

Write-Host 'JWT_SECRET=' -NoNewline
Write-Host (New-RandomSecret $JwtBytes)
Write-Host 'SIGNATURE_HMAC_SECRET=' -NoNewline
Write-Host (New-RandomSecret $SignatureBytes)
Write-Host 'CRON_SECRET=' -NoNewline
Write-Host (New-RandomSecret $CronBytes)
Write-Host ''
Write-Host 'Lưu các giá trị vào trình quản lý mật khẩu. Không dán bí mật vào chat, Git hoặc tài liệu.'
