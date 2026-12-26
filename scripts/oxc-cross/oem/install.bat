@echo off
for /L %%i in (1,1,120) do (
  if exist Z:\msvc.cmd goto compiler
  if exist Z:\guest.cmd goto tests
  if exist Z:\hello.cjs exit /b 0
  ping -n 6 127.0.0.1 >nul
)
exit /b 1

:compiler
call Z:\msvc.cmd > Z:\msvc.log 2>&1
exit /b %errorlevel%

:tests
call Z:\guest.cmd
