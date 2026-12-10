@echo off
cd /d e:\codefiles\va2
for /f "usebackq tokens=1* delims==" %%a in (".env.local") do (
  if "%%a"=="DATABASE_URL" set DATABASE_URL=%%b
)
npx tsx -e "import('./src/db/index.ts').then(m => { const db = m.getDb(); const { sql } = require('drizzle-orm'); db.execute(sql\`UPDATE neon_auth.\\"user\\" SET banned = false\`).then(() => console.log('All users unbanned')); });"
pause
