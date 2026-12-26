@echo off
rem Leave the x64 developer environment active in the caller's command prompt.
set "vcvars=%ProgramFiles(x86)%\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat"
if not exist "%vcvars%" (
    call "%~dp0install-msvc.cmd" || exit /b 1
)
call "%vcvars%" 10.0.26100.0
