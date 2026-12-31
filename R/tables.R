source("R/columns.R")

# A data frame embeds rows in the widget. Named headings bind to JSON fields.
hadexdb_table <- function(x, id = NULL, options = list(), filter = "none", buttons = TRUE,
                          factors = NULL, details = list(), filter_ranges = NULL) {
  embedded <- is.data.frame(x)
  if (!embedded) {
    fields <- names(x)
    stopifnot(length(x) > 0, !is.null(fields), all(nzchar(fields)), !anyDuplicated(fields),
              all(grepl("^[A-Za-z_][A-Za-z0-9_.]*$", fields)))
    options$columns <- lapply(fields, function(key) list(
      data = key, name = key, className = paste0("field-", key), defaultContent = "",
      render = DT::JS(sprintf(
        "function(data,type,row){ return HDX.renderCell('%s','%s',data,type,row); }", id, key))
    ))
    x <- as.data.frame(setNames(rep(list(character()), length(x)), unname(x)), check.names = FALSE)
    # DT builds native slider controls from typed values before JS loads the rows.
    if (length(filter_ranges)) {
      x <- x[c(NA_integer_, NA_integer_), , drop = FALSE]
      for_filter <- intersect(fields, names(filter_ranges))
      x[match(for_filter, fields)] <- filter_ranges[for_filter]
    }
    categorical <- fields %in% factors
    x[categorical] <- lapply(x[categorical], factor)
  }
  if (embedded && !is.null(id)) {
    options$columnDefs <- c(options$columnDefs, list(list(
      targets = "_all", render = DT::JS("function(data,type){return type === 'display' ? HDX.escape(data) : data;}"))))
  }
  if (!is.null(id)) {
    layouts <- jsonlite::toJSON(lapply(details, as.list), auto_unbox = TRUE)
    options$initComplete <- DT::JS(sprintf(
      "function(){ HDX.initTable('%s', this.api(), %s); }", id, layouts))
  }
  if (buttons) {
    if (is.null(options$dom)) options$dom <- "Blfrtip"
    export <- list(orthogonal = "export", columns = if (isTRUE(id %in% c("files", "worksheets", "data-tables"))) "_all" else ":visible", trim = FALSE,
                   stripHtml = FALSE, stripNewlines = FALSE)
    options$buttons <- list(
      list(extend = "copyHtml5", text = "Copy", exportOptions = export),
      list(extend = "csvHtml5", text = "Export CSV", filename = paste0("HaDeXDB-", id), exportOptions = export))
  }
  widget <- DT::datatable(x, rownames = FALSE, selection = "none", style = "bootstrap5",
                class = "stripe hover wrap hadexdb-datatable", filter = filter,
                elementId = if (!is.null(id)) paste0(id, "-table"),
                escape = is.null(id), # JSON fields are escaped in HDX.renderCell.
                extensions = if (buttons) "Buttons" else character(),
                lazyRender = FALSE, options = options)
  if (!embedded && length(filter_ranges)) widget$x$data <- x[0, , drop = FALSE]
  widget
}
