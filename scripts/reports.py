"""Build the display registry separately from the original extraction rows."""
import re
from collections import defaultdict


def registry(pid, entries, names, context):
    groups = defaultdict(list)
    for e in entries:
        groups[e['report_key']].append(e)
    by_source = defaultdict(list)
    for key, rows in groups.items():
        name = names[key]
        first = rows[0]
        if (name['pride_id'], name['file'], name['sheet'], int(name['entries'])) != (
                pid, first['file'], first['sheet'], len(rows)):
            raise ValueError(f'Stale HDX Data Summary naming data for {key}')
        by_source[first['source']].append(key)
    reports = []
    for source, keys in sorted(by_source.items()):
        blocks = defaultdict(list)
        extra = []
        for key in keys:
            e, n = groups[key][0], names[key]
            if e['report_kind'] != 'column':
                extra.append(key)
                continue
            parent = n['parent_heading']
            # Explicit numbered experiments and Roman-numeral datasets can
            # span several protein columns within a single horizontal block.
            split = parent if re.match(r'^Experiment\s+\d+\b', parent, re.I) or (
                pid == 'PXD044285' and parent in ('I','II','III','IV')) else ''
            blocks[e['report_start'], e['column'], e['scope_id'], e['region'], split].append(key)
        if not blocks:
            blocks[0,0,0,0,''] = []
        for block, members in sorted(blocks.items()):
            ordered = sorted(members, key=lambda k: groups[k][0]['value_column'])
            rows = [e for k in ordered for e in groups[k]]
            # A blank entry stays with its label block. Inter-table material
            # remains available as provenance, never as a measured value.
            for key in extra:
                e = groups[key][0]
                if len(blocks)==1 or e['report_kind']=='preamble' or (
                    e['report_start'],e['column'],e['scope_id'],e['region']) == block[:4]:
                    rows.extend(groups[key])
            if not rows:
                continue
            first = rows[0]
            labels = [names[k] for k in ordered]
            headings = [n['author_heading'] for n in labels if n['author_heading']]
            parent = next((n['parent_heading'] for n in labels if n['parent_heading']), '')
            title = parent or (headings[0] if len(headings)==1 else '')
            if not title:
                title = first['sheet'] if first['sheet']!='unnamed' else first['file']
            short = title
            ref = ''
            m = re.match(r'Table (S\d+-[A-Z])\. .*?HDX-MS data of ([^.]+)', title)
            if m:
                ref, short = m.groups()
            elif re.match(r'^Experiment \d+: ',title):
                short = title.split(': ',1)[1]
            elif re.match(r'^(Data(set)? |Run\d)', title):
                short = title.split('. This data')[0]
            suggestions = {(n.get('suggested_name',''),n.get('suggestion_basis','')) for n in labels}
            if len(suggestions)>1:
                raise ValueError(f'Inconsistent display names for {pid} {block}')
            suggestion, basis = next(iter(suggestions), ('',''))
            original_title = title
            if suggestion:
                title = short = suggestion
            cols = {int(n['value_column']) for n in labels}
            supplement = [r for r in context if r['pride_id']==pid and r['file']==first['file']
                          and r['sheet']==first['sheet'] and cols.intersection(range(int(r['first']),int(r['last'])+1))]
            rid = f"s{source}-r{block[0]}-c{min(cols,default=0)}"
            for e in rows:
                if e['report_kind']=='column':
                    e['display_heading'] = names[e['report_key']]['author_heading']
                e.setdefault('report_ids',[]).append(rid)
            # Do not silently attribute shared cells to the leftmost heading.
            gaps = next((n['extra_headings'] for n in labels if n['extra_headings']), '')
            if gaps:
                headings += re.split(r' \| \[\d+\] ',re.sub(r'^\[\d+\] ','',gaps))
            reports.append(dict(id=rid,ref=ref,title=title,short=short,source=source,
                original_title=original_title,suggestion_basis=basis,
                file=first['inventory_name'],sheet=first['sheet'],headings=headings,
                entries=[e['entry_id'] for e in rows],context=supplement,gaps=bool(gaps),
                legacy=list(dict.fromkeys(e['report_key'] for e in rows))))
    for i, report in enumerate(reports,1):
        report['ref'] = report['ref'] or str(i)
    if len(set(r['id'] for r in reports))!=len(reports) or any(not e.get('report_ids') for e in entries):
        raise ValueError(f'Check report boundaries for {pid}')
    return reports
