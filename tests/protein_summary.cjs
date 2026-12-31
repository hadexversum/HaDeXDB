const assert = require('node:assert/strict');
const data = {proteins:require('../data/proteins.json'),projects:require('../data/projects.json')};
global.window = {};
global.Option = class {};
global.document = {};
global.location = {search:''};
require('../assets/proteins.js');
const elements = {};
const byId = id => elements[id] ??= {value:'',add(){},addEventListener(_,handler){this.change=handler;}};
let rows;
const view = window.proteinViews({data,byId,number:String,esc:String,link:(_,v)=>v,
  page:(name,params)=>name+'?'+new URLSearchParams(params),
  val:id=>byId(id).value, options:(id,_,label,pid)=>{byId(id).value=pid||'';},
  projectContext(){},updateUrl(){},fill:(_,records)=>{rows=records;}});
view.pages.sequences({columns:()=>({visible(){}})});
assert.equal(rows.length,Object.keys(data.proteins).length);
const assigned = new Map();
for (const row of rows) {
  const r=data.proteins[row.id];
  const source=r.blast_source ? data.proteins[r.blast_source] : r;
  if (r.blast_source) {
    assert.equal(source.source,'deposited');
    assert.equal(source.pride_id,r.pride_id);
    assert.equal(row.method,'Via deposited sequence');
    assert.equal(r.blast.length,0);
    assert.equal(row.agreement,null);
    assert.equal(row.confidence,source.confidence);
  }
  const hits=source.blast.filter(h=>h.agreement===Math.max(...source.blast.map(b=>b.agreement)));
  const ids=h=>[...new Set(h.map(b=>b.protein_id))];
  const eligible=ids(hits).length===1 ? ids(hits) : ids(hits.filter(h=>h.organism_match));
  assert.equal(row.accession,eligible.length===1 ? eligible[0] : null);
  if (!row.accession) {
    if (!r.blast_source) assert.equal(row.method,r.blast.length ? 'Ambiguous' : 'No BLAST hit');
    assert.equal(row.evidence,'');
    assert.equal(row.confidence,source.blast.length ? 'Ambiguous' : 'Unidentified');
    continue;
  }
  const h=hits.find(h=>h.protein_id===row.accession);
  assert.equal(row.organism,h.organism);
  assert.equal(row.confidence, ['BLAST only','Partial match (text)','Partial match (organism)','Full match'][2*Number(h.organism_match)+Number(h.text_match)]);
  assert.equal(row.evidence,h.text_match?'Yes':'No');
  if (!assigned.has(row.accession)) assigned.set(row.accession,[]);
  assigned.get(row.accession).push(row);
}
const allRows = rows;
for (const level of new Set(allRows.map(r=>r.confidence))) {
  byId('protein-confidence').value=level;
  byId('protein-confidence').change();
  assert.deepEqual(rows,allRows.filter(r=>r.confidence===level));
}
byId('reset-filters').onclick();
assert.equal(rows.length,allRows.length);
byId('protein-project').value='PXD019884';
byId('protein-project').change();
assert.equal(rows.filter(r=>r.accession==='P54635').length,8);
assert.equal(rows.length,8);
view.pages.proteins({});
const proteins=rows;
assert.equal(proteins.length,assigned.size);
for (const p of proteins) {
  const group=assigned.get(p.protein_id);
  assert.equal(p.projects,new Set(group.map(r=>r.pride_id)).size);
  assert.equal(p.sequences,group.length);
  assert.ok(group.every(r=>r.organism===p.organism));
  location.search='?accession='+p.protein_id;
  view.pages.associated({});
  assert.deepEqual(rows.map(r=>r.id),group.map(r=>r.id));
  assert.ok(rows.every(r=>r.open==='sequence?id='+r.id));
}
console.log('Verified assignments, UniProt organisms and sequence links for '+proteins.length+' proteins.');

