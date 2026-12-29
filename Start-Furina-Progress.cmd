@echo off
setlocal
set "FP_ROOT=%~dp0"
powershell.exe -NoProfile -WindowStyle Hidden -Command "try { $n=(Get-Command node.exe -ErrorAction SilentlyContinue).Source; if (-not $n) { $pkg=Get-AppxPackage -Name 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1; if ($pkg) { $n=Join-Path $pkg.InstallLocation 'dependencies\node\bin\node.exe' } }; if (-not $n -or -not (Test-Path -LiteralPath $n)) { throw 'Node.js not found' }; try { $h=Invoke-RestMethod -Uri 'http://127.0.0.1:47841/api/health' -TimeoutSec 1 } catch {}; if($h.app -ne 'furina-progress') { $a=[char]34+(Join-Path $env:FP_ROOT 'server.mjs')+[char]34; Start-Process -FilePath $n -ArgumentList $a -WindowStyle Hidden; Start-Sleep -Seconds 2 }; Start-Process 'http://127.0.0.1:47841/' } catch { Write-Host $_.Exception.Message; Read-Host 'Press Enter to close' }"
endlocal
