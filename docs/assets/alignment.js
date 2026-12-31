/* MSABrowser handles row rendering, scrolling, hiding and position lookup. */
window.showAlignment = async function(group, records, recordName) {
  const panel = document.getElementById('alignment-panel');
  const root = document.getElementById('alignment');
  const accession = group.protein_id;
  try {
    const response = await fetch('data/alignments.json', {cache:'no-cache'});
    if (!response.ok) throw new Error('Missing alignment data');
    const view = (await response.json())[accession];
    if (!view || view.rows.length !== group.ids.length || view.rows.some(row=>
      !group.ids.includes(row.id) || row.sequence.replaceAll('-','') !== records[row.id].sequence.replace(/^X+|X+$/g,'')))
      throw new Error('Alignment does not match the current sequence records');

    const rows = [{id:accession, sequence:view.reference, start:1}, ...view.rows];
    const label = row => recordName(row.id);
    const fasta = rows.map(r=>'>'+label(r)+'\n'+r.sequence+'\n').join('');
    const positions = rows.map(row=>{
      let n = row.start-1;
      return Array.from(row.sequence,c=>c==='-' ? null : ++n);
    });
    const length = view.reference.replaceAll('-','').length;
    const readout = document.getElementById('alignment-readout');
    const input = document.getElementById('reference-position');
    input.max = length;
    document.getElementById('alignment-info').textContent =
      accession+', sequence version '+view.version+', '+length+' aa, retrieved '+view.retrieved;
    const save = document.getElementById('aligned-fasta');
    save.href = 'data:text/plain;charset=utf-8,'+encodeURIComponent(fasta);
    save.download = accession+'-alignment.fasta';
    const msa = {
      fasta, processedSequences:rows.map(r=>r.sequence),
      sequenceDetails:rows.map((r,i)=>({
        sequenceId:label(r), species:label(r),
        link:i ? 'sequence.html?id='+encodeURIComponent(r.id) :
          'https://www.uniprot.org/uniprotkb/'+encodeURIComponent(accession)+'/entry'
      }))
    };
    const mode = document.getElementById('difference-mode');
    mode.onchange = () => root.classList.toggle('differences',mode.checked);
    mode.onchange();
    panel.hidden = false;
    function describe(i,col) {
      const row = rows[i], c = row.sequence[col], ref = view.reference[col];
      const reference = ref==='-' ? 'Insertion column' : accession+' '+positions[0][col]+' '+ref;
      return i ? reference+' / '+label(row)+' '+positions[i][col]+' '+c : reference;
    }
    const browser = new MSABrowser({
      id:root.id, msa, colorSchema:'clustal2',
      annotations:[{source:'UniProt',data:[]}],
      onTile(tile,i,col) {
        const c = rows[i].sequence[col], ref = view.reference[col];
        if (i) tile.classList.add(c==='X' ? 'unknown' : ref==='-' ? 'extra' : ref===c ? 'same' : 'changed');
        tile.title = describe(i,col);
      }
    });
    root.querySelector('.reset-button').textContent = 'Show all rows';
    root.querySelectorAll('.hiding-button').forEach((a,i)=>{
      a.setAttribute('aria-label','Hide '+label(rows[i]));
      if (!i) a.hidden = true;
    });
    const ruler = root.querySelector('.sequence-length');
    positions[0].forEach((position,col)=>{
      if (!position || (position !== 1 && position % 10)) return;
      const tick = document.createElement('span');
      tick.style.left = (col*20+10)+'px';
      tick.textContent = position;
      ruler.appendChild(tick);
    });
    const scroll = root.querySelector('.scroll-container');
    scroll.tabIndex = 0;
    scroll.setAttribute('aria-label','Scrollable alignment to '+accession);
    const jump = () => {
      if (!input.reportValidity() || !input.value) return;
      const col = browser.getAminoacidPositionInViewport(0,Number(input.value)-1);
      browser.highlightPosition(0,Number(input.value)-1);
      readout.textContent = describe(0,col);
    };
    browser.onResidue = (i,pos,col) => {
      readout.textContent = describe(i,col);
      if (positions[0][col]) {
        input.value = positions[0][col];
        browser.highlightPosition(0,positions[0][col]-1);
      } else {
        browser.highlightPosition(i,pos);
        root.querySelector('.position-number').textContent='Ins';
      }
    };
    document.getElementById('jump-position').onclick = jump;
    input.onkeydown = event => { if (event.key==='Enter') jump(); };
    new ResizeObserver(()=>browser.loadDivsInViewport()).observe(root);
    // Start near the earliest observed residue when all queries are fragments.
    const first = Math.min(...view.rows.map(r=>r.sequence.search(/[^-]/)));
    scroll.scrollLeft = Math.max(0,first-5)*20;
    browser.loadDivsInViewport();
  } catch (error) {
    console.error(error);
    panel.hidden = false;
    panel.textContent = 'Reference alignment unavailable for this protein.';
  }
};
