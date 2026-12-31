# The file, worksheet, table and condition boundaries come directly from the RDS.
cell_address <- function(row, col) {
  stopifnot(all(row > 0), all(col > 0))
  letters <- rep("", length(col))
  while (any(col > 0)) {
    i <- col > 0
    letters[i] <- paste0(LETTERS[(col[i] - 1) %% 26 + 1], letters[i])
    col[i] <- (col[i] - 1) %/% 26
  }
  paste0(letters, row)
}

hdx_block <- function(block, block_no) {
  first <- block[[1]]
  filename <- basename(first$source_file)
  sheet <- if (is.na(first$source_sheet)) "unnamed" else first$source_sheet
  block_id <- paste0("t", block_no)

  lapply(seq_along(block), function(i) {
    experiment <- block[[i]]
    x <- experiment$summary.table
    ids <- experiment$summary.table.ids
    stopifnot(identical(experiment$pride_id, first$pride_id),
              identical(experiment$source_file, first$source_file),
              identical(experiment$source_sheet, first$source_sheet),
              ncol(x) == 3L, nrow(x) == nrow(ids), nrow(x) > 0,
              !anyDuplicated(ids$row))

    heading <- experiment$putative.heading
    if (is.na(heading) || !nzchar(trimws(heading))) heading <- experiment$default.name

    values <- data.frame(row = ids$row, value_column = ids$value_col,
                         label = x$label, category = x$general.class,
                         value = as.character(x[[3]]), heading = heading,
                         source_label = cell_address(ids$row, ids$label_col),
                         source_value = cell_address(ids$row, ids$value_col),
                         pride_id = experiment$pride_id, file = filename,
                         sheet = sheet, title = heading)
    values[is.na(values)] <- ""

    list(id = paste0(block_id, "-e", i), title = heading,
         first_cell = values$source_value[1], block = block_id,
         file = filename, sheet = sheet, headings = I(heading), values = values)
  })
}

hdx_records <- function(path = "data/hdx_summary_tables.rds") {
  files <- readRDS(path)
  sheets <- unlist(files, recursive = FALSE, use.names = FALSE)
  blocks <- unlist(sheets, recursive = FALSE, use.names = FALSE)
  blocks <- blocks[lengths(blocks) > 0]
  project <- vapply(blocks, function(block) block[[1]]$pride_id, character(1))

  # Keep the RDS order within each project so existing links still resolve.
  lapply(split(blocks, project), function(tables) {
    experiments <- lapply(seq_along(tables), function(i) hdx_block(tables[[i]], i))
    do.call(c, experiments)
  })
}
