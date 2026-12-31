'use strict';
/* A sequence is the stable record. Candidate selection changes only the evidence. */
window.proteinViews = function({byId, esc, number, page, link, badge, fileLink, fill,
  options, val, updateUrl, projectContext, data}) {
  const origin = r => r.source === 'deposited' ? 'Deposited' : 'Reconstructed';
  const uniprot = id => link('https://www.uniprot.org/uniprotkb/'+encodeURIComponent(id)+'/entry',id+' ↗');
  const percent = v => (100*v).toLocaleString('en-US',{maximumFractionDigits:2})+'%';
  const recordName = id => id.replace(/_(reconstructed|deposited)$/,'');
  const recordURL = id => page('sequence',{id});
  const proteinURL = accession => page('protein',{accession});
  const evidenceHits = r => r.blast_source ? data.proteins[r.blast_source].blast : r.blast;
  const assignedHit = r => evidenceHits(r).find(h=>h.protein_id===r.accession);
  const levels = ['Full match','Partial match (organism)','Partial match (text)','BLAST only','Ambiguous','Unidentified'];
  const confidenceBadge = level => badge(level,level === 'Full match' ? 'available' :
    level.startsWith('Partial match') ? 'review' : 'neutral');
  function method(r) {
    if (r.blast_source) return 'Via deposited sequence';
    if (!r.accession) return r.blast.length ? 'Ambiguous' : 'No BLAST hit';
    const best = Math.max(...r.blast.map(h=>h.agreement));
    return new Set(r.blast.filter(h=>h.agreement===best).map(h=>h.protein_id)).size === 1 ?
      'Single accession' : 'Taxonomy tie-break';
  }
  function sequenceRow(id,r) {
    const h = assignedHit(r);
    const best = r.blast.length ? Math.max(...r.blast.map(hit=>hit.agreement)) : null;
    return {id, pride_id:r.pride_id, source:origin(r), length:r.sequence.length,
      assignment:h ? h.protein_name+' ('+r.accession+')' : r.blast_source ? r.confidence : method(r), accession:r.accession,
      pride_organism:r.organisms.map(o=>o.organism).join(' | '), organism:h?.organism || '',
      confidence:r.confidence, evidence:!h ? '' : h.text_match ? 'Yes' : 'No', method:method(r),
      agreement:best, open:recordURL(id)};
  }

  function cell(kind,key,value,type,row) {
    if (kind==='peptides') {
      if (key==='position' && type==='sort') return row.start;
      if (key==='id') return type==='display' ? link(row.open,recordName(value)) : recordName(value);
      if (type!=='display') return value;
      if (key==='pride_id') return link(page('project',{project:value}),value);
      if (key==='open') return link(value,'View →');
      if (key==='peptide') {
        if (!value) return '-';
        const i=row.offset, j=i+row.size;
        return esc(value.slice(0,i))+'<mark>'+esc(value.slice(i,j))+'</mark>'+esc(value.slice(j));
      }
      return esc(value);
    }
    if (key === 'confidence' && type === 'sort') return levels.indexOf(value);
    if (key === 'id' && (kind === 'sequences' || kind === 'associated')) {
      const name = recordName(value);
      return type === 'display' ? link(recordURL(row.id),name) : name;
    }
    if (type !== 'display') return value ?? '';
    if (kind === 'proteins') {
      if (key === 'protein_id') return uniprot(value);
      if (key === 'organism') return esc(value);
      return link(proteinURL(row.protein_id),value);
    }
    if (kind === 'sequences' || kind === 'associated') {
      if (key === 'pride_id') return link(page('project',{project:value}),value);
      if (key === 'open') return link(value,'View →');
      if (key === 'assignment') return row.accession ? link(proteinURL(row.accession),value) :
        row.method==='Ambiguous' ? link(recordURL(row.id),'Ambiguous') : esc(value);
      if (key === 'pride_organism') {
        const names = value.split(' | ').map(esc);
        if (names.length>1) return `<details><summary>${names[0]} (+${names.length-1})</summary>${names.slice(1).join('<br>')}</details>`;
      }
      if (key === 'confidence') return confidenceBadge(value);
      if (key === 'agreement') return value == null || value === '' ? '-' : percent(value);
      return esc(value === '' ? '-' : value);
    }
    if (key === 'protein_id') return uniprot(value);
    if (key === 'protein_name') return `<button type="button" class="candidate-name" data-hit="${row.index}">${esc(value)}</button>`;
    if (['identity','agreement','coverage'].includes(key)) return percent(value);
    if (['text_match','organism_match'].includes(key)) return value ? badge('Yes','available') : 'No';
    if (key === 'evalue') return value ? value.toExponential(3) : '0';
    if (key === 'bit_score') return value.toLocaleString('en-US',{maximumFractionDigits:2});
    return esc(value);
  }

  function peptides(api) {
    const form = byId('peptide-form'), input = byId('peptide-query');
    const boxes = [...form.querySelectorAll('input[type=checkbox]')];
    const summary = byId('peptide-summary');
    const labels = {exact:'Exact peptide', contained:'Within a longer peptide',
      reconstructed:'Reconstructed sequence', deposited:'Deposited sequence'};
    const params = new URLSearchParams(location.search);
    input.value = params.get('q') || '';
    if (params.has('types')) boxes.forEach(b=>b.checked=params.get('types').split(',').includes(b.value));
    function run() {
      const q = input.value.replace(/\s/g,'').toUpperCase();
      const types = boxes.filter(b=>b.checked).map(b=>b.value);
      updateUrl({q:q || '',types:types.length===boxes.length ? '' : types.join(',') || 'none'});
      const error = !q ? 'Enter a peptide sequence to search.' :
        !/^[A-WYZ]+$/.test(q) ? 'Use one-letter amino acid codes without X, punctuation or numbers.' :
        !types.length ? 'Select at least one match type.' : '';
      if (error) {
        fill(api,[]);
        summary.textContent=error;
        return;
      }
      input.value=q;
      const rows=[];
      for (const [id,r] of Object.entries(data.proteins)) {
        const assignment = sequenceRow(id,r).assignment;
        function matches(seq,base,kind,index) {
          if (!types.includes(kind)) return;
          for (let offset=seq.indexOf(q);offset!==-1;offset=seq.indexOf(q,offset+1)) {
            const start=base+offset, end=start+q.length-1;
            const target={id,start,end};
            if (index!==undefined) target.peptide=index;
            rows.push({id,pride_id:r.pride_id,assignment,match:labels[kind],
              peptide:index===undefined ? '' : seq, offset,size:q.length,start,
              position:start+'-'+end,open:page('sequence',target)+'#amino-acid-sequence'});
          }
        }
        const group=data.peptides[id];
        if (group) group.sequences.forEach((seq,i)=>matches(seq,group.starts[i],seq===q?'exact':'contained',i));
        matches(r.sequence,1,r.source);
      }
      const priority=Object.values(labels);
      rows.sort((a,b)=>priority.indexOf(a.match)-priority.indexOf(b.match));
      fill(api,rows);
      const projects=new Set(rows.map(r=>r.pride_id)).size;
      summary.textContent=rows.length ? number(rows.length)+' match'+(rows.length===1?'':'es')+
        ' across '+number(projects)+' project'+(projects===1?'':'s') : 'No matches for this sequence and selection.';
    }
    form.onsubmit=event=>{event.preventDefault();run();};
    form.onreset=event=>{
      event.preventDefault();
      input.value='';
      boxes.forEach(b=>b.checked=true);
      run();
      input.focus();
    };
    boxes.forEach(b=>b.onchange=run);
    byId('peptide-submit').disabled=false;
    run();
  }

  function projectPicker(id) {
    const pid = new URLSearchParams(location.search).get('project') || '';
    if (pid && !Object.hasOwn(data.projects,pid)) throw new Error('Unknown project '+pid);
    const projects = Object.values(data.proteins).map(r=>r.pride_id);
    if (pid) projects.push(pid);
    options(id,projects,'All projects',pid);
  }

  function sequences(api) {
    const records = Object.entries(data.proteins).map(([id,r])=>{
      const row = sequenceRow(id,r);
      const search = [id,r.source_file,...(r.source_files || []),r.inventory_name,r.source_sheet,row.pride_organism,
        ...evidenceHits(r).flatMap(h=>[h.protein_name,h.protein_id,h.organism,h.matched_name,h.matched_text])];
      return {...row,search:search.join(' ').toLowerCase()};
    });
    projectPicker('protein-project');
    options('protein-organism',records.map(r=>r.organism),'All UniProt organisms');
    const filters = ['project','query','organism','source','assignment','text','confidence'];
    const input = k => byId('protein-'+k);
    const sourceParam = new URLSearchParams(location.search).get('source');
    if (['reconstructed','deposited'].includes(sourceParam)) input('source').value=origin({source:sourceParam});
    levels.forEach(level=>input('confidence').add(new Option(level,level)));
    function render() {
      const [project,query,organism,source,assignment,text,confidence] = filters.map(k=>val('protein-'+k));
      const q = query.trim().toLowerCase();
      projectContext(project);
      api.columns('pride_id:name').visible(!project,false);
      fill(api,records.filter(r=>(!project || r.pride_id===project) && (!source || r.source===source) &&
        (!organism || r.organism===organism) && (!assignment || r.method===assignment) &&
        (!text || r.evidence===text) && (!confidence || r.confidence===confidence) && r.search.includes(q)));
      updateUrl({project,source:source.toLowerCase()});
    }
    filters.forEach(k=>input(k).addEventListener(k==='query' ? 'input' : 'change',render));
    byId('reset-filters').onclick = () => {
      filters.slice(1).forEach(k=>{ input(k).value=''; });
      render();
    };
    render();
  }

  function proteinGroups() {
    const groups = new Map();
    Object.entries(data.proteins).forEach(([id,r])=>{
      const h = assignedHit(r);
      if (!h) return;
      if (!groups.has(r.accession)) groups.set(r.accession,{
        protein_id:r.accession, protein_name:h.protein_name, organism:h.organism, taxid:h.taxid,
        projectIds:new Set(), ids:[]
      });
      const group = groups.get(r.accession);
      group.projectIds.add(r.pride_id);
      group.ids.push(id);
    });
    return groups;
  }

  function proteins(api) {
    const rows = [...proteinGroups().values()].map(g=>({...g,projects:g.projectIds.size,sequences:g.ids.length}));
    projectPicker('accession-project');
    options('accession-organism',rows.map(r=>r.organism),'All UniProt organisms');
    const confidenceFilter = byId('accession-confidence');
    confidenceFilter.value = new URLSearchParams(location.search).get('confidence') === 'full' ? 'full' : '';
    function render() {
      const project=val('accession-project'), organism=val('accession-organism');
      const confidence=confidenceFilter.value;
      projectContext(project);
      fill(api,rows.filter(r=>(!organism || r.organism===organism) && r.ids.some(id=>{
        const seq=data.proteins[id];
        return (!project || seq.pride_id===project) && (!confidence || seq.confidence==='Full match');
      })));
      updateUrl({project,confidence});
    }
    byId('accession-project').onchange = byId('accession-organism').onchange = confidenceFilter.onchange = render;
    byId('reset-filters').onclick = () => {
      byId('accession-organism').value='';
      confidenceFilter.value='';
      api.search('');
      render();
    };
    render();
  }

  function associated(api) {
    const params = new URLSearchParams(location.search);
    // Keep previously shared sequence links working, including selected BLAST rows.
    if (params.has('id') && !params.has('accession')) {
      location.replace('sequence.html'+location.search);
      return;
    }
    const group = proteinGroups().get(params.get('accession'));
    if (!group) {
      byId('accession-head').innerHTML = link('proteins.html','Browse proteins →');
      throw new Error('No assigned protein found for this accession.');
    }
    byId('title-block-header').hidden = true;
    document.title = group.protein_name+' - Proteins - HaDeXDB';
    byId('accession-head').innerHTML = `${link('proteins.html','← Proteins')}
      <h1>${esc(group.protein_name)}</h1>
      <p>${uniprot(group.protein_id)}, ${esc(group.organism)} (TaxID ${esc(group.taxid)})</p>
      <p>${group.projectIds.size} project${group.projectIds.size===1?'':'s'},
      ${group.ids.length} sequence${group.ids.length===1?'':'s'}</p>`;
    fill(api,group.ids.map(id=>sequenceRow(id,data.proteins[id])));
    if (window.showAlignment) window.showAlignment(group,data.proteins,recordName);
  }

  // Highlight only literal terms supplied by the RDS, longest first.
  function highlight(description,terms) {
    const words = terms.split(';').map(s=>s.trim()).filter(Boolean).sort((a,b)=>b.length-a.length);
    if (!words.length) return esc(description);
    const pattern = words.map(w=>w.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&')).join('|');
    const re = new RegExp('(?<![\\p{L}\\p{N}])('+pattern+')(?![\\p{L}\\p{N}])','giu');
    return description.split(re).map((s,i)=>i%2 ? '<mark>'+esc(s)+'</mark>' : esc(s)).join('');
  }

  function sequenceView(id,r) {
    const seq = r.sequence, unknown = seq.split('X').length-1;
    const lines = seq.match(/.{1,60}/g);
    const body = lines.map((line,i)=>{
      // One element per position, including X. Formatting spaces have no index.
      const blocks = Array.from(line,(aa,j)=>{
        const residue = aa==='X' ? '<mark>X</mark>' : aa;
        return (j && j%10===0 ? ' ' : '')+'<span>'+residue+'</span>';
      }).join('');
      return `<div><span>${i*60+1}</span><code>${blocks}</code><span>${i*60+line.length}</span></div>`;
    }).join('');
    byId('sequence-view').innerHTML = `<header>
      <button class="btn btn-outline-secondary btn-sm" id="copy-sequence">Copy sequence</button>
      <a class="btn btn-outline-primary btn-sm" id="save-sequence">Download FASTA</a></header>
      <dl class="sequence-stats">
        <dt>Total positions:</dt><dd>${number(seq.length)}</dd>
        <dt>Resolved positions:</dt><dd>${number(seq.length-unknown)}</dd>
        <dt>Unresolved positions (X):</dt><dd>${number(unknown)}</dd>
        <dt>Percentage resolved:</dt><dd>${percent(1-unknown/seq.length)}</dd>
      </dl>
      <div class="residue-lines" tabindex="0" aria-label="Sequence positions">${body}</div>`;
    const save = byId('save-sequence');
    save.download = id+'.fasta';
    save.href = 'data:text/plain;charset=utf-8,'+encodeURIComponent('>'+id+'\n'+lines.join('\n')+'\n');
    byId('copy-sequence').onclick = async function() {
      try { await navigator.clipboard.writeText(seq); this.textContent='Copied'; }
      catch { this.textContent='Copy unavailable. Use FASTA instead.'; }
    };
    const sheet = r.source_sheet && r.content_available ?
      link(page('worksheets',{project:r.pride_id,file:r.inventory_name,sheet:r.source_sheet}),r.source_sheet) : esc(r.source_sheet);
    const files = r.source_files?.length ? r.source_files : [r.source_file];
    const otherFiles = files.slice(1).map(file=>fileLink({...r,file},true)).join('<br>');
    byId('protein-source-info').innerHTML = `<dl class="source-citation">
      <dt>PRIDE file</dt><dd>${fileLink({...r,file:r.source_file},true)}</dd>
      ${otherFiles ? '<dt>Same peptide set</dt><dd><details><summary>'+ (files.length-1)+' additional PRIDE files</summary>'+otherFiles+'</details></dd>' : ''}
      ${sheet ? '<dt>Worksheet</dt><dd>'+sheet+'</dd>' : ''}
      <dt>Project</dt><dd>${link(page('project',{project:r.pride_id}),r.pride_id)}</dd>
      <dt>Sequence record</dt><dd>${esc(id)}</dd></dl>`;
  }

  function detail(api) {
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    if (!Object.hasOwn(data.proteins,id)) {
      byId('quarto-sidebar').hidden = true;
      byId('quarto-document-content').innerHTML = link('sequences.html','Choose a sequence →');
      throw new Error('Sequence record not found.');
    }
    const r = data.proteins[id], pid = r.pride_id;
    const hits = r.blast.map((hit,index)=>({...hit,index}));
    const organisms = r.organisms.map(o=>o.organism).join(', ');
    const title = recordName(id);
    const assigned = assignedHit(r);
    const assignment = assigned ? link(proteinURL(r.accession),assigned.protein_name)+' ('+uniprot(r.accession)+')' :
      evidenceHits(r).length ? 'No unique assignment' : 'No BLAST hit';
    const support = {
      'Full match':'The taxonomy ID matches PRIDE and the project description mentions the protein.',
      'Partial match (organism)':'Only the taxonomy ID matches PRIDE.',
      'Partial match (text)':'Only the project description mentions the protein. The taxonomy IDs do not match.',
      'BLAST only':'Neither the taxonomy ID nor the project description supports the BLAST assignment.',
      'Ambiguous':'Several UniProt accessions remain tied.',
      'Unidentified':'No BLAST hit was retained.'
    };
    const known = r.sequence.replaceAll('X','').length;
    const help = (label, explanation) => `<button type="button" class="sequence-help"
      aria-label="About ${esc(label)}" data-tippy-content="${esc(explanation)}">?</button>`;
    const agreement = r.blast_source ? link(recordURL(r.blast_source),'Deposited sequence '+recordName(r.blast_source)) : assigned ? percent(assigned.agreement)+' '+help('sequence agreement',
      number(Math.round(assigned.agreement*known))+' of '+number(known)+
      ' known residues match the UniProt sequence. X positions are excluded.') :
      hits.length ? 'See individual BLAST candidates below' : 'Unavailable';
    const source = r.source === 'reconstructed' ? 'Assembled from peptide sequences and their reported positions.' :
      'Provided as a sequence in the deposited project files.';
    const organism = assigned ? esc(assigned.organism)+' '+help('organism agreement',
      assigned.organism_match ? 'The UniProt taxonomy ID matches a PRIDE taxonomy ID.' :
        'The UniProt taxonomy ID does not match any PRIDE taxonomy ID.') : 'No assigned protein';
    document.title = title+' - Sequences - HaDeXDB';
    byId('title-block-header').hidden = true;
    byId('protein-head').innerHTML = `<div class="report-crumb">${link('sequences.html','Sequences')} /
      ${link(page('project',{project:pid}),pid)} / ${link(page('sequences',{project:pid}),'Project sequences')}</div>
      <h1>${esc(title)}</h1>
      <dl class="sequence-summary">
        <dt>Putative protein:</dt><dd>${assignment}</dd>
        <dt>Confidence level:</dt><dd>${confidenceBadge(r.confidence)} ${help('confidence level',support[r.confidence])}</dd>
        <dt>${r.blast_source ? 'BLAST evidence' : 'Sequence agreement'}:</dt><dd>${agreement}</dd>
        <dt>Sequence type:</dt><dd>${origin(r)} ${help('sequence type',source)}</dd>
        <dt>Sequence length:</dt><dd>${number(r.sequence.length)} positions</dd>
        <dt>PRIDE organism:</dt><dd>${esc(organisms || 'Not reported')}</dd>
        <dt>UniProt organism:</dt><dd>${organism}</dd>
      </dl>`;
    if (window.tippy) {
      window.tippy('#protein-head .sequence-help', {
        trigger:'mouseenter focus click', maxWidth:310, allowHTML:false,
        onCreate(instance) {
          instance.reference.addEventListener('keydown',event=>{
            if (event.key==='Escape') instance.hide();
          });
        }
      });
    }
    // Use Quarto's section anchors and keep its sidebar in sync with this record.
    const reconstructed = r.source === 'reconstructed';
    byId('peptide-coverage').hidden = byId('toc-peptide-coverage').hidden = !reconstructed;
    byId('hamuro').hidden = byId('toc-hamuro').hidden = !reconstructed;
    byId('blast-results').hidden = byId('toc-blast-results').hidden = !hits.length;
    const sequenceLabel = origin(r)+' sequence';
    byId('toc-amino-acid-sequence').textContent = sequenceLabel;
    byId('amino-acid-sequence').querySelector('h2').firstChild.textContent = sequenceLabel;
    sequenceView(title,r);
    const Start=Number(params.get('start')), End=Number(params.get('end'));
    const match=Number.isInteger(Start) && Number.isInteger(End) && Start>=1 && End>=Start && End<=r.sequence.length ?
      {Start,End,index:params.has('peptide') ? Number(params.get('peptide')) : null} : null;
    if (match) {
      highlightPeptide(match);
      byId('amino-acid-sequence').scrollIntoView({block:'start'});
    }
    if (reconstructed && window.showHamuro) window.showHamuro(id,r,title,match);
    const panel = byId('candidate-evidence');
    if (!hits.length) {
      panel.hidden = true;
      return;
    }
    let selected = Number(params.get('hit') || 1)-1;
    if (!params.has('hit') || !hits[selected]) selected = assigned ? r.blast.indexOf(assigned) : 0;
    function markSelection() {
      byId('blast-table').querySelectorAll('[data-hit]').forEach(button=>{
        button.setAttribute('aria-pressed',String(Number(button.dataset.hit) === selected));
      });
    }
    function select(index) {
      selected = index;
      const h = hits[index];
      const candidate = h.protein_id === r.accession ? '' : ' for '+esc(h.protein_id);
      const text = h.text_match ? `<p><b>Matched names:</b> ${esc(h.matched_name)}<br>
        <b>Matched terms:</b> ${esc(h.matched_text)}</p>` :
        '<p>No text match recorded for this candidate.</p>';
      panel.innerHTML = `<details><summary>Evidence in the normalized PRIDE description${candidate}</summary>
        ${text}<blockquote tabindex="0">${r.description ? highlight(r.description,h.matched_text || '') : 'No description available.'}</blockquote>
        </details>`;
      const disclosure = panel.querySelector('details');
      disclosure.ontoggle = () => {
        const first = disclosure.querySelector('mark');
        if (disclosure.open && first) first.parentElement.scrollTop = Math.max(0,first.offsetTop-45);
      };
      markSelection();
    }
    byId('blast-note').textContent = hits.length > 1 ?
      'Select a candidate name to see its evidence above. Candidates are initially listed in source order.' : '';
    api.on('draw',markSelection);
    fill(api,hits);
    select(selected);
    byId('blast-table').addEventListener('click',event=>{
      const button = event.target.closest('[data-hit]');
      if (!button) return;
      select(Number(button.dataset.hit));
      panel.querySelector('details').open = true;
      updateUrl({hit:selected+1});
      panel.scrollIntoView({block:'start'});
    });
  }
  return {cell,pages:{peptides,sequences,proteins,associated,blast:detail}};
};
