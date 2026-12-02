import {beforeAll,afterAll,test,expect} from 'bun:test';
import {connect} from './db.js';
import {makeApi} from './api.js';
let db,api,staff,reader,other;
async function call(path,body,cookie){
  const response=await api(new Request('http://localhost/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',cookie:cookie||''},body:body?JSON.stringify(body):undefined}));
  return {status:response.status,data:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
beforeAll(async()=>{
  db=await connect({url:'',directory:'memory://'});api=makeApi(db);
  for(const name of ['staff','reader','other']){
    const r=await call('register',{name,email:name+'@test.invalid',password:'sample-password'});expect(r.status).toBe(200);
    if(name==='staff')staff=r.cookie;else if(name==='reader')reader=r.cookie;else other=r.cookie;
  }
  await db.query("UPDATE folio.members SET coordinator=true WHERE name='staff'");
},30000);
afterAll(async()=>await db?.close());
test('member sign-in, access control and saved shelf',async()=>{
  expect((await call('mine')).status).toBe(401);
  expect((await call('desk',null,reader)).status).toBe(403);
  expect((await call('login',{email:'reader@test.invalid',password:'wrong'})).status).toBe(401);
  expect((await call('login',{email:'reader@test.invalid',password:'sample-password'})).status).toBe(200);
  expect((await call('save',{id:'the-great-gatsby',saved:true},reader)).status).toBe(200);
  expect((await call('mine',null,reader)).data.saved).toContain('the-great-gatsby');
});
test('review a donated copy, prevent double reservations, issue and return',async()=>{
  const book={title:'Test donated copy',author:'Test Author',genre:'Fiction',condition:'Good',note:''};
  for(const action of ['declined','accepted']){
    expect((await call('donate',book,reader)).status).toBe(200);
    const id=(await call('desk',null,staff)).data.donations.find(d=>d.status==='pending').id;
    expect((await call('donation-action',{id,action},staff)).status).toBe(200);
    expect((await call('donation-action',{id,action},staff)).status).toBe(409);
  }
  const title=(await call('catalog')).data.find(b=>b.title===book.title);
  expect(title.copies).toBe(1);
  const contenders=await Promise.all([reader,other].map(c=>call('borrow',{id:title.id},c)));
  expect(contenders.map(r=>r.status).sort()).toEqual([200,409]);
  const id=(await call('desk',null,staff)).data.loans[0].id;
  expect((await call('loan-action',{id,action:'issued'},staff)).status).toBe(200);
  expect((await call('desk',null,staff)).data.loans[0].due).toBeTruthy();
  expect((await call('loan-action',{id,action:'returned'},staff)).status).toBe(200);
  expect((await call('catalog')).data.find(b=>b.id===title.id).available).toBe(1);
});
test('swap approval, cancellation, reopening and confirmed handover',async()=>{
  await call('offer',{title:'Dune',author:'Frank Herbert',wanted:'A mystery',condition:'Good'},reader);
  const id=(await call('exchange')).data[0].id;
  for(const end of ['cancelled','completed']){
    expect((await call('propose',{id,book:'A mystery'},other)).status).toBe(200);
    const p=(await call('mine',null,reader)).data.proposals.find(r=>r.status==='requested');
    expect((await call('proposal-action',{id:p.id,action:'accepted'},other)).status).toBe(403);
    expect((await call('proposal-action',{id:p.id,action:'accepted'},reader)).status).toBe(200);
    expect((await call('exchange')).data.length).toBe(0);
    expect((await call('proposal-action',{id:p.id,action:end},reader)).status).toBe(200);
    expect((await call('exchange')).data.length).toBe(end==='cancelled'?1:0);
  }
});