location.search='?project=PXD019884&source=reconstructed';
view.pages.sequences({columns:()=>({visible(){}})});
assert.equal(byId('protein-source').value,'Reconstructed');
for (const [pid,p] of Object.entries(data.projects)) {
  byId('protein-project').value=pid;
  byId('protein-project').change();
  assert.equal(rows.length,p.reconstructed_count,pid);
  assert.ok(rows.every(r=>r.pride_id===pid && r.source==='Reconstructed'));
}
location.search='?project=PXD019884&confidence=full';
view.pages.proteins({search(){}});
assert.equal(byId('accession-confidence').value,'full');
for (const [pid,p] of Object.entries(data.projects)) {
  byId('accession-project').value=pid;
  byId('accession-project').onchange();
  const expected=new Set(allRows.filter(r=>r.pride_id===pid && r.confidence==='Full match').map(r=>r.accession));
  assert.equal(rows.length,p.full_match_protein_count,pid);
  assert.deepEqual(new Set(rows.map(r=>r.protein_id)),expected,pid);
}
byId('reset-filters').onclick();
assert.equal(byId('accession-confidence').value,'');
console.log('Verified both registry counts against filtered rows for every project.');

const names=new Set();
for (const row of allRows) {
  const name=row.id.replace(/_(deposited|reconstructed)$/, '');
  assert.match(name,new RegExp('^'+row.pride_id+'_r[0-9]{2,}$'));
  assert.ok(!names.has(name));
  names.add(name);
  for (const kind of ['sequences','associated']) {
    for (const type of ['display','filter','export']) {
      assert.equal(view.cell(kind,'id',row.id,type,row),name);
    }
  }
}
console.log('Verified '+names.size+' unique project-qualified sequence names.');

// Exercise the summary and disclosure for assigned, tied and unidentified records.
const detailView = window.proteinViews({data,byId,number:String,esc:String,link:(_,v)=>v,
  page:String,badge:String,fileLink:()=>'',fill(){}});
byId('candidate-evidence').querySelector=()=>({});
const heading={firstChild:{}};
byId('amino-acid-sequence').querySelector=()=>heading;
byId('blast-table').querySelectorAll=()=>[];
for (const [id,r] of Object.entries(data.proteins)) {
  location.search='?id='+id;
  detailView.pages.blast({on(){}});
  const summary=byId('protein-head').innerHTML;
  const lines=Array.from(byId('sequence-view').innerHTML.matchAll(/<code>(.*?)<\/code>/g),m=>m[1]).join('');
  assert.equal(lines.match(/<span>/g).length,r.sequence.length);
  assert.equal(lines.replace(/<[^>]+>| /g,''),r.sequence);
  assert.equal(byId('toc-peptide-coverage').hidden,r.source!=='reconstructed');
  assert.equal(byId('peptide-coverage').hidden,r.source!=='reconstructed');
  assert.equal(byId('toc-hamuro').hidden,r.source!=='reconstructed');
  assert.equal(byId('toc-blast-results').hidden,!r.blast.length);
  assert.equal(byId('toc-amino-acid-sequence').textContent,heading.firstChild.textContent);
  assert.equal(heading.firstChild.textContent.toLowerCase(),r.source+' sequence');
  assert.equal(summary.match(/<dt>/g).length,7);
  assert.equal(summary.match(/data-tippy-content=/g).length,r.accession ? (r.blast_source ? 3 : 4) : 2);
  assert.equal(byId('sequence-view').innerHTML.match(/<dt>/g).length,4);
  assert.ok(!/Single accession|Taxonomy tie-break|undefined|NaN/.test(summary));
  if (id==='PXD047538_r02_reconstructed') {
    assert.match(summary,/306 of 306 known residues/);
    assert.match(summary,/329 positions/);
    assert.match(summary,/P20042/);
  }
  if (!r.blast.length) continue;
  const evidence=byId('candidate-evidence').innerHTML;
  assert.match(evidence,/<details><summary>/);
  assert.ok(!evidence.includes('Putative identification'));
  const hit=r.blast.find(h=>h.protein_id===r.accession)||r.blast[0];
  if (hit.text_match) assert.ok(evidence.includes('<mark>'),id);
}
console.log('Verified sequence summaries and collapsed evidence.');
