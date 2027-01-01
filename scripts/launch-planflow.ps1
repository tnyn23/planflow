param(
    [switch]$BuildOnly,
    [switch]$SkipFetch,
    [switch]$BackgroundUpdate,
    [switch]$ForceBuild
)

$ErrorActionPreference = "Stop"

# Tu xac dinh thu muc goc repo tu vi tri script (khong hardcode duong dan)
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$TargetDir = Join-Path $RepoRoot "target"
$ExePath = Join-Path $TargetDir "release\planflow.exe"
$LiveExePath = Join-Path $TargetDir "planflow-live.exe"
$LockPath = Join-Path $TargetDir ".planflow-updating.lock"
$IconPath = Join-Path $RepoRoot "src-tauri\icons\icon.ico"
$BuildStampPath = Join-Path $TargetDir ".planflow-build-stamp"
$NpmStampPath = Join-Path $TargetDir ".planflow-npm-stamp"
$LogPath = Join-Path $TargetDir "planflow-updater.log"

# Chi hash cac dau vao thuc su anh huong toi ban build app (tranh rebuild oan khi sua docs/scripts)
$AppInputPaths = @(
    "src",
    "src-tauri",
    "crates",
    "index.html",
    "package.json",
    "package-lock.json",
    "Cargo.toml",
    "Cargo.lock",
    "vite.config.ts",
    "tsconfig.json"
)

if (-not (Test-Path $TargetDir)) {
    New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
}

function Write-UpdaterLog {
    param([string]$Message)
    $stamp = (Get-Date).ToString("yyyy-MM-dd HH:mm:ss")
    Add-Content -LiteralPath $LogPath -Value "[$stamp] $Message" -Encoding UTF8
}

function Ensure-Toolchain {
    # Tim cargo tren PATH hoac cac vi tri cai dat pho bien tren Windows
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
        $candidates = @(
            @{ Bin = (Join-Path $env:USERPROFILE ".cargo\bin"); CargoHome = (Join-Path $env:USERPROFILE ".cargo"); RustupHome = (Join-Path $env:USERPROFILE ".rustup") },
            @{ Bin = "F:\Rust\cargo\bin"; CargoHome = "F:\Rust\cargo"; RustupHome = "F:\Rust\rustup" }
        )
        foreach ($c in $candidates) {
            if (Test-Path (Join-Path $c.Bin "cargo.exe")) {
                $env:PATH = "$($c.Bin);$env:PATH"
                if (Test-Path $c.CargoHome) { $env:CARGO_HOME = $c.CargoHome }
                if (Test-Path $c.RustupHome) { $env:RUSTUP_HOME = $c.RustupHome }
                break
            }
        }
    }

    # Bo sung duong dan Node.js va Git mac dinh neu khoi chay tu wscript thieu PATH
    foreach ($dir in @(
        (Join-Path $env:ProgramFiles "nodejs"),
        (Join-Path $env:ProgramFiles "Git\cmd"),
        (Join-Path $env:LOCALAPPDATA "Programs\Git\cmd")
    )) {
        if ($dir -and (Test-Path $dir) -and ($env:PATH -notlike "*$dir*")) {
            $env:PATH = "$dir;$env:PATH"
        }
    }
}

function Invoke-GitCapture {
    param(
        [string[]]$GitArgs,
        [int]$TimeoutMs = 5000
    )
    $gitCmd = Get-Command git -ErrorAction SilentlyContinue
    if (-not $gitCmd) {
        return @{ Ok = $false; Output = ""; TimedOut = $false }
    }
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $gitCmd.Source
    $psi.Arguments = ($GitArgs | ForEach-Object {
        if ($_ -match '\s') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
    }) -join ' '
    $psi.WorkingDirectory = $RepoRoot
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.StandardErrorEncoding = [System.Text.Encoding]::UTF8

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()
    if (-not $proc.WaitForExit($TimeoutMs)) {
        try { $proc.Kill() } catch {}
        return @{ Ok = $false; Output = "TIMEOUT"; TimedOut = $true }
    }
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $combined = ($stdout + "`n" + $stderr).Trim()
    return @{ Ok = ($proc.ExitCode -eq 0); Output = $combined; TimedOut = $false }
}

