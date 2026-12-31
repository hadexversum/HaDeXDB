// Exercise every residue pair at all three positions against splitteR.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const vm = require('node:vm');
const tables = require('../data/hamuro_tables.json');
const context = {window:{}};
vm.runInNewContext(fs.readFileSync('assets/hamuro.js','utf8'),context);
const rates = s => Array.from(context.hamuroRates(s,tables));
const expected = JSON.parse(execFileSync('Rscript',['--vanilla','-e',`
  aa <- strsplit("ACDEFGHIKLMNPQRSTVWY","")[[1]]
  pairs <- as.vector(outer(aa, aa, paste0))
  cases <- unique(c(pairs, paste0(pairs,"A"), paste0("A",pairs), paste0("A",pairs,"A")))
  path <- Sys.getenv("SPLITTER_ROOT","../splitteR")
  if (file.exists(file.path(path, "R/calculate_hrate.R"))) {
    load(file.path(path,"data/hrates.rda"))
    \`%>%\` <- magrittr::\`%>%\`
    source(file.path(path, "R/calculate_hrate.R"))
  } else {
    utils::data("hrates", package="splitteR")
    get_peptide_hrates <- splitteR::get_peptide_hrates
  }
  cat(jsonlite::toJSON(lapply(setNames(cases,cases), function(s) get_peptide_hrates(s)$h_rate),
                       na="null", digits=NA))
`],{encoding:'utf8'}));
for (const [sequence, values] of Object.entries(expected)) assert.deepEqual(rates(sequence),values,sequence);
assert.deepEqual(rates('AXA'),[null,null,null]);
assert.deepEqual(rates('A'),[null]);
console.log('Verified Hamuro lookup tables and terminal rules against splitteR.');
