# Export splitteR's lookup data once, independently of the peptide collection.
hamuro_tables <- function(checkout = Sys.getenv("SPLITTER_ROOT", "../splitteR")) {
  path <- file.path(checkout, "data/hrates.rda")
  env <- new.env(parent = emptyenv())
  if (file.exists(path)) {
    load(path, envir = env)
  } else {
    utils::data("hrates", package = "splitteR", envir = env)
  }
  tables <- list(n = env$rate_n, m = env$rate_m, c = env$rate_c)
  lapply(tables, function(x) {
    stopifnot(identical(dim(x), c(20L, 19L)), !anyNA(x))
    # Preserve the residue keys on both axes instead of relying on sort order.
    setNames(lapply(seq_len(nrow(x)), function(i) as.list(x[i, , drop = FALSE])), rownames(x))
  })
}
