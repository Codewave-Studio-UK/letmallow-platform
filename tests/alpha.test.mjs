import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handle} from '../market/api.mjs';
import {proposal,defaults} from '../public/market/agent/interpret.mjs';
function interpret(text) {
  const {area,kind,max}=proposal(text).filters??defaults(false);
  return {area,kind,max};
}
import {findPlace,match,places} from '../public/market/domain.mjs';
import {limits} from '../market/plans.mjs';
import {neonStore} from '../market/store.mjs';
import {ready} from '../market/stripe.mjs';
const origin='https://letmallow.test',now=1800000000,day=86400;
const fixture={kind:'room',nation:'Wales',area:'Caerdydd',title:'Garden room in Cardiff',rent:750,bills:'Included',body:'A furnished double room with a garden and shared kitchen.',authority:true};
const admin={id:'staff',email:'studio@example.test'},owner={id:'lister',email:'one@example.test'},renter={id:'renter',email:'two@example.test'};
function world(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec('PRAGMA foreign_keys = ON');for(const name of readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8'));
 const d={rows:async(q,p=[])=>sqlite.prepare(q).all(...p),run:async(q,p=[])=>Number(sqlite.prepare(q).run(...p).changes),batch:async items=>{sqlite.exec('BEGIN');try{for(const[q,p]of items)sqlite.prepare(q).run(...p);sqlite.exec('COMMIT');}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
 const call=async(op,user=null,data=null,extra={})=>{const req=new Request(origin+'/api/'+op,{method:data?'POST':'GET',headers:data?{origin,'content-type':'application/json',...(extra.headers||{})}:{},body:data?JSON.stringify(data):undefined});
 const res=await handle(req,{db:d,user,env:{REVIEWER_EMAIL:admin.email},now,...extra});return [res.status,await res.json()];};
 const posted=async()=>{const [,p]=await call('submit',owner,fixture);return p.id;};
 const active=async()=>{const id=await posted();await call('moderate',admin,{id,decision:'approve',checked:true});return id;};
 return {d,call,posted,active};
}
test('anonymous browsing discloses only approved unexpired adverts',async()=>{const x=world(),id=await x.posted();assert.deepEqual((await x.call('homes'))[1].ads,[]);await x.call('moderate',admin,{id,decision:'approve',checked:true});const a=(await x.call('homes'))[1].ads[0];assert.equal(a.id,id);assert(!('owner'in a));assert(!('proof'in a));assert.equal((await x.call('homes',null,null,{now:now+30*day}))[1].ads.length,0);});
test('one offer and one wanted advert; boundary expiry and retries',async()=>{const x=world();assert.equal((await x.call('submit',owner,fixture))[0],201);assert.equal((await x.call('submit',owner,{...fixture,kind:'house'}))[0],409);assert.equal((await x.call('submit',owner,{...fixture,kind:'wanted'}))[0],201);assert.equal((await x.call('submit',owner,fixture,{now:now+30*day}))[0],201);});
test('authorisation, origin, location, contact and consent validation',async()=>{const x=world();assert.equal((await x.call('submit',null,fixture))[0],401);assert.equal((await x.call('submit',owner,fixture,{headers:{origin:'https://evil.test'}}))[0],403);for(const change of [{nation:'Scotland'},{rent:-5},{authority:false},{proof:'https://openrent.co.uk.bad.example/ad'},{body:'Contact me at personal@example.com for exact details.'}])assert.equal((await x.call('submit',owner,{...fixture,...change}))[0],400);const id=await x.posted();assert.equal((await x.call('moderate',renter,{id,decision:'approve',checked:true}))[0],403);assert.equal((await x.call('withdraw',renter,{id}))[0],404);});
test('free enquiries, real inbox, reply, tenant isolation and cascade removal',async()=>{const x=world(),id=await x.active(),m={id,question:'Is this still available?'};assert.equal((await x.call('enquire',owner,m))[0],409);assert.equal((await x.call('enquire',renter,m))[0],201);assert.equal((await x.call('enquire',renter,m))[0],409);const msg=(await x.call('account',owner))[1].inbox[0];assert.equal(msg.question,m.question);assert.equal((await x.call('account',renter))[1].inbox.length,0);const answer={id:msg.id,answer:'Yes, still available.',shareContact:true};assert.equal((await x.call('answer',renter,answer))[0],404);assert.equal((await x.call('answer',owner,answer))[0],200);assert.equal((await x.call('account',renter))[1].sent[0].answer,answer.answer);assert.equal((await x.call('account',renter))[1].sent[0].contact,owner.email);assert.equal((await x.call('account',admin))[1].sent.length,0);assert.equal((await x.call('answer',owner,{...answer,shareContact:false}))[0],200);assert.equal((await x.call('account',renter))[1].sent[0].contact,'');await x.call('erase',owner,{confirm:true});assert.equal((await x.call('account',renter))[1].sent.length,0);});
test('inaccessible paid functions are closed to live credentials',async()=>{const x=world();assert.equal(ready({STRIPE_TEST_SECRET_KEY:'sk_live_example',STRIPE_TEST_WEBHOOK_SECRET:'whsec_test'}),false);assert.equal((await x.call('checkout',renter,{product:'renter',requestId:crypto.randomUUID()}))[0],503);});
test('signed test checkout reconciles a fixed amount and webhook replay once',async()=>{const x=world(),id=crypto.randomUUID();const env={STRIPE_TEST_SECRET_KEY:'sk_test_example',STRIPE_TEST_WEBHOOK_SECRET:'whsec_example'};const send=async(url,init)=>{assert.equal(init.body.get('line_items[0][price_data][unit_amount]'),'600');return Response.json({livemode:false,url:'https://checkout.stripe.com/test'});};assert.equal((await x.call('checkout',renter,{product:'renter',requestId:id},{env,send}))[0],200);
 const event={type:'checkout.session.completed',created:now,livemode:false,data:{object:{id:'cs_test_example',mode:'payment',livemode:false,payment_status:'paid',client_reference_id:id,metadata:{order:id,product:'renter'},amount_total:600,currency:'gbp'}}};
 const signer=async(event,time=now,wrong=false)=>{const raw=JSON.stringify(event),enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(env.STRIPE_TEST_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);const mac=Buffer.from(await crypto.subtle.sign('HMAC',key,enc.encode(time+'.'+raw))).toString('hex');const req=new Request(origin+'/api/stripe-webhook',{method:'POST',headers:{'stripe-signature':'t='+time+',v1='+(wrong?'0'.repeat(64):mac)},body:raw});return (await handle(req,{db:x.d,user:null,env,now})).status;};
 assert.equal(await signer(event,now,true),400);assert.equal(await signer(event,now-400),400);assert.equal(await signer({...event,livemode:true}),400);assert.equal(await signer(event),200);assert.equal(await signer(event),200);assert.equal((await x.call('account',renter))[1].passes.length,1);event.data.object.amount_total=1;assert.equal(await signer(event),400);});
test('smart search, Welsh place names, budgets, unknown terms and licence links',()=>{assert.deepEqual(interpret('A flat in Cardiff under £1,000'),{area:'Cardiff',kind:'flat',max:999});assert.equal(interpret('A room in London under £150 pw').max,649);assert.equal(interpret('studio in Swansea under £1.2k').area,'Swansea');assert.equal(findPlace('Ynys Môn').id,'anglesey');assert.equal(interpret('trees').kind,'any');assert(match(fixture,{area:'Cardiff',kind:'room',max:750}));assert(!match(fixture,{area:'Bristol',kind:'room',max:900}));assert.equal(places.length,6);assert.equal(limits('landlord',false).ads,1);assert(limits('renter',true).responses>limits('renter',false).responses);});
test('Neon adapter parameterises statements and keeps credentials server-side',async()=>{let captured;const db=neonStore('postgresql://demo:example@ep-test.eu-west-2.aws.neon.tech/demo',async(url,init)=>{captured=[url,JSON.parse(init.body)];return Response.json({rows:[{id:'ok'}],rowCount:1});});assert.deepEqual(await db.rows('SELECT id FROM ads WHERE id=?',['one']),[{id:'ok'}]);assert.equal(captured[0],'https://api.eu-west-2.aws.neon.tech/sql');assert.equal(captured[1].query,'SELECT id FROM ads WHERE id=$1');assert.throws(()=>neonStore('postgresql://u:p@invalid.example/test'));});

test('agent feed uses a stable 500-row boundary, even at a single timestamp',async()=>{
  const {d,call}=world();
  const sql="INSERT INTO ads (id,owner,category,kind,nation,area,title,rent,body,bills,proof,status,created,expires) VALUES (?,?,'offer','room','England','BS30','A room',900,'An ordinary synthetic room advert.','Included','','live',?,?)";
  const insert=i=>[sql,[String(i).padStart(4,'0'),'owner-'+i,now,now+500]];
  await d.batch(Array.from({length:500},(_,i)=>insert(501-i)));
  const [,first]=await call('homes');
  assert.equal(first.serverNow,now);
  assert.equal(first.ads.length,500);
  assert.equal(first.truncated,false);
  await d.batch([insert(1)]);
  const [,capped]=await call('homes');
  assert.equal(capped.truncated,true);
  assert.equal(capped.ads.length,500);
  assert.equal(capped.ads[0].id,'0001');
  assert.equal(capped.ads.at(-1).id,'0500');
  assert.ok(!JSON.stringify(capped).includes('owner-'));
});
test('reviewer-only queue, conflict, revocation and manual unpublish affect actual records',async()=>{
  const {call,posted}=world(),id=await posted();
  const approve={id,checked:true,decision:'approve'};
  for(const person of [null,owner,renter]){
    assert.equal((await call('queue',person))[0],person?403:401);
    assert.equal((await call('moderate',person,approve))[0],person?403:401);
  }
  assert.equal((await call('queue',admin))[1].ads[0].status,'pending');
  assert.equal((await call('moderate',admin,{...approve,checked:false}))[0],400);
  const outcomes=await Promise.all([call('moderate',admin,approve),call('moderate',admin,approve)]);
  assert.deepEqual(outcomes.map(x=>x[0]).sort(),[200,409]);
  const revoked={env:{}};
  assert.equal((await call('queue',admin,null,revoked))[0],403);
  assert.equal((await call('moderate',admin,{id,decision:'unpublish'},revoked))[0],403);
  assert.equal((await call('homes'))[1].ads[0].id,id);
  assert.equal((await call('moderate',admin,{id,decision:'unpublish'}))[0],200);
  assert.equal((await call('homes'))[1].ads.length,0);
  assert.equal((await call('enquire',renter,{id,question:'Is this still available?'}))[0],409);
});
test('a lost acknowledgement does not replay an accepted moderation write',async()=>{
  const {requestMarketplace}=await import('../market/client-api.mjs');
  const {call,posted}=world(),id=await posted();
  let count=0;
  const send=async(_,init)=>{
    count++;
    await call('moderate',admin,JSON.parse(init.body));
    throw new DOMException('lost acknowledgement','TimeoutError');
  };
  await assert.rejects(requestMarketplace('moderate',{id,checked:true,decision:'approve'},{send}),/may have been saved/);
  assert.equal(count,1);
  assert.equal((await call('queue',admin))[1].ads[0].status,'live');
});
