'use strict';
// splitteR uses the peptide's own termini, even for overlapping peptides.
function hamuroRates(sequence, tables) {
  if (/[^ACDEFGHIKLMNPQRSTVWY]/.test(sequence)) return Array(sequence.length).fill(null);
  return Array.from(sequence, (residue, i) => {
    if (i === 0 || residue === 'P') return null;
    // The second position takes precedence for dipeptides.
    const table = i === 1 ? tables.n : i === sequence.length - 1 ? tables.c : tables.m;
    const rate = table[sequence[i - 1]][residue];
    if (!Number.isFinite(rate)) throw new Error('Missing Hamuro lookup value');
    return rate;
  });
}

function peptideRows(group, sequence, tables) {
  if (!group || group.sequences.length < 2 || group.starts.length !== group.sequences.length ||
      group.lanes.length !== group.starts.length) throw new Error('Incomplete peptide index');
  const residues = Array(sequence.length).fill('X');
  const seen = new Set();
  const rows = group.sequences.map((Sequence, i) => {
    const Start = group.starts[i], End = Start + Sequence.length - 1;
    if (!Number.isInteger(Start) || Start < 1 || End > sequence.length || !/^[A-Z]+$/.test(Sequence))
      throw new Error('Invalid peptide coordinates');
    for (let j = 0; j < Sequence.length; j++) {
      const pos = Start - 1 + j;
      residues[pos] = seen.has(pos) && residues[pos] !== Sequence[j] ? 'X' : Sequence[j];
      seen.add(pos);
    }
    return {Start, End, Sequence, Lane:group.lanes[i], Rates:hamuroRates(Sequence, tables)};
  });
  if (residues.join('') !== sequence) throw new Error('Outdated peptide index');
  return rows;
}

async function peptideData(name) {
  const response = await fetch('data/' + name + '.json', {cache:'no-cache'});
  if (!response.ok) throw new Error('Missing ' + name);
  return response.json();
}

window.showHamuro = async function(id, record, name, match=null) {
  const get = key => document.getElementById('hamuro-'+key);
  document.getElementById('hamuro').hidden = false;
  try {
    const [index, tables] = await Promise.all([peptideData('peptides'), peptideData('hamuro_tables')]);
    const peptides = peptideRows(index[id], record.sequence, tables);
    const unsupported = peptides.filter(p=>/[^ACDEFGHIKLMNPQRSTVWY]/.test(p.Sequence)).length;
    get('warning').hidden = !unsupported;
    get('unsupported').textContent = unsupported;
    const prompt = get('value').textContent;
    const rateLabel = get('rate').textContent;
    const missingLabel = get('missing').textContent;
    const csv = ['Peptide,Start,End,Position,Residue,Retention_rate'];
    peptides.forEach(p=>Array.from(p.Sequence).forEach((aa,i)=>{
      csv.push([p.Sequence,p.Start,p.End,p.Start+i,aa,p.Rates[i]].join(','));
    }));
    get('csv').href = URL.createObjectURL(new Blob([csv.join('\n')+'\n'],{type:'text/csv'}));
    get('csv').download = name+'-hamuro.csv';
    const region = get('region'), grid = get('grid'), size = 40;
    const length = record.sequence.length;
    const peptideLabel = grid.dataset.peptide;
    for (let start=1;start<=length;start+=size) {
      const end = Math.min(start+size-1,length);
      region.add(new Option(region.dataset.label+' '+start+'-'+end,start));
    }
    const first = peptides.find(p=>p.Rates.some(rate=>rate!=null));
    const position = match ? match.Start : first ? first.Start+first.Rates.findIndex(rate=>rate!=null) : peptides[0].Start;
    region.selectedIndex = Math.floor((position-1)/size);
    function draw() {
      const start = Number(region.value), end = Math.min(start+size-1,length);
      get('prev').disabled = region.selectedIndex===0;
      get('next').disabled = region.selectedIndex===region.options.length-1;
      get('value').textContent = prompt;
      const positions = Array.from({length:end-start+1},(_,i)=>start+i);
      const rows = peptides.filter(p=>p.Start<=end && p.End>=start);
      get('empty').hidden = Boolean(rows.length);
      grid.hidden = !rows.length;
      grid.innerHTML = rows.length ? '<table><thead><tr><th>'+peptideLabel+'</th>'+
        positions.map(pos=>'<th>'+pos+'<br>'+record.sequence[pos-1]+'</th>').join('')+
        '</tr></thead><tbody>'+rows.map(p=>'<tr><th scope="row">'+p.Start+'-'+p.End+'</th>'+
          positions.map(pos=>{
            if (pos<p.Start || pos>p.End) return '<td></td>';
            const i = pos-p.Start, aa = p.Sequence[i], rate = p.Rates[i];
            const color = rate==null ? '#dedee5' : rate<0.3 ?
              'color-mix(in srgb,#ff3895 '+(100-100*rate/0.3)+'%,#ffdae8)' :
              'color-mix(in srgb,#21b7eb '+(100*(rate-0.3)/0.7)+'%,#ffdae8)';
            const value = rate == null ? '-' : rate.toFixed(2);
            const tip = peptideLabel+' '+p.Start+'-'+p.End+', '+aa+pos+', '+
              (rate==null ? missingLabel : rateLabel+' '+value);
            const hit = match && pos>=match.Start && pos<=match.End &&
              (match.index===null || peptides[match.index]===p);
            return '<td'+(hit?' class="peptide-hit"':'')+' style="background:'+color+'" title="'+tip+'">'+value+'</td>';
          }).join('')+'</tr>').join('')+'</tbody></table>' : '';
      const hitCell=match && grid.querySelector('.peptide-hit');
      grid.scrollTo(hitCell ? hitCell.offsetLeft-grid.clientWidth/2 : 0,
        hitCell ? hitCell.offsetTop-grid.clientHeight/2 : 0);
    }
    grid.onclick = event=>{ if (event.target.title) get('value').textContent=event.target.title; };
    region.onchange = draw;
    get('prev').onclick = ()=>{region.selectedIndex--; draw();};
    get('next').onclick = ()=>{region.selectedIndex++; draw();};
    draw();
    get('content').hidden = false;
    showCoverage(peptides,length,match,peptide=>{
      match=null;
      highlightPeptide(peptide);
      region.selectedIndex = Math.floor((peptide.Start-1)/size);
      draw();
    });
  } catch (error) {
    console.warn(error);
  } finally {
    for (const plot of ['coverage','hamuro']) {
      document.getElementById(plot+'-status').hidden = true;
      document.getElementById(plot+'-error').hidden = !document.getElementById(plot+'-content').hidden;
    }
  }
};

