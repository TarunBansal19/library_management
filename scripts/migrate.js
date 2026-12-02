import { libraryUrl } from '../server/db.js';
if(!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL in .env first.');
const out=await Bun.spawn(['bun','node_modules/prisma/build/index.js','migrate','deploy'],{env:{...process.env,DATABASE_URL:libraryUrl(process.env.DATABASE_URL)},stdout:'pipe',stderr:'pipe'});
const [stdout,stderr,code]=await Promise.all([new Response(out.stdout).text(),new Response(out.stderr).text(),out.exited]);
if(code) {
  const errorCode=(stdout+stderr).match(/\bP\d{4}\b/);
  console.error('Library migration failed'+(errorCode?' ('+errorCode[0]+')':'')+'. Check database access and migration permissions.');
} else console.log('Library migrations are up to date.');
process.exit(code);
