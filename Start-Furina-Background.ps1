param([int]$Port = 47841)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$uri = "http://127.0.0.1:$Port/api/health"
function IsReady {
    try {
        $h = Invoke-RestMethod -Uri $uri -TimeoutSec 1
        return ($h.app -eq 'furina-progress')
    } catch { return $false }
}
$mutex = New-Object System.Threading.Mutex($false, "Local\FurinaProgressStartup-$Port")
$locked = $false
try {
    try { $locked = $mutex.WaitOne(20000) } catch [System.Threading.AbandonedMutexException] { $locked = $true }
    if (-not $locked) { throw 'Dashboard startup lock timed out' }
    if (IsReady) { exit 0 }
    $n = (Get-Command node.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (-not $n -or -not (Test-Path -LiteralPath $n -PathType Leaf)) {
        $pkg = Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1
        if ($pkg) { $n = Join-Path $pkg.InstallLocation 'dependencies\node\bin\node.exe' }
    }
    if (-not $n -or -not (Test-Path -LiteralPath $n -PathType Leaf)) { throw 'Node.js not found' }
    if (-not (Test-Path -LiteralPath (Join-Path $root 'server.mjs') -PathType Leaf)) { throw 'Dashboard server missing' }
    $previousPort = $env:FURINA_PROGRESS_PORT
    try {
        $env:FURINA_PROGRESS_PORT = [string]$Port
        $proc = Start-Process -FilePath $n -ArgumentList ('"' + (Join-Path $root 'server.mjs') + '"') -WorkingDirectory $root -WindowStyle Hidden -PassThru
    } finally { $env:FURINA_PROGRESS_PORT = $previousPort }
    for ($i = 0; $i -lt 30; $i++) {
        if (IsReady) { exit 0 }
        if ($proc.HasExited) { throw "Dashboard exited, code $($proc.ExitCode)" }
        Start-Sleep -Milliseconds 500
    }
    throw 'Dashboard did not become ready'
} catch {
    Write-Error $_.Exception.Message -ErrorAction Continue
    exit 1
} finally {
    if ($locked) { $mutex.ReleaseMutex() }
    $mutex.Dispose()
}
