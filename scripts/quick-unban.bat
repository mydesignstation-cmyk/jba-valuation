@echo off
cd /d e:\codefiles\va2
set DATABASE_URL=postgresql://neondb_owner:npg_vwXj8iRJLd1n@ep-muddy-math-b3on57py-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?channel_binding=require&sslmode=require
npx tsx -e "import('./src/db/index.ts').then(m => { const db = m.getDb(); const { sql } = require('drizzle-orm'); db.execute(sql\`UPDATE neon_auth.\\"user\\" SET banned = false\`).then(() => console.log('All users unbanned')); });"
pause
