# Keep the original BLAST rows for inspection. Only a unique accession can
# be assigned, either by agreement alone or by exact PRIDE taxonomy ID.
assigned_accession <- function(hits) {
  if (!nrow(hits)) return(NA_character_)
  best <- hits[hits$agreement == max(hits$agreement), , drop = FALSE]
  ids <- unique(best$protein_id)
  if (length(ids) == 1L) return(ids)
  matched <- unique(best$protein_id[best$organism_match])
  if (length(matched) == 1L) matched else NA_character_
}

# Metadata support for the assigned accession, independent of BLAST agreement.
confidence_level <- function(hits, accession) {
  if (!nrow(hits)) return("Unidentified")
  if (is.na(accession)) return("Ambiguous")
  hit <- hits[match(accession, hits$protein_id), , drop = FALSE]
  if (hit$organism_match && hit$text_match) return("Full match")
  if (hit$organism_match) return("Partial match (organism)")
  if (hit$text_match) return("Partial match (text)")
  "BLAST only"
}

protein_records <- function(path = "data/identified_proteins.rds") {
  records <- c(readRDS(path), readRDS(file.path(dirname(path), "workbench_reconstructions.rds")))
  stopifnot(length(names(records)) == length(records), !anyDuplicated(names(records)))
  support <- readRDS(file.path(dirname(path), "peptide_support.rds"))
  keep <- vapply(names(records), function(id) {
    r <- records[[id]]
    if (r$source == "deposited") return(TRUE)
    entry <- support[[id]]
    fields <- c("sequence", "source_file", "source_sheet")
    if (is.null(entry) || !identical(entry[fields], r[fields]))
      stop("Missing or outdated peptide counts for ", id, ". Run Rscript setup/peptides.R")
    entry$count >= 2L
  }, logical(1))
  lapply(records[keep], function(x) {
    stopifnot(is.data.frame(x$blast), x$source %in% c("reconstructed", "deposited"),
              grepl("^[A-Z]+$", x$sequence))
    evidence <- x$blast
    if (!is.null(x$blast_source)) {
      parent <- records[[x$blast_source]]
      aa <- strsplit(x$sequence, "")[[1]]
      stopifnot(parent$source=="deposited", parent$pride_id==x$pride_id,
                nchar(parent$sequence)>=length(aa),
                all(aa=="X" | aa==strsplit(parent$sequence,"")[[1]][seq_along(aa)]))
      evidence <- parent$blast
    }
    accession <- assigned_accession(evidence)
    list(accession = accession, confidence = confidence_level(evidence, accession),
         blast_source = if (is.null(x$blast_source)) NA_character_ else x$blast_source, source_files = as.list(x$source_files),
         pride_id = x$pride_id, organisms = x$pride.organism,
         description = x$normalized.project.description,
         source_file = x$source_file, source_sheet = x$source_sheet,
         source = x$source, sequence = x$sequence, blast = x$blast)
  })
}
