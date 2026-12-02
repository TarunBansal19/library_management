import { randomUUID, randomBytes, createHash } from 'node:crypto';
const uid = randomUUID;
const digest = token => createHash('sha256').update(token).digest('hex');
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const genres = ['Fiction','Adventure','Mystery','Fantasy','Nonfiction'];
const conditions = ['Like new','Good','Well-loved'];
function field(data,key,max=180,required=true) {
  const value = data[key] ?? '';
  if(typeof value!=='string' || value.trim().length>max || (required&&!value.trim())) fail(400,'Please check the '+key+' field.');
  return value.trim();
}
function choice(value,options) { if(!options.includes(value)) fail(400,'Please select a valid option.'); return value; }
const json = (data, status=200, headers={}) => Response.json(data,{status,headers:{'Cache-Control':'no-store',...headers}});
const catalogSQL = `SELECT t.*, count(c.id)::int AS copies,
  count(c.id) FILTER(WHERE c.circulating AND NOT EXISTS(SELECT 1 FROM folio.loans l WHERE l.copy_id=c.id AND l.status IN ('requested','issued')))::int AS available
  FROM folio.titles t LEFT JOIN folio.copies c ON c.title_id=t.id GROUP BY t.id ORDER BY t.position,t.title`;
const loansSQL = `SELECT l.*, t.title, t.author, m.name AS reader FROM folio.loans l JOIN folio.copies c ON c.id=l.copy_id JOIN folio.titles t ON t.id=c.title_id JOIN folio.members m ON m.id=l.member_id`;
const donationsSQL = 'SELECT d.*, m.name AS reader FROM folio.donations d JOIN folio.members m ON m.id=d.member_id';
export function makeApi(db) {
  return async req => {
    try {
      const u=new URL(req.url), path=u.pathname.replace(/^\/api\//,''), post=req.method==='POST';
      if(!post && req.method!=='GET') fail(405,'Method unavailable.');
      if(post && req.headers.get('origin') && req.headers.get('origin')!==u.origin) fail(403,'Please use the library website.');
      let data={};
      if(post) {
        if(!req.headers.get('content-type')?.includes('application/json')) fail(415,'Use a JSON request.');
        try { data=await req.json(); } catch { fail(400,'Invalid request.'); }
        if(!data || typeof data!=='object' || Array.isArray(data)) fail(400,'Invalid request.');
      }
      if(!post && path==='catalog') return json(await db.query(catalogSQL));
      if(!post && path==='exchange') return json(await db.query(`SELECT o.*,m.name AS owner FROM folio.offers o JOIN folio.members m ON m.id=o.member_id WHERE o.status='open' ORDER BY o.created DESC`));
      const token=req.headers.get('cookie')?.match(/(?:^|;\s*)folio_session=([a-f0-9]{64})(?:;|$)/)?.[1];
      const [user]=token?await db.query('SELECT m.id,m.name,m.email,m.coordinator FROM folio.members m JOIN folio.sessions s ON s.member_id=m.id WHERE s.token=$1 AND s.expires>now()',[digest(token)]):[];
      const cookie='; Path=/; HttpOnly; SameSite=Lax'+(u.protocol==='https:' || process.env.FOLIO_SECURE_COOKIE==='1'?'; Secure':'');
      if(!post && path==='session') return json(user||null);
      if(post && ['register','login'].includes(path)) {
        const email=field(data,'email',254).toLowerCase(), password=data.password;
        if(!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||!password||password.length>128) fail(400,'Enter a valid email and password.');
        let member;
        if(path==='register') {
          const name=field(data,'name',70);
          if(password.length<8) fail(400,'Use at least eight characters for your password.');
          const hash=await Bun.password.hash(password,{algorithm:'argon2id'});
          [member]=await db.query('INSERT INTO folio.members(id,name,email,password_hash) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id,name,email,coordinator',[uid(),name,email,hash]);
          if(!member) fail(409,'This email already has a library card. Please sign in.');
        } else {
          [member]=await db.query('SELECT * FROM folio.members WHERE email=$1',[email]);
          if(!member || !await Bun.password.verify(password,member.password_hash)) fail(401,'The email or password is incorrect.');
          delete member.password_hash;
        }
        const secret=randomBytes(32).toString('hex');
        await db.query("INSERT INTO folio.sessions VALUES($1,$2,now()+interval '30 days')",[digest(secret),member.id]);
        return json(member,200,{'Set-Cookie':'folio_session='+secret+cookie+'; Max-Age=2592000'});
      }
      if(!user) fail(401,'Sign in with your library card to continue.');
      if(post && path==='logout') { await db.query('DELETE FROM folio.sessions WHERE token=$1',[digest(token)]); return json({},200,{'Set-Cookie':'folio_session='+cookie+'; Max-Age=0'}); }
      if(!post && path==='mine') {
        const [saved,loans,donations,offers,proposals]=await Promise.all([
          db.query('SELECT title_id FROM folio.saved WHERE member_id=$1',[user.id]),
          db.query(loansSQL+' WHERE l.member_id=$1 ORDER BY l.created DESC',[user.id]),
          db.query(donationsSQL+' WHERE d.member_id=$1 ORDER BY d.created DESC',[user.id]),
          db.query('SELECT * FROM folio.offers WHERE member_id=$1 ORDER BY created DESC',[user.id]),
          db.query('SELECT p.*,o.title,o.member_id AS owner_id,m.name AS reader FROM folio.proposals p JOIN folio.offers o ON p.offer_id=o.id JOIN folio.members m ON m.id=p.member_id WHERE p.member_id=$1 OR o.member_id=$1 ORDER BY p.created DESC',[user.id])
        ]);
        return json({saved:saved.map(x=>x.title_id),loans,donations,offers,proposals});
      }
      if(!post && path==='desk') {
        if(!user.coordinator) fail(403,'Coordinator access required.');
        return json({loans:await db.query(loansSQL+' ORDER BY l.created DESC'),donations:await db.query(donationsSQL+' ORDER BY d.created DESC')});
      }
      if(!post) fail(404,'Page unavailable.');
      await db.transaction(async q => {
        const id=field(data,'id',200,false);
        if(path==='save') {
          if(data.saved===true) await q('INSERT INTO folio.saved VALUES($1,$2) ON CONFLICT DO NOTHING',[user.id,id]);
          else await q('DELETE FROM folio.saved WHERE member_id=$1 AND title_id=$2',[user.id,id]);
        } else if(path==='borrow') {
          const [book]=await q('SELECT id FROM folio.titles WHERE id=$1 FOR UPDATE',[id]);
          if(!book) fail(404,'Book unavailable.');
          const existing=await q("SELECT 1 FROM folio.loans l JOIN folio.copies c ON l.copy_id=c.id WHERE l.member_id=$1 AND c.title_id=$2 AND l.status IN ('requested','issued')",[user.id,id]);
          if(existing.length) fail(409,'This title is already on your loans shelf.');
          const [copy]=await q("SELECT c.id FROM folio.copies c WHERE title_id=$1 AND circulating AND NOT EXISTS(SELECT 1 FROM folio.loans l WHERE l.copy_id=c.id AND l.status IN ('requested','issued')) ORDER BY c.id LIMIT 1 FOR UPDATE",[id]);
          if(!copy) fail(409,'All circulating copies are reserved or on loan.');
          await q("INSERT INTO folio.loans(id,copy_id,member_id,status) VALUES($1,$2,$3,'requested')",[uid(),copy.id,user.id]);
        } else if(path==='loan-action') {
          const [loan]=await q('SELECT * FROM folio.loans WHERE id=$1 FOR UPDATE',[id]);
          if(!loan) fail(404,'Loan unavailable.');
          const action=choice(data.action,['issued','returned','cancelled','declined']);
          if(action==='cancelled'?loan.member_id!==user.id:!user.coordinator) fail(403,'Permission required.');
          if(loan.status!==(action==='returned'?'issued':'requested')) fail(409,'This loan has already changed.');
          if(action==='issued') await q("UPDATE folio.loans SET status='issued',issued=now(),due=now()+interval '14 days' WHERE id=$1",[id]);
          else if(action==='returned') await q("UPDATE folio.loans SET status='returned',returned=now() WHERE id=$1",[id]);
          else await q('UPDATE folio.loans SET status=$2 WHERE id=$1',[id,action]);
        } else if(path==='donate') {
          await q('INSERT INTO folio.donations(id,member_id,title,author,genre,condition,note) VALUES($1,$2,$3,$4,$5,$6,$7)',[uid(),user.id,field(data,'title'),field(data,'author'),choice(data.genre,genres),choice(data.condition,conditions),field(data,'note',600,false)]);
        } else if(path==='donation-action') {
          if(!user.coordinator) fail(403,'Coordinator access required.');
          const action=choice(data.action,['accepted','declined']);
          const [d]=await q("UPDATE folio.donations SET status=$2 WHERE id=$1 AND status='pending' RETURNING *",[id,action]);
          if(!d) fail(409,'This donation has already changed.');
          if(action==='accepted') {
            await q('LOCK TABLE folio.titles IN SHARE ROW EXCLUSIVE MODE');
            let [title]=await q('SELECT id FROM folio.titles WHERE lower(title)=lower($1) AND lower(author)=lower($2) LIMIT 1',[d.title,d.author]);
            if(!title) [title]=await q('INSERT INTO folio.titles(id,title,author,genre,description) VALUES($1,$2,$3,$4,$5) RETURNING id',[uid(),d.title,d.author,d.genre,'A member-contributed copy in the community collection.']);
            await q('INSERT INTO folio.copies(id,title_id) VALUES($1,$2)',[uid(),title.id]);
          }
        } else if(path==='offer') {
          await q('INSERT INTO folio.offers(id,member_id,title,author,wanted,condition) VALUES($1,$2,$3,$4,$5,$6)',[uid(),user.id,field(data,'title'),field(data,'author'),field(data,'wanted'),choice(data.condition,conditions)]);
        } else if(path==='propose') {
          const [o]=await q("SELECT * FROM folio.offers WHERE id=$1 AND status='open' FOR UPDATE",[id]);
          if(!o || o.member_id===user.id) fail(409,'This offer cannot receive your request.');
          await q('INSERT INTO folio.proposals(id,offer_id,member_id,book) VALUES($1,$2,$3,$4)',[uid(),id,user.id,field(data,'book')]);
        } else if(path==='offer-cancel') {
          const [o]=await q("UPDATE folio.offers SET status='cancelled' WHERE id=$1 AND member_id=$2 AND status='open' RETURNING id",[id,user.id]);
          if(!o) fail(409,'Only your open offers can be withdrawn.');
          await q("UPDATE folio.proposals SET status='cancelled' WHERE offer_id=$1 AND status='requested'",[id]);
        } else if(path==='proposal-action') {
          const action=choice(data.action,['accepted','declined','completed','cancelled']);
          const [o]=await q('SELECT o.* FROM folio.offers o JOIN folio.proposals p ON p.offer_id=o.id WHERE p.id=$1 FOR UPDATE OF o',[id]);
          const [p]=await q('SELECT * FROM folio.proposals WHERE id=$1 FOR UPDATE',[id]);
          if(!p) fail(404,'Request unavailable.');
          if(user.id!==o.member_id && !(user.id===p.member_id && action==='cancelled')) fail(403,'Only the participating member can do this.');
          const isPending=p.status==='accepted' && o.status==='pending';
          const isOpen=p.status==='requested' && o.status==='open';
          if(!(action==='completed'?isPending:action==='cancelled'?(isOpen||isPending):isOpen)) fail(409,'This exchange has already changed.');
          await q('UPDATE folio.proposals SET status=$2 WHERE id=$1',[id,action]);
          if(action==='accepted') {
            await q("UPDATE folio.offers SET status='pending' WHERE id=$1",[o.id]);
            await q("UPDATE folio.proposals SET status='declined' WHERE offer_id=$1 AND id<>$2 AND status='requested'",[o.id,id]);
          } else if(isPending) await q('UPDATE folio.offers SET status=$2 WHERE id=$1',[o.id,action==='completed'?'completed':'open']);
        } else fail(404,'Action unavailable.');
      });
      return json({ok:true});
    } catch(err) {
      if(err.status) return json({error:err.message},err.status);
      if(err.code==='23505') return json({error:'An active request already exists.'},409);
      if(err.code==='23503') return json({error:'The selected record is unavailable.'},404);
      console.error('Library request failed', err.code||err.name);
      const message = req.method === 'GET'
        ? 'The library could not retrieve these records. Please try again.'
        : 'The library could not save this change. Please try again.';
      return json({error:message},500);
    }
  };
}
