# Use HaDeX2's unweighted coverage layout. Attach each lane to its original
# peptide so the browser uses exactly the same rows as the retention heatmap.
coverage_peptides <- function(d, id) {
  stopifnot(nrow(d) >= 2L)
  dat <- d[c("Start", "End", "Sequence")]
  dat$Protein <- id
  layout <- HaDeX2::plot_coverage_heatmap(dat, protein = id, interactive = FALSE)$data
  key <- function(x) paste(x$Start, x$End, x$Sequence, sep = ":")
  idx <- match(key(d), key(layout))
  stopifnot(nrow(layout) == nrow(d), !anyNA(idx), !anyDuplicated(idx))
  d$Lane <- as.integer(layout$ID[idx])
  stopifnot(all(d$Lane >= 1L))
  d
}
