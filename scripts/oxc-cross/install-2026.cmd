@echo off
setlocal
set "share=%~dp0"
cd /d "%LOCALAPPDATA%\oxc-build" || exit /b 1
call :install > "%share%install-2026.log" 2>&1
exit /b %errorlevel%

:install
copy /y "%share%vs18.exe" vs_buildtools_18.exe || exit /b 1
powershell -NoProfile -Command "$s=Get-AuthenticodeSignature .\vs_buildtools_18.exe; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') {throw 'Bad Microsoft signature'}" || exit /b 1
echo %time% Installing MSVC and SDK
start /wait "" vs_buildtools_18.exe --quiet --wait --norestart --installPath C:\BuildTools18 --add Microsoft.VisualStudio.Workload.VCTools --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.26100
echo %time% Build Tools exit %errorlevel%
dir /b C:\BuildTools18\VC\Tools\MSVC