function Get-StringSha256 {
    param([string]$Text)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
        $hash = $sha.ComputeHash($bytes)
        return ([BitConverter]::ToString($hash) -replace '-', '').ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function Get-PackageLockHash {
    $lockPath = Join-Path $RepoRoot "package-lock.json"
    if (-not (Test-Path $lockPath)) { return "" }
    return (Get-FileHash -Algorithm SHA256 -LiteralPath $lockPath).Hash.ToLowerInvariant()
}

function Get-SourceFingerprint {
    $headArgs = @("log", "-1", "--format=%H", "--") + $AppInputPaths
    $headRes = Invoke-GitCapture -GitArgs $headArgs -TimeoutMs 5000
    $head = if ($headRes.Ok -and -not [string]::IsNullOrWhiteSpace($headRes.Output)) {
        $headRes.Output.Trim()
    } else {
        "nogit"
    }

    $statusArgs = @("status", "--porcelain", "--") + $AppInputPaths
    $statusRes = Invoke-GitCapture -GitArgs $statusArgs -TimeoutMs 5000
    $statusText = if ($statusRes.Ok) { $statusRes.Output } else { "" }

    $diffArgs = @("diff", "HEAD", "--stat", "--") + $AppInputPaths
    $diffRes = Invoke-GitCapture -GitArgs $diffArgs -TimeoutMs 5000
    $diffText = if ($diffRes.Ok) { $diffRes.Output } else { "" }

    # Ghi nhan them mtime cua cac file app dang sua do de phat hien code moi chua commit
    $dirtyMeta = New-Object System.Text.StringBuilder
    if (-not [string]::IsNullOrWhiteSpace($statusText)) {
        foreach ($line in ($statusText -split "`r?`n")) {
            if ($line.Length -lt 4) { continue }
            $rel = $line.Substring(3).Trim().Trim('"')
            if ($rel -match '^(target|node_modules|dist)/') { continue }
            $full = Join-Path $RepoRoot $rel
            if (Test-Path -LiteralPath $full -PathType Leaf) {
                $item = Get-Item -LiteralPath $full
                [void]$dirtyMeta.AppendLine("$rel|$($item.Length)|$($item.LastWriteTimeUtc.Ticks)")
            }
        }
    }

    $raw = "$head`n---`n$statusText`n---`n$diffText`n---`n$($dirtyMeta.ToString())"
    return (Get-StringSha256 -Text $raw)
}

function Sync-LiveExe {
    if (-not (Test-Path $ExePath)) { return }
    # Khong ghi de khi planflow-live dang chay de tranh khoa file
    if (Get-Process -Name "planflow-live" -ErrorAction SilentlyContinue) { return }

    $srcItem = Get-Item -LiteralPath $ExePath
    $needCopy = $true
    if (Test-Path $LiveExePath) {
        $dstItem = Get-Item -LiteralPath $LiveExePath
        if ($srcItem.Length -eq $dstItem.Length -and $srcItem.LastWriteTimeUtc.Ticks -eq $dstItem.LastWriteTimeUtc.Ticks) {
            $needCopy = $false
        }
    }
    if ($needCopy) {
        Copy-Item -LiteralPath $ExePath -Destination $LiveExePath -Force
        # Dong bo thoi gian sua doi de lan mo sau so sanh nhanh bang 0 chi phi copy
        (Get-Item -LiteralPath $LiveExePath).LastWriteTimeUtc = $srcItem.LastWriteTimeUtc
    }
}

function Sync-ShortcutIconIfChanged {
    if (-not (Test-Path $IconPath)) { return }
    $hash8 = (Get-FileHash -Algorithm SHA256 -LiteralPath $IconPath).Hash.Substring(0, 8).ToLowerInvariant()
    $versionedIconPath = Join-Path $TargetDir "planflow-icon-$hash8.ico"
    if (Test-Path $versionedIconPath) { return }

    $installer = Join-Path $PSScriptRoot "install-desktop-shortcut.ps1"
    if (Test-Path $installer) {
        Write-UpdaterLog "Icon changed ($hash8); refreshing desktop shortcut..."
        & $installer -ShortcutOnly | Out-Null
    }
}

function Try-GitAutoUpdate {
    if ($SkipFetch) { return }
    if (-not (Test-Path (Join-Path $RepoRoot ".git"))) { return }

    $fetch = Invoke-GitCapture -GitArgs @("fetch", "origin", "main") -TimeoutMs 5000
    if (-not $fetch.Ok) {
        if ($fetch.TimedOut) {
            Write-UpdaterLog "git fetch timed out after 5s (offline or slow network)"
        } else {
            Write-UpdaterLog "git fetch skipped: $($fetch.Output)"
        }
        return
    }

    $behind = Invoke-GitCapture -GitArgs @("rev-list", "--count", "HEAD..origin/main") -TimeoutMs 5000
    if (-not $behind.Ok) { return }
    $count = 0
    [void][int]::TryParse($behind.Output.Trim(), [ref]$count)
    if ($count -le 0) { return }

    # Chi pull tu dong khi working tree sach de bao ve code nguoi dung dang sua do
    $status = Invoke-GitCapture -GitArgs @("status", "--porcelain") -TimeoutMs 5000
    if (-not $status.Ok -or -not [string]::IsNullOrWhiteSpace($status.Output)) {
        Write-UpdaterLog "origin/main is ahead by $count commit(s), but working tree is dirty; skipping auto-pull."
        return
    }

    Write-UpdaterLog "Pulling $count new commit(s) from origin/main..."
    $pull = Invoke-GitCapture -GitArgs @("pull", "--ff-only", "origin", "main") -TimeoutMs 15000
    if ($pull.Ok) {
        Write-UpdaterLog "git pull succeeded: $($pull.Output)"
    } else {
        Write-UpdaterLog "git pull failed: $($pull.Output)"
    }
}

# Tao cua so cap nhat nho dung tong mau giay kem PlanFlow (chay tren WinForms runspace rieng)
function Show-UpdateSplash {
    param([string]$InitialText)
    try {
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        Add-Type -AssemblyName System.Drawing | Out-Null

        $sync = [hashtable]::Synchronized(@{
            Text = $InitialText
            Done = $false
        })
        $rs = [runspacefactory]::CreateRunspace()
        $rs.ApartmentState = "STA"
        $rs.ThreadOptions = "ReuseThread"
        $rs.Open()
        $rs.SessionStateProxy.SetVariable("sync", $sync)

        $ps = [powershell]::Create()
        $ps.Runspace = $rs
        [void]$ps.AddScript({
            Add-Type -AssemblyName System.Windows.Forms
            Add-Type -AssemblyName System.Drawing

            $form = New-Object System.Windows.Forms.Form
            $form.Text = "PlanFlow"
            $form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
            $form.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen
            $form.Size = New-Object System.Drawing.Size(380, 118)
            $form.BackColor = [System.Drawing.ColorTranslator]::FromHtml("#F7F3EA")
            $form.TopMost = $true
            $form.ShowInTaskbar = $true

            $form.Add_Paint({
                param($s, $e)
                $pen = New-Object System.Drawing.Pen([System.Drawing.ColorTranslator]::FromHtml("#DCD4C6"), 2)
                $e.Graphics.DrawRectangle($pen, 1, 1, $s.Width - 2, $s.Height - 2)
                $pen.Dispose()
            })

            $title = New-Object System.Windows.Forms.Label
            $title.Text = "PlanFlow — Đang cập nhật"
            $title.Font = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
            $title.ForeColor = [System.Drawing.ColorTranslator]::FromHtml("#2D2A24")
            $title.Location = New-Object System.Drawing.Point(22, 18)
            $title.Size = New-Object System.Drawing.Size(336, 24)
            $form.Controls.Add($title)

            $statusLbl = New-Object System.Windows.Forms.Label
            $statusLbl.Text = $sync.Text
            $statusLbl.Font = New-Object System.Drawing.Font("Segoe UI", 9)
            $statusLbl.ForeColor = [System.Drawing.ColorTranslator]::FromHtml("#6E675B")
            $statusLbl.Location = New-Object System.Drawing.Point(22, 46)
            $statusLbl.Size = New-Object System.Drawing.Size(336, 22)
            $form.Controls.Add($statusLbl)

            $bar = New-Object System.Windows.Forms.ProgressBar
            $bar.Style = [System.Windows.Forms.ProgressBarStyle]::Marquee
            $bar.MarqueeAnimationSpeed = 28
            $bar.Location = New-Object System.Drawing.Point(22, 76)
            $bar.Size = New-Object System.Drawing.Size(336, 16)
            $bar.ForeColor = [System.Drawing.ColorTranslator]::FromHtml("#C96442")
            $form.Controls.Add($bar)

            $timer = New-Object System.Windows.Forms.Timer
            $timer.Interval = 120
            $timer.Add_Tick({
                if ($sync.Done) {
                    $timer.Stop()
                    $form.Close()
                    return
                }
                if ($statusLbl.Text -ne $sync.Text) {
                    $statusLbl.Text = $sync.Text
                }
            })
            $timer.Start()

            [System.Windows.Forms.Application]::Run($form)
            $timer.Dispose()
            $form.Dispose()
        })

        $handle = $ps.BeginInvoke()
        return @{ Sync = $sync; Runspace = $rs; Ps = $ps; Handle = $handle }
    } catch {
        Write-UpdaterLog "Splash skipped: $_"
        return $null
    }
}

function Set-SplashText {
    param($Splash, [string]$Text)
    if ($null -ne $Splash) {
        $Splash.Sync.Text = $Text
    }
}

function Close-UpdateSplash {
    param($Splash)
    if ($null -eq $Splash) { return }
    try {
        $Splash.Sync.Done = $true
        [void]$Splash.Handle.AsyncWaitHandle.WaitOne(2000)
        $Splash.Ps.EndInvoke($Splash.Handle)
    } catch {}
    try { $Splash.Ps.Dispose() } catch {}
    try { $Splash.Runspace.Dispose() } catch {}
}

function Show-ErrorDialog {
    param([string]$Message)
    if ($BuildOnly) {
        Write-Error $Message
        return
    }
    try {
        Add-Type -AssemblyName System.Windows.Forms | Out-Null
        [void][System.Windows.Forms.MessageBox]::Show(
            $Message,
            "PlanFlow Updater",
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Warning
        )
    } catch {
        Write-UpdaterLog "MessageBox failed: $_"
    }
}

function Invoke-LoggedStep {
    param(
        [string]$FilePath,
        [string]$Arguments
    )
    Write-UpdaterLog "RUN: $FilePath $Arguments"
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $FilePath
    $psi.Arguments = $Arguments
    $psi.WorkingDirectory = $RepoRoot
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.CreateNoWindow = $true
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.StandardErrorEncoding = [System.Text.Encoding]::UTF8

    $proc = New-Object System.Diagnostics.Process
    $proc.StartInfo = $psi
    [void]$proc.Start()
    $outTask = $proc.StandardOutput.ReadToEndAsync()
    $errTask = $proc.StandardError.ReadToEndAsync()
    $proc.WaitForExit()
    $stdout = $outTask.Result
    $stderr = $errTask.Result
    if (-not [string]::IsNullOrWhiteSpace($stdout)) {
        Add-Content -LiteralPath $LogPath -Value $stdout -Encoding UTF8
    }
    if (-not [string]::IsNullOrWhiteSpace($stderr)) {
        Add-Content -LiteralPath $LogPath -Value $stderr -Encoding UTF8
    }
    return ($proc.ExitCode -eq 0)
}

function Build-ReleaseApp {
    param($Splash)

    # Chi dung tien trinh planflow chay truc tiep target\release\planflow.exe (khong dung planflow-live)
    $running = Get-Process -Name "planflow" -ErrorAction SilentlyContinue
    if ($running) {
        Write-UpdaterLog "Stopping running planflow.exe before rebuild..."
        $running | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 700
    }

    $npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $npmCmd) { $npmCmd = Get-Command npm -ErrorAction SilentlyContinue }
    $cargoCmd = Get-Command cargo -ErrorAction SilentlyContinue
    if (-not $npmCmd -or -not $cargoCmd) {
        throw "Khong tim thay npm hoac cargo. Vui long cai dat Node.js va Rust."
    }

    $nodeModules = Join-Path $RepoRoot "node_modules"
    $lockHash = Get-PackageLockHash
    $savedNpmHash = if (Test-Path $NpmStampPath) { (Get-Content -LiteralPath $NpmStampPath -Raw).Trim() } else { "" }

    $viteBin = Join-Path $nodeModules ".bin\vite.cmd"
    $needNpmInstall = (-not (Test-Path $viteBin)) -or ($savedNpmHash -and $lockHash -and $lockHash -ne $savedNpmHash)
    if ($needNpmInstall) {
        Set-SplashText -Splash $Splash -Text "Đang cài gói giao diện mới..."
        $okNpmInstall = Invoke-LoggedStep -FilePath $npmCmd.Source -Arguments "install --no-audit --no-fund"
        if (-not $okNpmInstall) {
            throw "npm install that bai. Xem chi tiet tai $LogPath"
        }
    }

    Set-SplashText -Splash $Splash -Text "Đang biên dịch ứng dụng PlanFlow (Release)..."
    # Dung tauri build --no-bundle de nhung san thu muc dist/ vao file exe (tranh loi ket noi 127.0.0.1:1420)
    $tauriBin = Join-Path $nodeModules ".bin\tauri.cmd"
    if (Test-Path $tauriBin) {
        $okBuild = Invoke-LoggedStep -FilePath $tauriBin -Arguments "build --no-bundle"
    } else {
        $npxCmd = Get-Command npx.cmd -ErrorAction SilentlyContinue
        if (-not $npxCmd) { $npxCmd = Get-Command npx -ErrorAction SilentlyContinue }
        if (-not $npxCmd) {
            throw "Khong tim thay tauri CLI hoac npx."
        }
        $okBuild = Invoke-LoggedStep -FilePath $npxCmd.Source -Arguments "tauri build --no-bundle"
    }
    if (-not $okBuild -or -not (Test-Path $ExePath)) {
        throw "tauri build --no-bundle that bai. Xem chi tiet tai $LogPath"
    }
    if ($lockHash) {
        Set-Content -LiteralPath $NpmStampPath -Value $lockHash -NoNewline -Encoding UTF8
    }

    $fp = Get-SourceFingerprint
    Set-Content -LiteralPath $BuildStampPath -Value $fp -NoNewline -Encoding UTF8
    Sync-LiveExe
    Write-UpdaterLog "Release build complete. Stamp=$fp"
}

