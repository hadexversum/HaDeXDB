# Run from the atlas root with Rscript setup/peptides.R
# PRIDE_ROOT and SPLITTER_ROOT can point to other local checkouts.
source("R/coverage.R")
root <- path.expand(Sys.getenv("PRIDE_ROOT", "~/Library/CloudStorage/Dropbox/pride"))
stopifnot(dir.exists(root))
source("R/hamuro_tables.R")
source("setup/peptide_index.R")
tables <- hamuro_tables()
source("setup/workbench.R")

# Match the header aliases and coordinate checks used by download-pride/guess_protein.R.
read_peptides <- function(path, sheet) {
  x <- if (is.na(sheet)) {
    data.table::fread(path, header = FALSE, fill = TRUE, colClasses = "character",
                      data.table = FALSE, showProgress = FALSE)
  } else {
    readxl::read_excel(path, sheet = sheet, col_names = FALSE, col_types = "text",
                       .name_repair = "minimal", progress = FALSE)
  }
  h <- as.matrix(head(x, 60))
  h[] <- tolower(trimws(iconv(h, "UTF-8", "UTF-8", sub = "?")))
  h[h %in% "s"] <- "start"
  h[h %in% "e"] <- "end"
  h[h %in% c("peptide sequence", "peptide")] <- "sequence"
  row <- which(apply(h, 1, function(v) all(c("start","end","sequence") %in% v)))[1]
  if (is.na(row)) stop("Missing peptide header")
  h <- h[row, ]
  protein <- na.omit(match(c("protein","protein name","protein state","state"), h))[1]
  d <- data.frame(Protein = if (is.na(protein)) basename(path) else x[[protein]],
                  Start = suppressWarnings(as.numeric(x[[match("start", h)]])),
                  End = suppressWarnings(as.numeric(x[[match("end", h)]])),
                  Sequence = trimws(iconv(x[[match("sequence", h)]], "UTF-8", "UTF-8", sub = "?")))
  d <- unique(subset(d, Start >= 1 & Start == floor(Start) & End - Start + 1 == nchar(Sequence) &
                        grepl("^[ACDEFGHIKLMNPQRSTVWYBXZJUO]+$", Sequence)))
  d$Protein[is.na(d$Protein) | d$Protein == ""] <- basename(path)
  d <- d[!grepl("^(RANDOM|DECOY|REV_)", d$Protein, ignore.case = TRUE), ]
  split(d, d$Protein)
}

# Fill gaps and conflicting overlaps with X as in the original reconstruction.
reconstruct <- function(d) {
  pos <- sequence(nchar(d$Sequence), from = d$Start)
  aa <- unlist(strsplit(d$Sequence, "", fixed = TRUE))
  result <- rep("X", max(pos))
  result[pos] <- aa
  result[pos[result[pos] != aa]] <- "X"
  paste0(result, collapse = "")
}

calculate <- function(r, groups, sequences) {
  hits <- which(sequences == r$sequence)
  if (!length(hits)) stop("No matching peptide group")
  peptides <- lapply(groups[hits], function(d) {
    d <- d[order(d$Start, d$End, d$Sequence), c("Start","End","Sequence")]
    rownames(d) <- NULL
    d
  })
  if (length(unique(peptides)) != 1L) stop("Multiple matching groups with different peptide sets")
  d <- peptides[[1]]
  if (nrow(d) < 2L) return(list(peptides = d))
  list(protein = names(groups)[hits], peptides = d)
}

original <- readRDS("data/identified_proteins.rds")
workbench <- workbench_records(original, root)
records <- Filter(function(r) r$source == "reconstructed", c(original, workbench))
source_key <- vapply(records, function(r) paste(r$pride_id,r$source_file,r$source_sheet,sep="\t"), "")
sources <- split(names(records), source_key)
process_source <- function(ids) {
  r <- records[[ids[1]]]
  tryCatch({
    groups <- read_peptides(file.path(root, r$pride_id, r$source_file), r$source_sheet)
    sequences <- vapply(groups, reconstruct, "")
    lapply(setNames(ids,ids), function(id) tryCatch(calculate(records[[id]], groups, sequences),
      error = function(e) list(error = conditionMessage(e))))
  }, error = function(e) setNames(rep(list(list(error = conditionMessage(e))),length(ids)),ids))
}
results <- do.call(c, unname(lapply(sources, process_source)))
stopifnot(setequal(names(results), names(records)))
errors <- vapply(results, function(x) if (is.null(x$error)) "OK" else x$error, "")
print(table(errors))
if (any(errors != "OK")) {
  print(errors[errors != "OK"])
  stop("Could not verify peptide counts. Previous outputs retained.")
}
# Older BLAST batches contain single-peptide records. Preserve the original
# query IDs while keeping those records out of every downstream view.
support <- lapply(names(results), function(id) {
  r <- records[[id]][c("sequence", "source_file", "source_sheet")]
  r$count <- nrow(results[[id]]$peptides)
  r
})
names(support) <- names(results)
keep <- vapply(support, function(x) x$count >= 2L, logical(1))
message("Retaining ", sum(keep), " reconstructions. Excluding ", sum(!keep), " single-peptide records.")
support[keep] <- lapply(names(support)[keep], function(id) {
  item <- support[[id]]
  d <- coverage_peptides(results[[id]]$peptides, id)
  item$protein <- results[[id]]$protein
  item$peptides <- list(starts = d$Start, sequences = d$Sequence, lanes = d$Lane)
  item
})
index <- peptide_index(support)
saveRDS(workbench, "data/workbench_reconstructions.rds")
saveRDS(support, "data/peptide_support.rds")
write_index(index, "data/peptides.json")
write_index(tables, "data/hamuro_tables.json")
