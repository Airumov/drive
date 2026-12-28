@echo off
cd /d "%~dp0"
setlocal
REM ============================================================
REM  Drive2 Mutuals - local static server (Windows)
REM  Serves THIS folder on http://localhost:8765/.
REM  Server: python or py if available, otherwise the built-in
REM  PowerShell HttpListener (no Python / Node.js required).
REM  Opens the default browser right after the server starts.
REM  Stop: press Ctrl+C.
REM ============================================================
title Drive2 Mutuals - local server

set PORT=8765
set URL=http://localhost:%PORT%/

REM ---- If the port is already busy, do not fight for it ----
netstat -ano 2>nul | findstr /C:":%PORT%" | findstr /C:"LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo Port %PORT% is already in use. Close that program or change PORT in this script.
    pause
    exit /b 1
)

REM ---- Attempt 1: python ----
python --version >nul 2>&1
if errorlevel 1 goto try_py
echo Trying: python -m http.server %PORT% ...
start /b "" "python" -m http.server %PORT% --bind 127.0.0.1
ping -n 3 127.0.0.1 >nul
netstat -ano 2>nul | findstr /C:":%PORT%" | findstr /C:"LISTENING" >nul 2>&1
if not errorlevel 1 goto serve_started

REM ---- Attempt 2: py ----
:try_py
py --version >nul 2>&1
if errorlevel 1 goto try_powershell
echo Trying: py -m http.server %PORT% ...
start /b "" "py" -m http.server %PORT% --bind 127.0.0.1
ping -n 3 127.0.0.1 >nul
netstat -ano 2>nul | findstr /C:":%PORT%" | findstr /C:"LISTENING" >nul 2>&1
if not errorlevel 1 goto serve_started

REM ---- Attempt 3: built-in PowerShell HttpListener (always works) ----
:try_powershell
echo No suitable Python found - starting built-in PowerShell server...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=%PORT%;try{$l=New-Object System.Net.HttpListener;$l.Prefixes.Add('http://localhost:'+($p)+'/');$l.Start()}catch{Write-Host ('Cannot start server on port '+($p)+': '+$_.Exception.Message);exit 1};Write-Host ('Server started at http://localhost:'+($p)+'/ (Press Ctrl+C to stop)');Start-Sleep -Seconds 1;Start-Process ('http://localhost:'+($p)+'/');while($l.IsListening){$c=$l.GetContext();$a=$c.Request.Url.AbsolutePath;if($a -eq '/'){$a='/index.html'};$f=Join-Path (Get-Location).Path ($a.TrimStart('/'));if(-not (Test-Path -LiteralPath $f)){$f=$f+'\index.html'};if(Test-Path -LiteralPath $f){$e=[System.IO.Path]::GetExtension($f).ToLower();$m=@{'.html'='text/html; charset=utf-8';'.htm'='text/html; charset=utf-8';'.js'='application/javascript; charset=utf-8';'.json'='application/json; charset=utf-8';'.svg'='image/svg+xml';'.png'='image/png';'.ico'='image/x-icon';'.webmanifest'='application/manifest+json';'.txt'='text/plain; charset=utf-8'}[$e];if(-not $m){$m='application/octet-stream'};$b=[System.IO.File]::ReadAllBytes($f);$c.Response.ContentType=$m;$c.Response.ContentLength64=$b.Length;$c.Response.OutputStream.Write($b,0,$b.Length);$c.Response.OutputStream.Close()}else{$c.Response.StatusCode=404;$t=[System.Text.Encoding]::UTF8.GetBytes('404 - not found');$c.Response.OutputStream.Write($t,0,$t.Length);$c.Response.OutputStream.Close()}}"
pause >nul
exit /b 0

:serve_started
echo Server started at %URL% (Press Ctrl+C to stop)
ping -n 2 127.0.0.1 >nul
start %URL%
pause >nul
exit /b 0