function Start-PlanFlowApp {
    if (-not (Test-Path $ExePath)) {
        throw "Khong tim thay $ExePath"
    }
    Sync-LiveExe
    $targetToRun = if (Test-Path $LiveExePath) { $LiveExePath } else { $ExePath }
    Start-Process -FilePath $targetToRun -WorkingDirectory $RepoRoot | Out-Null
}

function Start-BackgroundUpdaterProcess {
    $psExe = (Get-Command powershell.exe -ErrorAction SilentlyContinue).Source
    if (-not $psExe) { $psExe = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe" }
    $argList = @(
        "-NoProfile",
        "-ExecutionPolicy", "Bypass",
        "-WindowStyle", "Hidden",
        "-File", "`"$PSCommandPath`"",
        "-BackgroundUpdate"
    )
    if ($SkipFetch) {
        $argList += "-SkipFetch"
    }
    Start-Process -FilePath $psExe -ArgumentList ($argList -join ' ') -WorkingDirectory $RepoRoot -WindowStyle Hidden | Out-Null
}

# --- Luong chinh ---
Set-Location -LiteralPath $RepoRoot

$hadExe = Test-Path $ExePath
$oldStamp = if (Test-Path $BuildStampPath) { (Get-Content -LiteralPath $BuildStampPath -Raw).Trim() } else { "" }

# Che do 1: Cap nhat ngam o nen (khong chan UI, khong hien popup)
if ($BackgroundUpdate) {
    if (Test-Path $LockPath) {
        $existingPidText = (Get-Content -LiteralPath $LockPath -Raw -ErrorAction SilentlyContinue)
        $existingPid = 0
        if ($existingPidText -and [int]::TryParse($existingPidText.Trim(), [ref]$existingPid) -and $existingPid -gt 0) {
            $existingProc = Get-Process -Id $existingPid -ErrorAction SilentlyContinue
            if ($existingProc -and $existingProc.ProcessName -match '^(powershell|pwsh)$') {
                Write-UpdaterLog "Background update already running (PID=$existingPid); skipping."
                exit 0
            }
        }
    }

    Set-Content -LiteralPath $LockPath -Value "$PID" -NoNewline -Encoding UTF8
    try {
        try {
            (Get-Process -Id $PID).PriorityClass = [System.Diagnostics.ProcessPriorityClass]::BelowNormal
        } catch {}

        Ensure-Toolchain
        Try-GitAutoUpdate

        $currentStamp = Get-SourceFingerprint
        $needsBuild = (-not $hadExe) -or $ForceBuild -or ($currentStamp -ne $oldStamp)
        if (-not $needsBuild) {
            Sync-LiveExe
            exit 0
        }

        Write-UpdaterLog "Background rebuild required (hadExe=$hadExe, force=$ForceBuild, oldStamp=$oldStamp, newStamp=$currentStamp)"
        Build-ReleaseApp -Splash $null
        Sync-ShortcutIconIfChanged
        Write-UpdaterLog "Background update finished successfully."
    } catch {
        Write-UpdaterLog "Background update error: $_"
    } finally {
        Remove-Item -LiteralPath $LockPath -Force -ErrorAction SilentlyContinue
    }
    exit 0
}

# Che do 2: Chi bien dich (dung boi install-desktop-shortcut.ps1)
if ($BuildOnly) {
    Ensure-Toolchain
    Try-GitAutoUpdate
    $currentStamp = Get-SourceFingerprint
    $needsBuild = (-not $hadExe) -or $ForceBuild -or ($currentStamp -ne $oldStamp)
    if ($needsBuild) {
        Write-UpdaterLog "BuildOnly rebuild required (hadExe=$hadExe, force=$ForceBuild, oldStamp=$oldStamp, newStamp=$currentStamp)"
        Build-ReleaseApp -Splash $null
        Sync-ShortcutIconIfChanged
    } else {
        Sync-LiveExe
    }
    exit 0
}

# Che do 3: Mo binh thuong — neu da co exe thi mo NGAY LAP TUC (< 0.5s) va cap nhat ngam
if ($hadExe) {
    Start-PlanFlowApp
    Start-BackgroundUpdaterProcess
    exit 0
}

# Lan chay dau tien chua tung co exe -> hien splash va bien dich
Ensure-Toolchain
Try-GitAutoUpdate

$splash = Show-UpdateSplash -InitialText "Đang biên dịch PlanFlow lần đầu..."
try {
    Build-ReleaseApp -Splash $splash
    Sync-ShortcutIconIfChanged
    Set-SplashText -Splash $splash -Text "Hoàn tất! Đang mở PlanFlow..."
    Start-Sleep -Milliseconds 250
} catch {
    Write-UpdaterLog "Build error: $_"
    Close-UpdateSplash -Splash $splash
    Show-ErrorDialog "Không thể biên dịch PlanFlow:`n$_`n`nLog: $LogPath"
    exit 1
} finally {
    Close-UpdateSplash -Splash $splash
}

Start-PlanFlowApp
