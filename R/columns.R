# Left = record field, right = displayed heading. Move, remove or add lines freely.
# The HDX Data Summary index uses the data frame in R/hdx_summary_tables.R.
project_columns <- c(
  pride_id = "PRIDE ID",
  title = "Project title",
  lab_head = "Lab head and affiliation",
  p_date = "PRIDE publication date",
  file_count = "Files",
  content_entry_count = "Content entries",
  reconstructed_count = "Reconstructed sequences",
  full_match_protein_count = "Fully matched proteins",
  report_count = "HDX Data Summaries",
  data_table_count = "HDX Data Tables",
  doi = "Publication DOI",
  s_date = "Submission date"
)

laboratory_columns <- c(
  pi = "Lab head",
  lab = "Affiliation",
  project_count = "Projects"
)

file_columns <- c(
  pride_id = "PRIDE ID",
  name = "Filename",
  extension = "Extension",
  classification = "Classification by extension",
  manual_classification = "Content classification",
  report_count = "HDX Data Summaries"
)

worksheet_columns <- c(
  pride_id = "PRIDE ID",
  name = "Filename",
  sheet = "Sheet",
  manual_classification = "Content classification"
)

search_project_columns <- c(
  pride_id = "PRIDE ID",
  title = "Project title",
  pi = "Principal investigator(s)",
  parameters = "Matching parameters",
  matches = "Matching entries",
  evidence = "Evidence"
)

search_entry_columns <- c(
  pride_id = "PRIDE ID",
  standard_name = "Parameter",
  value = "Reported value",
  heading = "Candidate column heading",
  source = "Source"
)

evidence_columns <- c(
  standard_name = "Parameter",
  value = "Reported value",
  heading = "Candidate heading",
  source = "Source"
)

summary_value_columns <- c(
  label = "Original row label",
  category = "HDX Data Summary category",
  values = "Value"
)

source_columns <- c(
  label = "Original row label",
  source_label = "Label cell",
  source_value = "Value cell",
  value = "Extracted cell"
)

# The detailed export keeps one row per value, including original provenance.
summary_csv_columns <- c(
  pride_id = "Project", title = "HDX Data Summary", file = "Source file",
  sheet = "Sheet", label = "Original row label", category = "HDX Data Summary category",
  heading = "Protein or condition", value = "Value",
  source_label = "Label cell", source_value = "Value cell"
)

download_columns <- c(file = "File", contents = "Contents")

sequence_columns <- c(
  pride_id = "PRIDE project", id = "Sequence record", source = "Origin",
  length = "Length (aa)", assignment = "Putative protein",
  pride_organism = "PRIDE organism", organism = "UniProt organism",
  agreement = "Agreement", confidence = "Confidence level"
)

protein_columns <- c(
  protein_id = "UniProt accession", protein_name = "Protein name",
  organism = "UniProt organism", projects = "Projects", sequences = "Sequences"
)

associated_columns <- c(
  sequence_columns[c("pride_id", "id", "source", "length", "agreement", "confidence")],
  method = "Assignment", open = "Open"
)

blast_columns <- c(
  protein_name = "Candidate", protein_id = "UniProt", organism = "Organism",
  protein_length = "Length", identity = "Identity", coverage = "Coverage",
  agreement = "Agreement", evalue = "E-value", bit_score = "Bit score",
  organism_match = "Taxonomy ID match", text_match = "Text match"
)

peptide_columns <- c(
  pride_id = "PRIDE ID", assignment = "Putative protein",
  id = "Sequence record", match = "Match type", peptide = "Reported peptide",
  position = "Match position", open = "Open"
)
