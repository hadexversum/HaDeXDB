# The array order is shared by search links, coverage lanes and retention rates.
peptide_index <- function(support = readRDS("data/peptide_support.rds")) {
  eligible <- Filter(function(x) x$count >= 2L, support)
  lapply(eligible, function(x) {
    d <- x$peptides
    if (is.null(d) || !all(lengths(d) == x$count))
      stop("Missing peptide coordinates. Run Rscript setup/peptides.R")
    stopifnot(all(d$starts >= 1L), all(d$lanes >= 1L),
              max(d$starts + nchar(d$sequences) - 1L) == nchar(x$sequence))
    d
  })
}

write_index <- function(value, path) {
  content <- jsonlite::toJSON(value, auto_unbox = TRUE, digits = NA)
  if (!file.exists(path) || !identical(readLines(path), as.character(content)))
    writeLines(content, path)
}

if (sys.nframe() == 0L) write_index(peptide_index(), "data/peptides.json")
