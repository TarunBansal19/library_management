import { resolve, extname } from 'node:path';
import { connect } from './db.js';
import { makeApi } from './api.js';
const db=await connect();
const api=makeApi(db);
const root=resolve('dist');
const server=Bun.serve({
  hostname:process.env.HOST || '127.0.0.1', port:Number(process.env.PORT || 3000), maxRequestBodySize:16384,
  async fetch(req) {
    const path=new URL(req.url).pathname;
    if(path.startsWith('/api/')) return api(req);
    if(!['GET','HEAD'].includes(req.method)) return new Response(null,{status:405});
    let filePath;
    try {filePath=resolve(root,'.'+decodeURIComponent(path));} catch {return new Response(null,{status:400});}
    if(filePath!==root && !filePath.startsWith(root+'/')) return new Response(null,{status:404});
    const file=Bun.file(extname(filePath)?filePath:root+'/index.html');
    if(!await file.exists()) return new Response('File unavailable',{status:404});
    return new Response(req.method==='HEAD'?null:file,{headers:{'Content-Type':file.type,'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin','Cache-Control':'no-cache'}});
  }
});
console.log('Folio is ready at '+server.url+' ('+(process.env.DATABASE_URL?'Neon / Prisma':'local PostgreSQL')+')');
