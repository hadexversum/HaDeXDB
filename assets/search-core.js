(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.HDXSearch = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const norm = value => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  function flagged(entry, review) {
    return !review || (review === 'flagged' ? entry.needs_review : !entry.needs_review);
  }
  function conditionMatches(entries, condition) {
    const candidates = entries.filter(e => !condition.parameter || e.parameter === condition.parameter);
    const needle = norm(condition.value);
    return candidates.filter(e => {
      switch (condition.operator) {
        case 'extracted': return true;
        case 'has_value': return e.has_substantive_value;
        case 'equals': return norm(e.value) === needle;
        default: return norm(e.value).includes(needle);
      }
    });
  }
  function search(projects, byProject, options = {}) {
    const tokens = norm(options.query).split(' ').filter(Boolean);
    const conditions = (options.conditions || []).filter(c =>
      ['extracted', 'has_value'].includes(c.operator) || norm(c.value));
    const results = [];
    for (const [pid, project] of Object.entries(projects)) {
      if (options.pi && !project.pis.includes(options.pi)) continue;
      const entries = (byProject[pid] || []).filter(e => flagged(e, options.review));
      if (!entries.length) continue;
      const projectText = norm([pid, ...project.titles, ...project.pis, ...project.labs].join(' '));
      const base = tokens.length ? entries.filter(e => {
        const text = projectText + ' ' + norm([e.parameter, e.standard_name, e.label, e.value, e.display_heading ?? e.experiment_candidate, e.file, e.sheet].join(' '));
        return tokens.every(token => text.includes(token));
      }) : entries;
      if (!base.length) continue;
      const matchedConditions = conditions.map(c => conditionMatches(entries, c));
      if (matchedConditions.some(matches => matches.length === 0)) continue;
      const evidence = new Map();
      if (tokens.length || !conditions.length) base.forEach(e => evidence.set(e.entry_id, e));
      matchedConditions.flat().forEach(e => evidence.set(e.entry_id, e));
      results.push({ project, entries: Array.from(evidence.values()) });
    }
    return results;
  }
  return { norm, flagged, conditionMatches, search };
});
