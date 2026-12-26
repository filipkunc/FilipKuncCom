@echo off
setlocal
set "share=%~dp0"
set "suffix="
if "%~1"=="2026" set "suffix=-2026"
set "root=%LOCALAPPDATA%\oxc-build"
if not exist "%root%" mkdir "%root%"
cd /d "%root%" || exit /b 1
call :build > "%share%build%suffix%.log" 2>&1
exit /b %errorlevel%

:build
echo %date% %time% Starting Windows setup
set "PATH=%root%\node-v26.8.2-win-x64;%USERPROFILE%\.cargo\bin;%PATH%"
if defined suffix goto ready
if exist tools-ready goto ready
tar -xf "%share%tools.tar" || exit /b 1
tar -xf node.zip || exit /b 1
if exist "%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat" goto rust
powershell -NoProfile -Command "$s=Get-AuthenticodeSignature .\vs_buildtools.exe; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') {throw 'Bad Microsoft signature'}" || exit /b 1
echo %time% Installing MSVC and SDK
start /wait "" vs_buildtools.exe --quiet --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --add Microsoft.VisualStudio.Component.VC.Tools.x86.x64 --add Microsoft.VisualStudio.Component.Windows11SDK.26100
echo %time% Build Tools exit %errorlevel%
if not "%errorlevel%"=="0" if not "%errorlevel%"=="3010" exit /b 1
:rust
rustup-init.exe -y --profile minimal --default-toolchain 1.97.1 || exit /b 1
echo installed>tools-ready
:ready
rem Both installations can coexist. Explicitly select headers, libraries and linker.
set "vs=%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools"
if defined suffix set "vs=C:\BuildTools18"
call "%vs%\VC\Auxiliary\Build\vcvars64.bat" 10.0.26100.0 || exit /b 1
set "CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER=%VCToolsInstallDir%bin\Hostx64\x64\link.exe"
if not exist "%CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER%" exit /b 1
echo %CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER%
echo SDK %WindowsSDKVersion%
tar -xf "%share%source.tar" || exit /b 1
call npm.cmd ci --no-fund --no-audit || exit /b 1
cargo fetch --locked || exit /b 1
rustc -V
node -v
call npm.cmd -v
echo MSVC %VCToolsVersion%
echo %time% Ready to compile
node compare.cjs || exit /b 1
copy /y build-win32.json "%share%build-win32%suffix%.json"
echo %time% Done
