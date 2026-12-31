source("R/tables.R")
source("R/hdx_summary_tables.R")
records <- hdx_records()
projects <- c("PXD011914", "PXD013841", "PXD058390", "PXD019367", "PXD004630")
invisible(lapply(projects, function(id) {
  x <- hdx_summary_rows(id, records)
  stopifnot(nrow(x) == length(records[[id]]), inherits(hadexdb_table(x), "datatables"))
}))
x <- hdx_summary_rows(records = records)
stopifnot(nrow(x) == sum(lengths(records)), !anyDuplicated(rownames(x)))
message("HDX Data Summary rows and shared table checks passed.")
# The widget must still link the same records after editing display columns.
expected <- unlist(lapply(names(records), function(pid) {
  vapply(records[[pid]], function(t) paste(pid, t$id, sep = "/"), character(1))
}), use.names = FALSE)
stopifnot(identical(rownames(x), expected))
chunk <- readLines("table1.qmd")
start <- grep("^rows <- hdx_summary_rows", chunk)
code <- parse(text = chunk[(start + 1L):(min(which(chunk == "```" & seq_along(chunk) > start)) - 1L)])
links <- which(vapply(x, function(col) identical(attr(col, "role"), "link"), logical(1)))
variants <- list(seq_along(x), rev(seq_along(x)), links)
invisible(lapply(variants, function(cols) {
  rows <- x[seq_len(5), cols, drop = FALSE]
  names(rows) <- paste("Test", seq_along(rows))
  widget <- eval(code)
  stopifnot(identical(widget$x$data$.key, expected[1:5]))
  targets <- lapply(widget$x$options$columnDefs, `[[`, "targets")
  stopifnot(all(unlist(Filter(is.numeric, targets)) < ncol(widget$x$data)))
}))

source("R/hdx_summary_values.R")
d <- hdx_summary_data(records)
stopifnot(identical(unique(d$rows$.key), expected), identical(names(d$exports), expected))
stopifnot(identical(cell_address(c(1,2,3), c(26,27,703)), c("Z1","AA2","AAA3")))
raw <- readRDS("data/hdx_summary_tables.rds")
blocks <- do.call(c, do.call(c, Filter(Negate(is.null), raw)))
stopifnot(sum(lengths(blocks)) == nrow(hdx_summary_rows(records=records)))
pid <- vapply(blocks, function(block) block[[1]]$pride_id, character(1))
block_no <- ave(seq_along(blocks), pid, FUN = seq_along)

check_block <- function(i) {
  block <- blocks[[i]]
  lapply(seq_along(block), function(j) {
    e <- block[[j]]
    key <- paste0(e$pride_id, "/t", block_no[i], "-e", j)
    name <- e$putative.heading
    if (is.na(name) || !nzchar(trimws(name))) name <- e$default.name
    stopifnot(identical(x[key, "Experiment"], name),
              identical(x[key, "File"], basename(e$source_file)),
              identical(x[key, "Sheet"], if (is.na(e$source_sheet)) "-" else e$source_sheet))
    visible <- d$rows[d$rows$.key == key, ]
    csv <- read.csv(text=d$exports[[key]], check.names=FALSE, colClasses="character", na.strings=NULL)
    names(csv) <- names(summary_csv_columns)
    expected <- e$summary.table
    value <- as.character(expected[[3]])
    value[is.na(value)] <- ""
    pos <- e$summary.table.ids
    stopifnot(identical(visible$values, value), identical(visible$label, expected$label),
              identical(visible$category, expected$general.class),
              identical(csv$value, value), identical(csv$category, expected$general.class),
              identical(csv$source_value, cell_address(pos$row, pos$value_col)),
              identical(unique(csv$heading), name), identical(unique(csv$title), name))
  })
}
invisible(lapply(seq_along(blocks), check_block))
message("Every RDS condition has its own matching page and CSV.")
