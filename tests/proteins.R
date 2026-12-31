original <- c(readRDS("data/identified_proteins.rds"), readRDS("data/workbench_reconstructions.rds"))
support <- readRDS("data/peptide_support.rds")
excluded <- names(Filter(function(x) x$count < 2L, support))
stopifnot(all(vapply(original[excluded], function(x) x$source == "reconstructed", logical(1))))
original <- original[!names(original) %in% excluded]
rendered <- jsonlite::read_json("docs/data/proteins.json")
stopifnot(identical(names(original), names(rendered)))
invisible(lapply(names(original), function(id) {
  x <- original[[id]]
  r <- rendered[[id]]
  stopifnot(identical(x$sequence, r$sequence), identical(x$source_file, r$source_file),
            identical(x$source, r$source), identical(x$pride_id, r$pride_id),
            nrow(x$blast) == length(r$blast))
  invisible(lapply(seq_len(nrow(x$blast)), function(i) {
    invisible(lapply(names(x$blast), function(field) {
      value <- x$blast[[field]][i]
      hit <- r$blast[[i]][[field]]
      if (is.na(value)) stopifnot(is.null(hit)) else stopifnot(isTRUE(all.equal(value, hit)))
    }))
  }))
}))
message("Sequences and every BLAST field match the RDS.")
