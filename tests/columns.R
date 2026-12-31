source("R/project_registry.R")
widgets <- list(sequences = sequence_columns, associated = associated_columns, proteins = protein_columns, blast = blast_columns, projects = project_columns, laboratories = laboratory_columns, files = file_columns, worksheets = worksheet_columns, "data-tables" = worksheet_columns,
                "search-projects" = search_project_columns, "search-entries" = search_entry_columns)

check_widget <- function(id) {
  fields <- widgets[[id]]
  variants <- list(fields, rev(fields), fields[-1], tail(fields, 1))
  lapply(variants[lengths(variants) > 0], function(x) {
    x[] <- paste("Renamed", seq_along(x))
    w <- hadexdb_table(x, id, factors = c("lab", "pi"))
    stopifnot(identical(names(w$x$data), unname(x)),
              identical(vapply(w$x$options$columns, function(col) col$data, ""), names(x)),
              identical(unname(vapply(w$x$data, is.factor, logical(1))), names(x) %in% c("lab", "pi")))
  })
}
invisible(lapply(names(widgets), check_widget))
message("R field names survive renamed, reordered and removed columns.")

# A one-column detail table must still serialize as a named object, not a string.
layouts <- list(summary_value_columns, source_columns, evidence_columns, summary_csv_columns)
invisible(lapply(layouts, function(layout) {
  one <- tail(layout, 1)
  w <- hadexdb_table(file_columns, "files", details = list(test = one))
  json <- jsonlite::toJSON(list(test = as.list(one)), auto_unbox = TRUE)
  stopifnot(grepl(json, w$x$options$initComplete, fixed = TRUE))
}))

# Column positions shift when the lab heading is outside the registry.
invisible(lapply(c(TRUE, FALSE), function(show_lab) {
  widget <- project_registry(show_lab)
  fields <- names(project_columns)
  if (!show_lab) fields <- setdiff(fields, "lab_head")
  definitions <- widget$x$options$columnDefs
  typed_fields <- function(type) {
    matches <- Filter(function(def) identical(def$type, type), definitions)
    fields[matches[[1]]$targets + 1L]
  }
  stopifnot(identical(names(widget$x$data), unname(project_columns[fields])),
            setequal(typed_fields("date"), c("p_date", "s_date")),
            setequal(typed_fields("num"), c("file_count", "content_entry_count", "reconstructed_count", "full_match_protein_count", "report_count", "data_table_count")))
}))
message("Both project registries use the correct date and count columns.")

invisible(lapply(c(TRUE, FALSE), function(show_lab) {
  widget <- project_registry(show_lab)
  filters <- widget$x$filterHTML
  stopifnot(nrow(widget$x$data) == 0L,
            length(gregexpr('data-type="integer"', filters, fixed = TRUE)[[1]]) == 6L,
            length(gregexpr('data-type="date"', filters, fixed = TRUE)[[1]]) == 2L,
            "nouislider" %in% vapply(widget$dependencies, function(dep) dep$name, ""))
}))
