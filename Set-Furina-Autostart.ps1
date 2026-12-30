[CmdletBinding(SupportsShouldProcess)]
param([switch]$Disable)
$ErrorActionPreference = 'Stop'
$launcher = Join-Path $PSScriptRoot 'Start-Furina-Background.ps1'
$startup = [Environment]::GetFolderPath('Startup')
if (-not $startup -or -not (Test-Path -LiteralPath $startup -PathType Container)) { throw 'Windows Startup folder not found' }
$link = Join-Path $startup 'Furina Progress Background.lnk'
$ps = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$argsValue = '-NoProfile -WindowStyle Hidden -File "' + $launcher + '"'
$w = New-Object -ComObject WScript.Shell
if (Test-Path -LiteralPath $link) {
    $existing = $w.CreateShortcut($link)
    if ($existing.Arguments -ne $argsValue -or $existing.TargetPath -ne $ps) {
        throw 'A startup shortcut with this name points somewhere else. Inspect it before changing it.'
    }
}
if ($Disable) {
    if ((Test-Path -LiteralPath $link) -and $PSCmdlet.ShouldProcess($link,'Remove Furina Progress startup shortcut')) {
        Remove-Item -LiteralPath $link
    }
    return
}
if (-not (Test-Path -LiteralPath $launcher -PathType Leaf)) { throw 'Background launcher missing' }
if (-not (Test-Path -LiteralPath $ps -PathType Leaf)) { throw 'System PowerShell missing' }
if ($PSCmdlet.ShouldProcess($link,'Enable Furina Progress at Windows login')) {
    $s = $w.CreateShortcut($link)
    $s.TargetPath = $ps
    $s.Arguments = $argsValue
    $s.WorkingDirectory = $PSScriptRoot
    $s.WindowStyle = 7
    $s.Description = 'Start Furina Progress local dashboard without opening a browser'
    $s.Save()
    Write-Output 'Startup enabled. Run Start-Furina-Background.ps1 to start now.'
}
