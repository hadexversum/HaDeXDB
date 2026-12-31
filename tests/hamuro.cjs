const assert = require('node:assert/strict');
const fs = require('node:fs');
const root=process.argv.includes('--source') ? '' : 'docs/';
const records = require('../'+root+'data/proteins.json');
global.window = {addEventListener(){},innerWidth:1200,innerHeight:900};
global.ResizeObserver = class {
  constructor(callback){this.callback=callback;}
  observe(map){map.resize=width=>this.callback([{contentRect:{width}}]);}
};
global.Option = class {constructor(label,value){this.value=value;}};
global.fetch = async path=>({ok:true,json:async()=>require('../'+root+path)});
const indexData = require('../'+root+'data/peptides.json');
require('../'+root+'assets/hamuro.js');
let blob;
URL.createObjectURL = b=>{blob=b;return 'blob:test';};
const page=fs.readFileSync(root ? 'docs/sequence.html' : 'sequence.qmd','utf8');
assert.equal(page.match(/Number of distinct peptides/g).length,1);
assert.ok(page.includes('https://github.com/hadexversum/splitteR'));
assert.ok(page.includes('https://github.com/hadexversum/HaDeX2'));
const labels={};
for(const [,id,attrs,text] of page.matchAll(/id="((?:coverage|hamuro)-[a-z-]+)"([^>]*)>([^<]*)/g)){
  labels[id]={textContent:text,dataset:Object.fromEntries(
    Array.from(attrs.matchAll(/data-([a-z]+)="([^"]*)"/g),m=>[m[1],m[2]]))};
}
async function test(){
  let count=0;
  for (const [id,r] of Object.entries(records)) {
    if (r.source!=='reconstructed') continue;
    const elements={};
    const get = key=>elements[key]??={...labels[key],hidden:true,style:{},options:[],add(o){this.options.push(o);},
      get value(){return this.options[this.selectedIndex].value;},scrollTo(){}};
    const tip={offsetWidth:200,offsetHeight:60,style:{}};
    const selected=new Set();
    const rect=()=>({top:0,bottom:10,left:0,right:10});
    const residues=Array.from(r.sequence,(_,i)=>({getBoundingClientRect:rect,
      classList:{toggle:(_,on)=>on?selected.add(i+1):selected.delete(i+1)}}));
    const box={querySelectorAll:()=>residues,getBoundingClientRect:rect,clientHeight:100,clientWidth:100};
    global.document = {querySelector:()=>box,getElementById:get,createElement:()=>tip,body:{append(){}}};
    let match;
    if(id==='PXD031169_r03_reconstructed'){
      const index=indexData[id].sequences.indexOf('VETISPGDGRTFPKRGQTC');
      match={Start:4,End:22,index};
      Object.assign(get('coverage-map'),{append(){},parentElement:{clientWidth:500},
        querySelector:()=>({remove(){},setAttribute(){},removeAttribute(){}})});
      get('hamuro-grid').querySelector=()=>null;
    }
    await window.showHamuro(id,r,id.split('_reconstructed')[0],match);
    if(match){
      assert.equal(get('hamuro-grid').innerHTML.match(/class="peptide-hit"/g).length,19);
      assert.equal(get('coverage-detail').textContent,'VETISPGDGRTFPKRGQTC (4-22)');
    }
    assert.equal(get('hamuro-content').hidden,false,id);
    const map=get('coverage-map');
    const {starts,sequences}=indexData[id];
    const peptides=sequences.map((Sequence,i)=>({Sequence,Start:starts[i],End:starts[i]+Sequence.length-1}));
    assert.equal(get('coverage-content').hidden,false,id);
    assert.equal(map.innerHTML.match(/data-peptide=/g).length,peptides.length);
    for(const viewport of [260,375,720,1080,1520]){
      const width=Math.max(viewport,r.sequence.length);
      map.resize(width);
      const ticks=Array.from(get('coverage-axis').innerHTML.matchAll(/<b>([0-9]+)<\/b>/g),m=>Number(m[1]));
      assert.equal(ticks[0],1);
      assert.equal(ticks.at(-1),r.sequence.length);
      ticks.slice(1).forEach((tick,i)=>assert.ok((tick-ticks[i])*width/r.sequence.length>=51));
    }
    const depth=Array(r.sequence.length).fill(0);
    peptides.forEach(p=>{
      for(let pos=p.Start;pos<=p.End;pos++) depth[pos-1]++;
      assert.ok(map.innerHTML.includes(p.Sequence+' ('+p.Start+'-'+p.End+')'));
    });
    const totalLength = sequences.reduce((sum, sequence) => sum + sequence.length, 0);
    const covered = depth.length - depth.filter(n => n === 0).length;
    assert.equal(get('coverage-percent').textContent, (100 * covered / r.sequence.length).toFixed(2) + '%', id);
    if (id === 'PXD047538_r02_reconstructed') {
      assert.equal(get('coverage-percent').textContent, '93.01%');
      assert.equal(get('coverage-redundancy').textContent, '2.55');
    }
    assert.equal(get('coverage-redundancy').textContent, (totalLength / r.sequence.length).toFixed(2), id);
    const overlap=Math.max(...depth);
    assert.ok(get('coverage-overlap').textContent.includes(overlap===1?'None':overlap+' peptides at position'));
    let inspecting;
    map.classList={toggle:(_,v)=>{inspecting=v;},remove:()=>{inspecting=false;}};
    map.style.setProperty=()=>{};
    map.getBoundingClientRect=()=>({left:0,width:depth.length});
    for(const pos of [1,depth.indexOf(overlap)+1,depth.length]){
      map.onpointermove({clientX:pos-.5,clientY:100,target:{closest:()=>null}});
      assert.ok(inspecting);
      const lines=tip.textContent.split('\n');
      assert.ok(lines.shift().startsWith('Position '+pos+', '+depth[pos-1]+' '));
      assert.deepEqual(lines,peptides.filter(p=>p.Start<=pos&&pos<=p.End).map(p=>p.Sequence+' ('+p.Start+'-'+p.End+')'));
    }
    map.onpointermove({clientX:10,clientY:100,target:{closest:()=>({dataset:{peptide:0}})}});
    assert.equal(inspecting,false);
    assert.equal(tip.textContent,peptides[0].Sequence+' ('+peptides[0].Start+'-'+peptides[0].End+')');
    map.onpointerleave();
    assert.ok(tip.hidden);
    if(id.startsWith('PXD047538_r02'))assert.ok(get('coverage-overlap').textContent.includes('6 peptides at positions 27-34'));
    assert.equal(Number(get('coverage-count').textContent),peptides.length);
    assert.equal(get('hamuro-warning').hidden,!peptides.some(p=>/[^ACDEFGHIKLMNPQRSTVWY]/.test(p.Sequence)));
    for (const plot of ['coverage','hamuro']) {
      assert.ok(get(plot+'-status').hidden && get(plot+'-error').hidden);
    }
    const grid=get('hamuro-grid'), region=get('hamuro-region');
    assert.match(grid.innerHTML,/Retention rate/);
    for (const index of [0,peptides.length-1]) {
      map.onclick({target:{closest:()=>({dataset:{peptide:index},setAttribute(){},removeAttribute(){}})}});
      const p=peptides[index];
      assert.deepEqual(selected,new Set(Array.from(p.Sequence,(_,i)=>p.Start+i)),id);
    }
    assert.equal(region.selectedIndex,Math.floor((peptides.at(-1).Start-1)/40));
    const csv=(await blob.text()).trim().split('\n').slice(1);
    region.selectedIndex=0;
    region.onchange();
    let shown=0;
    while(true){
      for (const [,title,value] of grid.innerHTML.matchAll(/<td[^>]* title="([^"]+)">([^<]*)<\/td>/g)) {
        const rate = title.match(/Retention rate (\d+\.\d{2})$/);
        assert.equal(value, rate ? rate[1] : '-', id);
        shown++;
      }
      if(get('hamuro-next').disabled)break;
      get('hamuro-next').onclick();
    }
    assert.equal(shown,csv.length,id);
    if(region.selectedIndex>0)get('hamuro-prev').onclick();
    if(r.source_file==='Nanoluciferase_apovsbound_3000sec.csv')assert.equal(shown,1320);
    count++;
  }
  console.log('Checked rendered heatmap navigation and CSV row totals for '+count+' records.');
}
test();
