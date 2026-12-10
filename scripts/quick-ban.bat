@echo off
cd /d e:\codefiles\va2
for /f "usebackq tokens=1* delims==" %%a in (".env.local") do (
  if "%%a"=="DATABASE_URL" set DATABASE_URL=%%b
)
npx tsx scripts/ban-users.mjs %*
pause