// Both views use the same validated JSON response, including the HaDeX2 lanes.
function showCoverage(peptides,length,match,selectRegion) {
  const get = key=>document.getElementById('coverage-'+key);
  const map = get('map'), depth = new Uint16Array(length);
  if (!peptides.every(p=>Number.isInteger(p.Lane) && p.Lane>0)) throw new Error('Missing HaDeX2 layout');
  const lanes = Math.max(...peptides.map(p=>p.Lane));
  const bars = peptides.map((p,i)=>{
    for (let pos=p.Start;pos<=p.End;pos++) depth[pos-1]++;
    const label = peptideLabel(p);
    return '<button type="button" data-peptide="'+i+'" aria-label="'+label+
      '" style="left:'+100*(p.Start-1)/length+'%;width:'+100*(p.End-p.Start+1)/length+
      '%;bottom:'+((p.Lane-1)*16+1)+'px"></button>';
  });
  map.style.height = (lanes+1)*16+'px';
  map.style.minWidth = Math.max(260,length)+'px';
  map.innerHTML = '<div id="coverage-axis"></div>'+bars.join('');
  const axis = get('axis');
  const updateAxis = width=>{
    // Keep endpoints and leave space for four-digit labels between round ticks.
    const spacing = 64*length/width;
    const unit = 10**Math.floor(Math.log10(Math.max(1,spacing)));
    const step = [1,2,2.5,5,10].map(n=>n*unit).find(n=>Number.isInteger(n) && n>=spacing);
    const ticks = [1];
    for (let pos=step;pos<length;pos+=step) {
      if (pos-1>=spacing*0.8 && length-pos>=spacing*0.8) ticks.push(pos);
    }
    ticks.push(length);
    axis.innerHTML = ticks.map(pos=>'<span style="left:'+100*(pos-0.5)/length+'%"><b>'+pos+'</b></span>').join('');
  };
  updateAxis(parseFloat(map.style.minWidth));
  const observer = new ResizeObserver(([entry])=>{
    if (entry.contentRect.width) updateAxis(entry.contentRect.width);
  });
  observer.observe(map);
  const peak = Math.max(...depth);
  const ranges = [];
  depth.forEach((value,i)=>{
    if (value!==peak) return;
    if (depth[i-1]!==peak) ranges.push(String(i+1));
    else if (depth[i+1]!==peak) ranges[ranges.length-1]+='-'+(i+1);
  });
  const singular = ranges.length===1 && !ranges[0].includes('-');
  get('count').textContent = peptides.length;
  const totalDepth = depth.reduce((sum, count) => sum + count, 0);
  const covered = depth.reduce((sum, count) => sum + (count > 0), 0);
  get('percent').textContent = (100 * covered / length).toFixed(2) + '%';
  get('redundancy').textContent = (totalDepth / length).toFixed(2);
  const overlap = get('overlap');
  const labels = overlap.dataset;
  overlap.textContent = peak===1 ? labels.none :
    [peak, singular ? labels.one : labels.many, ranges.join(', ')].join(' ');
  bindCoverageTooltip(map,peptides,length);
  let selected;
  if (match) {
    const marker = document.createElement('div');
    marker.className='peptide-range';
    marker.style.left=100*(match.Start-1)/length+'%';
    marker.style.width=100*(match.End-match.Start+1)/length+'%';
    map.append(marker);
    if (match.index!==null && peptides[match.index]) {
      selected=map.querySelector('[data-peptide="'+match.index+'"]');
      selected.setAttribute('aria-current','true');
      get('detail').textContent=peptideLabel(peptides[match.index]);
    }
    const scroller=map.parentElement;
    scroller.scrollLeft=marker.offsetLeft-scroller.clientWidth/2;
  }
  map.onclick = event=>{
    const button = event.target.closest('button[data-peptide]');
    if (!button) return;
    if (match) {map.querySelector('.peptide-range').remove();match=null;}
    if (selected) selected.removeAttribute('aria-current');
    selected = button;
    selected.setAttribute('aria-current','true');
    get('detail').textContent = peptideLabel(peptides[button.dataset.peptide]);
    selectRegion(peptides[button.dataset.peptide]);
  };
  get('content').hidden = false;
}

