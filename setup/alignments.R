# Run from the Quarto project root with Rscript setup/alignments.R.
source("R/proteins.R")
.libPaths(c("setup/.library", .libPaths()))
reference_path <- "data/uniprot_sequences.rds"
alignment_path <- "data/sequence_alignments.rds"

fetch_references <- function(ids) {
  stopifnot(all(grepl("^[A-Z0-9]+$", ids)))
  query <- paste0("accession:", ids, collapse = " OR ")
  response <- httr2::request("https://rest.uniprot.org/uniprotkb/search") |>
    httr2::req_url_query(query = query, format = "fasta", size = 500) |>
    httr2::req_retry(max_tries = 4) |>
    httr2::req_timeout(60) |>
    httr2::req_perform()
  lines <- strsplit(httr2::resp_body_string(response), "\r?\n")[[1]]
  entries <- split(lines, cumsum(startsWith(lines, ">")))
  records <- lapply(entries, function(entry) {
    header <- entry[1]
    stopifnot(startsWith(header, ">"), grepl(" SV=[0-9]+", header))
    list(accession = strsplit(header, "|", fixed = TRUE)[[1]][2],
         version = as.integer(sub(".* SV=([0-9]+).*", "\\1", header)),
         retrieved = as.character(Sys.Date()), header = header,
         sequence = paste(entry[-1], collapse = ""))
  })
  names(records) <- vapply(records, `[[`, "", "accession")
  records
}

references_for <- function(ids, refresh = FALSE) {
  cache <- if (!refresh && file.exists(reference_path)) readRDS(reference_path) else list()
  missing <- setdiff(ids, names(cache))
  if (length(missing)) {
    message("Requesting ", length(missing), " UniProt references")
    batches <- split(missing, ceiling(seq_along(missing)/40))
    fetched <- do.call(c, unname(lapply(batches, fetch_references)))
    cache <- c(cache, fetched[intersect(missing, names(fetched))])
  }
  missing <- setdiff(ids, names(cache))
  if (length(missing)) stop("Missing UniProt accessions: ", paste(missing, collapse = ", "))
  refs <- cache[ids]
  stopifnot(all(vapply(refs, function(r) grepl("^[A-Z]+$", r$sequence), logical(1))))
  saveRDS(refs, reference_path)
  refs
}

assigned_records <- function() Filter(function(r) !is.na(r$accession), protein_records())

# Use the same terminal-X convention as the upstream BLAST query. Retain
# the offset so the first observed residue keeps its original record number.
align_record <- function(record, ref, matrix) {
  raw <- record$sequence
  query <- gsub("^X+|X+$", "", raw)
  offset <- nchar(raw) - nchar(sub("^X+", "", raw))
  stopifnot(nzchar(query))
  fit <- pwalign::pairwiseAlignment(query, ref$sequence, type = "global-local",
                                   substitutionMatrix = matrix, gapOpening = 10, gapExtension = 1)
  subject <- pwalign::subject(fit)
  first <- as.integer(BiocGenerics::start(subject))
  last <- as.integer(BiocGenerics::end(subject))
  target <- as.character(pwalign::alignedSubject(fit))
  aligned <- as.character(pwalign::alignedPattern(fit))
  stopifnot(nchar(target) == nchar(aligned), gsub("-", "", aligned) == query,
            gsub("-", "", target) == substr(ref$sequence, first, last))
  list(accession = ref$accession, version = ref$version, first = first, last = last,
       query_start = offset + 1L, query_end = offset + nchar(query),
       reference = target, query = aligned)
}

# Reserve insertion columns after each reference position. These columns
# are padding for display only. They never influence another pairwise fit.
project_rows <- function(ref, pairs) {
  residues <- strsplit(ref$sequence, "", fixed = TRUE)[[1]]
  slots <- lapply(pairs, function(pair) {
    gap <- strsplit(pair$reference, "", fixed = TRUE)[[1]] == "-"
    anchor <- pair$first - 1L + cumsum(!gap)
    list(anchor = anchor, offset = seq_along(gap) - cummax(seq_along(gap) * !gap),
         sizes = tabulate(anchor[gap] + 1L, nbins = length(residues) + 1L))
  })
  widths <- Reduce(pmax, lapply(slots, `[[`, "sizes"))
  positions <- seq_along(residues) + cumsum(widths)[seq_along(residues)]
  empty <- rep("-", length(residues) + sum(widths))
  target <- empty
  target[positions] <- residues
  rows <- lapply(names(pairs), function(id) {
    pair <- pairs[[id]]
    col <- c(0L, positions)[slots[[id]]$anchor + 1L] + slots[[id]]$offset
    stopifnot(all(diff(col) > 0), identical(target[col], strsplit(pair$reference, "", fixed = TRUE)[[1]]))
    row <- empty
    row[col] <- strsplit(pair$query, "", fixed = TRUE)[[1]]
    list(id = id, start = pair$query_start, sequence = paste0(row, collapse = ""))
  })
  list(accession = ref$accession, version = ref$version, retrieved = ref$retrieved,
       reference = paste0(target, collapse = ""), rows = rows)
}

build_alignments <- function(refresh = FALSE) {
  if (!requireNamespace("pwalign", quietly = TRUE))
    stop("Install pwalign with BiocManager::install('pwalign') before running setup.")
  records <- assigned_records()
  groups <- split(records, vapply(records, `[[`, "", "accession"))
  refs <- references_for(names(groups), refresh)
  utils::data("BLOSUM62", package = "pwalign", envir = environment())
  BLOSUM62["X", ] <- BLOSUM62[, "X"] <- 0
  message("Aligning ", length(records), " records to ", length(refs), " references")
  pairs <- lapply(records, function(r) align_record(r, refs[[r$accession]], BLOSUM62))
  views <- setNames(lapply(names(groups), function(id) {
    project_rows(refs[[id]], pairs[names(groups[[id]])])
  }), names(groups))
  saveRDS(pairs, alignment_path)
  jsonlite::write_json(views, "data/alignments.json", auto_unbox = TRUE)
  message("Wrote ", reference_path, ", ", alignment_path, " and data/alignments.json")
}

if (sys.nframe() == 0L) build_alignments("--refresh" %in% commandArgs(trailingOnly = TRUE))
