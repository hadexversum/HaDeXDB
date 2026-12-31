hdx_summary_data <- function(records = hdx_records()) {
  reports <- unlist(records, recursive = FALSE, use.names = FALSE)
  keys <- vapply(reports, function(report) {
    paste(report$values$pride_id[1], report$id, sep = "/")
  }, character(1))
  values <- setNames(lapply(reports, `[[`, "values"), keys)

  rows <- lapply(keys, function(key) {
    x <- values[[key]]
    data.frame(row = x$row, label = x$label, category = x$category,
               values = x$value, .key = key)
  })

  exports <- lapply(values, function(x) {
    csv <- x[names(summary_csv_columns)]
    names(csv) <- unname(summary_csv_columns)
    paste(capture.output(write.csv(csv, row.names = FALSE)), collapse = "\r\n")
  })

  list(rows = do.call(rbind, setNames(rows, keys)), exports = exports)
}
