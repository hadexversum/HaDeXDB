const assert = require('node:assert/strict');
const data={proteins:require('../data/proteins.json'),peptides:require('../data/peptides.json')};
const boxes=['exact','contained','reconstructed','deposited'].map(value=>({value,checked:true}));
global.window={};
global.location={search:''};
require('../assets/proteins.js');
const elements={};
const byId=id=>elements[id]??={value:'',querySelectorAll:()=>boxes,focus(){}};
let rows;
const view=window.proteinViews({data,byId,number:String,esc:String,link:(_,v)=>v,
  page:(name,params)=>name+'.html?'+new URLSearchParams(params),updateUrl(){},fill:(_,records)=>{rows=records;}});
view.pages.peptides({});
const search=(q,types=boxes.map(b=>b.value))=>{
  byId('peptide-query').value=q;
  boxes.forEach(b=>b.checked=types.includes(b.value));
  byId('peptide-form').onsubmit({preventDefault(){}});
  return rows;
};
let total=0;
for(const [id,r] of Object.entries(data.proteins)){
  const group=data.peptides[id];
  assert.equal(!!group,r.source==='reconstructed');
  if(!group) continue;
  assert.equal(group.starts.length,group.sequences.length);
  assert.equal(group.lanes.length,group.sequences.length);
  assert.ok(group.starts.every((start,i)=>start>0 && start+group.sequences[i].length-1<=r.sequence.length));
  total+=group.starts.length;
}
const sample='PXD031169_r03_reconstructed';
const exact=search('vetispgdgrt fpk rgqtc',['exact']).find(row=>row.id===sample);
assert.equal(exact.position,'4-22');
assert.equal(exact.match,'Exact peptide');
const url=new URL(exact.open,'https://example.test');
assert.equal(data.peptides[sample].sequences[url.searchParams.get('peptide')],exact.peptide);
assert.equal(url.searchParams.get('start'),'4');
assert.equal(url.searchParams.get('end'),'22');
assert.equal(url.hash,'#amino-acid-sequence');
assert.ok(search('ISPGDG',['contained']).some(row=>row.id===sample && row.position==='7-12'));
assert.ok(search('VETISPGDGRTFPKRGQTC',['reconstructed']).some(row=>row.id===sample));
for (const q of ['','XXX','AXA','M*','R12']) assert.equal(search(q).length,0);
const synthetic='PXD000000_r01_deposited';
data.proteins[synthetic]={...data.proteins[sample],source:'deposited',sequence:'AAAAAXAAA'};
assert.deepEqual(search('AAA',['deposited']).filter(r=>r.id===synthetic).map(r=>r.start),[1,2,3,7]);
assert.equal(search('AAA',[]).length,0);
console.log('Verified '+total+' peptide rows, match types, overlapping positions and search links.');
