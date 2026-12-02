import {connect} from '../server/db.js';
const email=process.argv[2]?.trim().toLowerCase();
if(!email) throw new Error('Usage: bun run coordinator member@example.com');
const db=await connect();
try {
  const rows=await db.query('UPDATE folio.members SET coordinator=true WHERE email=$1 RETURNING id',[email]);
  if(!rows.length) throw new Error('Create a library card with this email first.');
  console.log('Coordinator access enabled.');
} finally {await db.close();}
