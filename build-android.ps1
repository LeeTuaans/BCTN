# Script để build Android với TEMP folder ở ổ D
# Sử dụng: .\build-android.ps1

Write-Host "Setting TEMP folders to D:\Temp..." -ForegroundColor Green
$env:TEMP = "D:\Temp"
$env:TMP = "D:\Temp"
$env:TMPDIR = "D:\Temp"

# Tạo thư mục nếu chưa có
if (-not (Test-Path "D:\Temp")) {
    New-Item -ItemType Directory -Path "D:\Temp" -Force | Out-Null
    Write-Host "Created D:\Temp folder" -ForegroundColor Yellow
}

# Kiểm tra dung lượng trống
$drive = Get-PSDrive D
$freeSpaceGB = [math]::Round($drive.Free/1GB, 2)
Write-Host "Drive D: Free Space: $freeSpaceGB GB" -ForegroundColor Cyan

if ($freeSpaceGB -lt 5) {
    Write-Host "WARNING: Drive D has less than 5GB free space!" -ForegroundColor Red
    $continue = Read-Host "Continue anyway? (y/n)"
    if ($continue -ne "y") {
        exit
    }
}

# Xóa temp folders cũ của EAS
Write-Host "Cleaning old EAS temp folders..." -ForegroundColor Green
Remove-Item -Path "D:\Temp\eas-cli-*" -Recurse -Force -ErrorAction SilentlyContinue
Remove-Item -Path "$env:LOCALAPPDATA\Temp\eas-cli-*" -Recurse -Force -ErrorAction SilentlyContinue

# Build
Write-Host "`nStarting EAS build..." -ForegroundColor Green
eas build --platform android --profile preview --clear-cache
