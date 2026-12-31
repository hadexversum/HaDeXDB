source("setup/alignments.R")
records <- assigned_records()
refs <- readRDS(reference_path)
pairs <- readRDS(alignment_path)
views <- jsonlite::read_json("data/alignments.json")
stopifnot(setequal(names(records), names(pairs)), setequal(names(refs), names(views)))
ids <- unlist(lapply(views, function(view) {
  ref <- refs[[view$accession]]
  stopifnot(gsub("-", "", view$reference) == ref$sequence, view$version == ref$version)
  vapply(view$rows, function(row) {
    id <- row$id
    pair <- pairs[[id]]
    raw <- records[[id]]$sequence
    stopifnot(records[[id]]$accession == view$accession,
              pair$version == view$version, pair$accession == view$accession,
              nchar(row$sequence) == nchar(view$reference),
              gsub("-", "", row$sequence) == gsub("^X+|X+$", "", raw),
              row$start == pair$query_start,
              substr(raw, row$start, pair$query_end) == gsub("-", "", pair$query),
              substr(ref$sequence, pair$first, pair$last) == gsub("-", "", pair$reference))
    # Removing padding and reference flanks must recover the independent fit.
    target <- strsplit(view$reference, "", fixed = TRUE)[[1]]
    query <- strsplit(row$sequence, "", fixed = TRUE)[[1]]
    ref_pos <- cumsum(target != "-")
    keep <- (query != "-") | (target != "-" & ref_pos >= pair$first & ref_pos <= pair$last)
    stopifnot(paste0(target[keep], collapse = "") == pair$reference,
              paste0(query[keep], collapse = "") == pair$query)
    id
  }, character(1))
}), use.names = FALSE)
stopifnot(!anyDuplicated(ids), setequal(ids, names(records)))
message(length(ids), " independent alignments verified for ", length(refs), " references")
