@echo off
setlocal
set "share=%~dp0"
set "work=%LOCALAPPDATA%\oxc-%RANDOM%-%RANDOM%"
mkdir "%work%" || exit /b 1
cd /d "%work%" || exit /b 1
call :run > guest.log 2>&1
set "status=%errorlevel%"
type guest.log
copy /y guest.log "%share%guest.log"
if "%status%"=="0" copy /y win32.json "%share%win32.json"
if exist "%share%build-here.cmd" if not exist "%share%build.log" call "%share%build-here.cmd"
exit /b %status%

:run
echo Testing the Linux build on Windows
copy "%share%node.exe" . >nul || exit /b 1
copy "%share%demo.tar" . >nul || exit /b 1
tar -xf demo.tar || exit /b 1
node.exe run.cjs test || exit /b 1
node.exe run.cjs bench >win32.json || exit /b 1
echo Benchmark complete
