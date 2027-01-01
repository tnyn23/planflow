param(
    [switch]$ForceBuild,
    [switch]$ShortcutOnly
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$LauncherPs1 = Join-Path $PSScriptRoot "launch-planflow.ps1"
$LauncherVbs = Join-Path $PSScriptRoot "launch-planflow.vbs"
$ExePath = Join-Path $RepoRoot "target\release\planflow.exe"
$BuildStampPath = Join-Path $RepoRoot "target\.planflow-build-stamp"
$IconPath = Join-Path $RepoRoot "src-tauri\icons\icon.ico"

if (-not $ShortcutOnly -and (-not (Test-Path $ExePath) -or -not (Test-Path $BuildStampPath) -or $ForceBuild)) {
    Write-Host "[PlanFlow] Đang biên dịch bản Release (có thể mất vài phút ở lần đầu)..." -ForegroundColor Cyan
    $global:LASTEXITCODE = 0
    $buildParams = @{
        BuildOnly = $true
        SkipFetch = $true
    }
    if ($ForceBuild) {
        $buildParams.ForceBuild = $true
    }
    & $LauncherPs1 @buildParams
    if (-not $? -or ($null -ne $LASTEXITCODE -and $LASTEXITCODE -ne 0)) {
        throw "Biên dịch PlanFlow thất bại (exit code $LASTEXITCODE)."
    }
}

$wscriptPath = Join-Path $env:SystemRoot "System32\wscript.exe"
$desktopDir = [Environment]::GetFolderPath("Desktop")
$startMenuDir = Join-Path $env:APPDATA "Microsoft\Windows\Start Menu\Programs"
$targets = @(
    (Join-Path $desktopDir "PlanFlow.lnk"),
    (Join-Path $startMenuDir "PlanFlow.lnk")
)

# Tao ten file icon co hash trong target/ (git-ignore) de vuot cache icon cu cua Windows Explorer
$resolvedIconLocation = "$ExePath,0"
if (Test-Path $IconPath) {
    $targetDir = Join-Path $RepoRoot "target"
    if (-not (Test-Path $targetDir)) {
        New-Item -ItemType Directory -Force -Path $targetDir | Out-Null
    }
    $hash8 = (Get-FileHash -Algorithm SHA256 -LiteralPath $IconPath).Hash.Substring(0, 8).ToLowerInvariant()
    $versionedIconPath = Join-Path $targetDir "planflow-icon-$hash8.ico"
    Get-ChildItem -LiteralPath $targetDir -Filter "planflow-icon-*.ico" -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -ne $versionedIconPath } |
        Remove-Item -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path $versionedIconPath)) {
        Copy-Item -LiteralPath $IconPath -Destination $versionedIconPath -Force
    }
    $resolvedIconLocation = "$versionedIconPath,0"
}

$shell = New-Object -ComObject WScript.Shell
foreach ($lnkPath in $targets) {
    $parent = Split-Path -Parent $lnkPath
    if (-not (Test-Path $parent)) {
        New-Item -ItemType Directory -Force -Path $parent | Out-Null
    }
    if (Test-Path $lnkPath) {
        Remove-Item -LiteralPath $lnkPath -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 150
    }
    $shortcut = $shell.CreateShortcut($lnkPath)
    $shortcut.TargetPath = $wscriptPath
    $shortcut.Arguments = "`"$LauncherVbs`""
    $shortcut.WorkingDirectory = $RepoRoot
    $shortcut.IconLocation = $resolvedIconLocation
    $shortcut.Description = "PlanFlow - Tu dong cap nhat tu Git va mo ung dung"
    $shortcut.Save()
    Write-Host "[PlanFlow] Đã tạo biểu tượng: $lnkPath" -ForegroundColor Green
}

# Ep Windows Explorer lam moi cache icon ngay lap tuc
try {
    Add-Type -Namespace Win32 -Name ShellRefresh -MemberDefinition '[System.Runtime.InteropServices.DllImport("shell32.dll")] public static extern void SHChangeNotify(int eventId, int flags, System.IntPtr item1, System.IntPtr item2);' -ErrorAction SilentlyContinue
    [Win32.ShellRefresh]::SHChangeNotify(0x08000000, 0x0000, [IntPtr]::Zero, [IntPtr]::Zero)
} catch {}
Start-Process -FilePath "ie4uinit.exe" -ArgumentList "-show" -WindowStyle Hidden -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "Hoàn tất! Từ giờ bạn chỉ cần mở 'PlanFlow' ngoài Desktop hoặc trong Start Menu." -ForegroundColor Green
Write-Host "PlanFlow sẽ mở ngay lập tức và tự kiểm tra, cập nhật ngầm ở nền từ Git (origin/main)."
