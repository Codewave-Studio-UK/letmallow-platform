import test from 'node:test';
import assert from 'node:assert/strict';
import {shell,landing,searchForm} from '../public/market/shell.mjs';
import {advertEditor,previewAdvert,chooseAdvert} from '../public/market/advert-editor.mjs';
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
test('both previews ask for fictional details and offer local submission without authentication',()=>{
  for (const mode of ['offer', 'wanted']) {
    const preview=advertEditor(mode, {...sample,kind:mode==='wanted'?'wanted':'room'}, 2);
    assert.match(preview,/Submit for demo review/);
    assert.match(preview,/required type="checkbox" name="fictional"/);
    assert.doesNotMatch(preview,/openrent|Sign in|name="authority"|data-resume/);
    assert.doesNotMatch(advertEditor(mode, sample, 1),/name="proof"/);
  }
});
test('the demo shell identifies examples, provides a reset and has no account or payment hand-off',()=>{
  const html = shell()+chooseAdvert();
  assert.match(html,/Fictional homes and profiles/);
  assert.match(html,/Photos are examples/);
  assert.match(html,/data-reset-demo/);
  assert.doesNotMatch(html,/sign[ -]?in|data-nav="plans"|checkout|mailto:|tally\.so/i);
});
