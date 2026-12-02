import { PrismaClient } from '@prisma/client';
import { PGlite } from '@electric-sql/pglite';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

export function libraryUrl(input) {
  const url = new URL(input);
  if (!url.searchParams.has('schema')) url.searchParams.set('schema', 'folio');
  return url.href;
}

export async function connect({ url = process.env.DATABASE_URL, directory = process.env.FOLIO_DATA_DIR || '.data' } = {}) {
  const catalog = JSON.parse(await readFile(new URL('./catalog.json', import.meta.url), 'utf8'));
  const titles = catalog.map(({copies,available,...book},position) => ({...book,position}));
  const copies = catalog.flatMap(book => Array.from({length:book.copies}, (_,i) => ({ id:book.id+'-'+(i+1),titleId:book.id,circulating:i<book.available })));
  if (url) {
    const client = new PrismaClient({datasourceUrl:libraryUrl(url)});
    await client.$transaction([client.title.createMany({data:titles,skipDuplicates:true}),client.copy.createMany({data:copies,skipDuplicates:true})]);
    // Qualify each relation explicitly because Neon may reuse a connection
    // whose session-level search path has been reset by the pooler.
    const schema = new URL(libraryUrl(url)).searchParams.get('schema');
    const namespace = '"' + schema.replaceAll('"', '""') + '".';
    const query = tx => async (statement, params = []) => {
      const sql = statement.replaceAll('folio.', () => namespace);
      try {
        if (/^\s*SELECT\b/i.test(sql) || /\bRETURNING\b/i.test(sql)) return await tx.$queryRawUnsafe(sql,...params);
        await tx.$executeRawUnsafe(sql,...params);
        return [];
      } catch (err) {
        if (err.code==='P2010' && err.meta?.code) throw Object.assign(new Error('Database query failed'),{code:err.meta.code});
        throw err;
      }
    };
    return {
      query: query(client),
      transaction: fn => client.$transaction(tx => fn(query(tx)), {
        maxWait: 15000,
        timeout: 30000
      }),
      close: () => client.$disconnect()
    };
  }
  if(directory!=='memory://') await mkdir(resolve(directory),{recursive:true});
  const client=new PGlite(directory==='memory://'?undefined:resolve(directory));
  const query=tx=>async (sql,params=[]) => (await tx.query(sql.replaceAll('folio.', 'public.'),params)).rows;
  const schema=await readFile(new URL('../prisma/migrations/20261202000000_library/migration.sql',import.meta.url),'utf8');
  await client.transaction(async tx=>{
    await tx.exec(schema);
    for(const b of titles) await tx.query('INSERT INTO titles(id,title,author,genre,description,year,cover,position) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING',[b.id,b.title,b.author,b.genre,b.description,b.year,b.cover,b.position]);
    for(const c of copies) await tx.query('INSERT INTO copies(id,title_id,circulating) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[c.id,c.titleId,c.circulating]);
  });
  return {query:query(client),transaction:fn=>client.transaction(tx=>fn(query(tx))),close:()=>client.close()};
}
