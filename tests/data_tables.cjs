const assert = require('node:assert/strict');
const root = process.argv.includes('--source') ? '../' : '../docs/';
const projects = require(root+'data/projects.json');
const nodes = {};
const node = id=>nodes[id]??={value:'',dataset:{},replaceChildren(){},querySelector(){return {};},querySelectorAll(){return [];}};
global.window={};
global.document={getElementById:id=>['project-overview','lab-directory','record-provenance','review-filter'].includes(id)?null:node(id),
  querySelectorAll:()=>[],addEventListener(){}};
global.location={href:'https://example.test/data-tables.html',search:''};
global.history={replaceState(){}};
global.fetch=async path=>({ok:true,json:()=>require(root+path)});
require(root+'assets/proteins.js');
require(root+'assets/app.js');
let rows;
const api={clear(){rows=[];},rows:{add(batch){rows=batch;}},draw(){},
  columns:()=>({visible(){}}),table:()=>({container:()=>node('table')})};
api.columns.adjust=()=>{};
async function test(){
  const {initTable,renderCell}=window.HDX;
  await initTable('data-tables',api,{});
  const all=rows;
  assert.equal(all.length,require(root+'data/manifest.json').counts.data_tables);
  for(const row of all){
    const link=renderCell('data-tables','name',row.name,'display',row);
    assert.ok(link.includes('https://ftp.pride.ebi.ac.uk/')&&link.includes('/'+row.pride_id+'/'+encodeURIComponent(row.name)),link);
  }
  for(const [pid,p] of Object.entries(projects)){
    const count=p.data_table_count;
    const link=renderCell('projects','data_table_count',count,'display',{pride_id:pid});
    if(!count){assert.equal(link,'0');continue;}
    assert.ok(link.includes('data-tables.html?project='+pid));
    node('project-filter').value=pid;
    node('project-filter').onchange();
    assert.equal(rows.length,count);
    assert.ok(rows.every(r=>r.pride_id===pid));
  }
  node('project-filter').value='';
  node('project-filter').onchange();
  const sheet=all.find(r=>r.sheet);
  node('sheet-query').value=sheet.sheet;
  node('sheet-query').oninput();
  assert.ok(rows.length && rows.every(r=>r.sheet.toLowerCase().includes(sheet.sheet.toLowerCase().trim())));
  node('reset-filters').onclick();
  node('manual-options').querySelectorAll=()=>[{value:'HDX Workbench'}];
  node('manual-options').onchange();
  assert.ok(rows.length && rows.every(r=>r.manual_classification==='HDX Workbench'));
  node('manual-options').querySelectorAll=()=>[];
  await initTable('worksheets',api,{});
  const entries = rows;
  const counts = require(root+'data/manifest.json').counts;
  assert.equal(entries.length,counts.content_entries);
  assert.equal(entries.filter(r=>r.sheet).length,counts.worksheets);
  assert.ok(entries.every(r=>r.manual_classification!=='unreviewed'));
  assert.ok(entries.some(r=>!r.sheet && r.name.endsWith('.csv')));
  for (const [pid,p] of Object.entries(projects)) {
    const n=p.content_entry_count;
    const link=renderCell('projects','content_entry_count',n,'display',{pride_id:pid});
    assert.ok(n ? link.includes('worksheets.html?project='+pid) : link==='0');
    node('project-filter').value=pid;
    node('project-filter').onchange();
    assert.equal(rows.length,n,pid);
    assert.ok(rows.every(r=>r.pride_id===pid));
  }
  console.log('Verified '+entries.length+' content entries and '+all.length+' HDX Data Tables across all projects.');
}
test();
