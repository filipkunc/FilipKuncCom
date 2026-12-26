@echo off
for /L %%i in (1,1,120) do (
  if exist Z:\guest.cmd goto ready
  if exist Z:\hello.cjs exit /b 0
  ping -n 6 127.0.0.1 >nul
)
exit /b 1
:ready
call Z:\guest.cmd
