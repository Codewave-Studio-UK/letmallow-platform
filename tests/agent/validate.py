"""Check emitted examples as well as the supplied contract fixtures."""
import json
import pathlib
import subprocess
from jsonschema import Draft202012Validator

root = pathlib.Path(__file__).resolve().parent


def read(name):
    return json.loads((root / (name+'.json')).read_text())


for kind in ['plan','result']:
    schema = read(kind+'.schema')
    Draft202012Validator.check_schema(schema)
    validator = Draft202012Validator(schema)
    for example in read(kind+'s.valid'):
        validator.validate(example)
    for example in read(kind+'s.invalid'):
        assert not validator.is_valid(example)
    print(kind, 'positive and negative fixtures passed')

result = subprocess.check_output(['node', '--input-type=module', '-e', """
import {execute} from './public/market/agent/controller.mjs';
import {snapshot} from './public/market/snapshot.mjs';
import {cards} from './public/market/agent/cards.mjs';
import {readFileSync} from 'node:fs';
const plans=JSON.parse(readFileSync('tests/agent/plans.valid.json'));
const record={kind:'room',rent:870,bills:'Included',area:'BS30',nation:'England',expires:1e10,
  title:'A room',body:'A synthetic room advert for validation.',created:1};
const feed=snapshot({ads:['A','B'].map(id=>({...record,id})),serverNow:2,truncated:false});
for(const p of plans){
  const host={turn:p.turn,task:p.tool,surface:({review:'review',sources:'review',draft:'editor'})[p.tool]??'public',
    criteria:p.args,confirmed:true,feed,selected:p.args.ids,mode:'offer',form:record,row:record,authorised:true,now:Date.parse('2026-12-13')};
  for(const context of [host,{...host,feed:null,form:null,authorised:false,registry:[]},
    {...host,registry:cards.map(c=>c.areaCode?{...c,approved:true,value:1000}:c)}]){
    console.log(JSON.stringify(execute(p,context)));
  }
}
"""],cwd=root.parents[1])
for line in result.splitlines():
    validator.validate(json.loads(line))
print(len(result.splitlines()), 'generated responses passed Draft 2020-12 validation')
