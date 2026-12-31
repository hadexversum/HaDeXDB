const assert = require('node:assert/strict');
const projects = require('../docs/data/projects.json');
const nodes = {};
const node = id=>nodes[id]??={value:'',dataset:{},replaceChildren(){},querySelector(){return {};},querySelectorAll(){return [];}};
global.window={};
global.document={getElementById:id=>['project-overview','lab-directory','record-provenance','review-filter'].includes(id)?null:node(id),
  querySelectorAll:()=>[],addEventListener(){}};
global.location={href:'https://example.test/data-tables.html',search:''};
global.history={replaceState(){}};
global.fetch=async path=>({ok:true,json:()=>require('../docs/'+path)});
require('../docs/assets/proteins.js');
require('../docs/assets/app.js');
let rows;
const api={clear(){rows=[];},rows:{add(batch){rows=batch;}},draw(){},
  columns:()=>({visible(){}}),table:()=>({container:()=>node('table')})};
api.columns.adjust=()=>{};
async function test(){
  const {initTable,renderCell}=window.HDX;
  await initTable('data-tables',api,{});
  const all=rows;
  assert.equal(all.length,require('../docs/data/manifest.json').counts.data_tables);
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
  console.log('Checked catalog links, project counts, worksheet search and classification filter.');
}
test();
