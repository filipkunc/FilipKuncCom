@echo off
setlocal
set "installer=%TEMP%\vs_buildtools.exe"
copy /y "%~dp0vs_buildtools.exe" "%installer%" || exit /b 1
powershell -NoProfile -Command "$s=Get-AuthenticodeSignature $env:installer; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') {throw 'Bad Microsoft signature'}" || exit /b 1
echo Installing Visual Studio 2022 Build Tools. This takes several minutes.
start /wait "" "%installer%" --quiet --wait --norestart ^
  --add Microsoft.VisualStudio.Workload.VCTools ^
  --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 ^
  --add Microsoft.VisualStudio.Component.Windows11SDK.26100
set "status=%errorlevel%"
echo Build Tools exit %status%
if "%status%"=="3010" echo Restart Windows before running msvc.cmd again.
exit /b %status%
