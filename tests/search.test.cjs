const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const engine = require('../assets/search-core.js');
const projects = { P1: {titles:['First'],pis:['PI A'],labs:['Lab']}, P2:{titles:['Second'],pis:['PI B'],labs:['Lab']} };
const entry = (id,parameter,value,review=false) => ({entry_id:id, parameter, standard_name:parameter, value, needs_review:review, has_substantive_value:!['NA','N/A','-',''].includes(value)});
const records = {
 P1:[entry('a','Buffer','Tris'),entry('b','Replicates','3 technical',true),entry('c','Coverage','N/A')],
 P2:[entry('d','Buffer','HEPES'),entry('e','Replicates','3 technical')]
};
const conditions = [{parameter:'Buffer',operator:'contains',value:'Tris'},{parameter:'Replicates',operator:'contains',value:'technical'}];
assert.deepEqual(engine.search(projects,records,{conditions}).map(x=>x.project),[projects.P1]);
assert.deepEqual(engine.search(projects,records,{conditions,review:'unflagged'}),[]);
assert.deepEqual(engine.search(projects,{P1:[entry('a','Buffer','Tris')],P2:[entry('b','Replicates','technical')]},{conditions}),[]);
assert.equal(engine.search(projects,records,{query:'tris'}).length,1);
assert.equal(engine.search(projects,records,{query:'TRIS PI A'}).length,1);
assert.equal(engine.search(projects,records,{pi:'PI B'})[0].project,projects.P2);
assert.equal(engine.search(projects,records,{conditions:[{parameter:'Coverage',operator:'has_value'}]}).length,0);
assert.equal(engine.search(projects,records,{conditions:[{parameter:'Coverage',operator:'extracted'}]}).length,1);
assert.equal(engine.norm('Sébastien  BRIER'),'sebastien brier');
assert.equal(engine.search(projects,records,{conditions:[{parameter:'Buffer',operator:'equals',value:'TRIS'}]})[0].entries[0].entry_id,'a');
const load = name => JSON.parse(fs.readFileSync(path.join(__dirname,'../data',name+'.json'),'utf8'));
const actualProjects=load('projects'),actualEntries=load('hdx').entries;
assert.equal(engine.search(actualProjects,actualEntries).length,load('manifest').counts.projects_with_table1);
const real=engine.search(actualProjects,actualEntries,{conditions:[{parameter:'HDX reaction details',operator:'contains',value:'Tris'},{parameter:'Replicates (biological or technical)',operator:'contains',value:'technical'}]});
assert(real.length>0);
for(const result of real){
 const all=actualEntries[result.project.pride_id];
 assert(all.some(e=>e.parameter==='HDX reaction details'&&engine.norm(e.value).includes('tris')));
 assert(all.some(e=>e.parameter==='Replicates (biological or technical)'&&engine.norm(e.value).includes('technical')));
}
console.log(`Search checks passed; real Tris + technical-replicates query matches ${real.length} projects.`);