function highlightPeptide({Start,End}) {
  const box = document.querySelector('#sequence-view .residue-lines');
  const residues = box.querySelectorAll('code > span');
  residues.forEach((element,i)=>{
    element.classList.toggle('selected-residue',i+1>=Start && i+1<=End);
  });
  // Scroll inside the sequence only, leaving the coverage map in place.
  const first = residues[Start-1].getBoundingClientRect();
  const last = residues[End-1].getBoundingClientRect();
  const bounds = box.getBoundingClientRect();
  if (first.top < bounds.top || last.bottom > bounds.top+box.clientHeight)
    box.scrollTop += first.top-bounds.top-Math.max(0,(box.clientHeight-last.bottom+first.top)/2);
  if (first.left < bounds.left || first.right > bounds.left+box.clientWidth)
    box.scrollLeft += first.left-bounds.left-box.clientWidth/4;
}

function peptideLabel(p) {
  return p.Sequence+' ('+p.Start+'-'+p.End+')';
}

function bindCoverageTooltip(map,peptides,length) {
  const tip = document.createElement('div');
  tip.id = 'coverage-tooltip';
  tip.hidden = true;
  document.body.append(tip);
  function hide() {
    tip.hidden = true;
    map.classList.remove('inspecting');
  }
  let lastKey;
  map.onpointermove = event=>{
    const rect = map.getBoundingClientRect();
    const x = Math.max(0,Math.min(event.clientX-rect.left,rect.width));
    const button = event.target.closest('button[data-peptide]');
    map.classList.toggle('inspecting',!button);
    const pos = Math.min(length,Math.floor(x/rect.width*length)+1);
    const key = button || pos;
    if (key!==lastKey) tip.scrollTop = 0;
    lastKey = key;
    if (button) {
      tip.textContent = peptideLabel(peptides[button.dataset.peptide]);
    } else {
      map.style.setProperty('--cursor-x',x+'px');
      const hits = peptides.filter(p=>p.Start<=pos && p.End>=pos);
      tip.textContent = [map.dataset.position+' '+pos+', '+hits.length+' '+(hits.length===1?map.dataset.one:map.dataset.many),
        ...hits.map(peptideLabel)].join('\n');
    }
    tip.hidden = false;
    const left = event.clientX+16+tip.offsetWidth<=window.innerWidth ?
      event.clientX+16 : event.clientX-16-tip.offsetWidth;
    tip.style.left = Math.max(6,left)+'px';
    tip.style.top = Math.max(6,Math.min(event.clientY+12,window.innerHeight-tip.offsetHeight-8))+'px';
  };
  map.onwheel = event=>{
    if (tip.hidden || event.ctrlKey || !event.deltaY) return;
    const before = tip.scrollTop;
    tip.scrollTop += event.deltaY * (event.deltaMode===1 ? 16 : 1);
    if (before!==tip.scrollTop) event.preventDefault();
  };
  map.onpointerleave = map.onpointercancel = hide;
  window.addEventListener('scroll',event=>{if (event.target!==tip) hide();},true);
  window.addEventListener('keydown',event=>{if (event.key==='Escape') hide();});
}
