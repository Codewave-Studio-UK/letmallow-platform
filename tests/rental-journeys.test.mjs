import test from 'node:test';
import assert from 'node:assert/strict';
import {shell,landing,searchForm} from '../public/market/shell.mjs';
import {advertEditor,previewAdvert,rememberDraft,takeDraft} from '../public/market/advert-editor.mjs';
import {proposal,defaults} from '../public/market/agent/interpret.mjs';
function interpret(text) {
  const {area,kind,max}=proposal(text).filters??defaults(false);
  return {area,kind,max};
}
import {drafting,publicForm} from '../public/market/agent/tools.mjs';
import {match} from '../public/market/domain.mjs';

const sample={kind:'room',area:'Clifton, Bristol BS8',nation:'England',rent:850,bills:'Included',
 title:'Furnished room',body:'A room with a desk and a double bed.',proof:'https://www.openrent.co.uk/example'};

test('the two home pages have distinct price rules and destination links',()=>{
  const renter=landing(),owner=landing(true);
  assert.match(renter,/name="max"/);
  assert.doesNotMatch(renter,/name="min"/);
  assert.match(owner,/name="min"/);
  assert.match(owner,/name="kind" value="wanted"/);
  assert.match(owner,/data-place="bristol" data-wanted/);
  assert.match(owner,/Find tenants in Bristol/);
  assert.doesNotMatch(owner,/name="max"/);
  assert.match(shell(),/data-nav="landlords"/);
  assert.match(searchForm({inDialog:true,letting:true}),/name="min"/);
  assert.match(searchForm({id:'community-filters',inDialog:true}),/value="wanted"/);
});
test('renter maximum and landlord minimum include exact matches without leaking between types',()=>{
  const request={...sample,kind:'wanted'};
  const renter={kind:'any',area:'Bristol',max:850};
  const landlord={kind:'wanted',area:'BS8',min:850};
  assert.ok(match(sample,renter));
  assert.ok(!match(request,renter));
  assert.ok(!match(sample,landlord));
  assert.ok(match(request,landlord));
  assert.ok(!match({...request,rent:849},landlord));
  assert.ok(!match({...sample,rent:851},renter));
  assert.ok(!match(sample,{...renter,area:'Horfield, Bristol'}));
  assert.ok(!match({...sample,area:'BS30'},{...renter,area:'BS3'}));
});
test('search handles common plurals, bedroom counts, Welsh names and postcode districts',()=>{
  assert.deepEqual(interpret('Rooms near Swansea under £180 per week'),{kind:'room',area:'Swansea',max:779});
  assert.deepEqual(interpret('2 bedroom house near Caerdydd for £1.3k'),{kind:'house',area:'Cardiff',max:1300});
  assert.deepEqual(interpret('room in bs30 under £950'),{kind:'room',area:'BS30',max:949});
  assert.equal(interpret('A room in a shared house').kind,'room');
  assert.equal(interpret('One bedroom apartment in Bristol').kind,'flat');
  assert.equal(interpret('A sunny garden').area,'');
});
test('draft preview escapes supplied content and omits reviewer evidence',()=>{
  const html=previewAdvert({...sample,title:'<img src=demo>',body:'<b>hello</b>'});
  assert.doesNotMatch(html,/<img|<b>|openrent/);
  assert.match(html,/&lt;img/);
  assert.match(drafting(publicForm(sample),'offer').body,/£850 a month/);
  assert.match(drafting(publicForm({...sample,kind:'wanted'}),'wanted').body,/My budget is up to £850/);
});
test('a draft is previewable before sign-in but only a signed-in user sees submission and consent',()=>{
  const guest=advertEditor('offer',sample,2,{signedIn:false,signInUrl:'/signin'});
  assert.match(guest,/Sign in to continue/);
  assert.doesNotMatch(guest,/Submit for review|name="authority"/);
  const signed=advertEditor('offer',sample,2,{signedIn:true});
  assert.match(signed,/Submit for review/);
  assert.match(signed,/required type="checkbox" name="authority"/);
  assert.doesNotMatch(signed,/openrent/);
  assert.doesNotMatch(advertEditor('wanted',{},1,{}),/name="proof"/);
});
test('the sign-in handover is one-use, mode-specific and time-limited',t=>{
  const data=new Map();
  const before=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    setItem:(key,value)=>data.set(key,value), getItem:key=>data.get(key)??null,removeItem:key=>data.delete(key)
  }});
  t.after(()=>{if(before)Object.defineProperty(globalThis,'sessionStorage',before);else delete globalThis.sessionStorage;});
  assert.ok(rememberDraft('offer',sample));
  assert.equal(takeDraft('wanted'),undefined);
  assert.deepEqual(takeDraft('offer'),sample);
  assert.equal(takeDraft('offer'),undefined);
  rememberDraft('offer',sample);
  const later=Date.now()+31*60000;
  t.mock.method(Date,'now',()=>later);
  assert.equal(takeDraft('offer'),undefined);
});
