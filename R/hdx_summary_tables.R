source("R/hdx_rds.R")
# Prepare data only. The shared hadexdb_table() function renders the widget.
hdx_summary_rows <- function(project = NULL, records = hdx_records()) {
  if (!is.null(project)) {
    if (!project %in% names(records)) return(hdx_summary_rows(records = list()))
    records <- records[project]
  }
  pid <- rep(as.character(names(records)), lengths(records))
  tables <- unname(do.call(c, records))
  field <- function(name) vapply(tables, function(x) x[[name]], character(1))
  # Keep the link key with each row, independent of the visible columns.
  key <- if (length(pid)) paste(pid, field("id"), sep = "/") else character()
  data.frame(
    Project = structure(pid, role = "project"),
    Experiment = structure(field("title"), role = "link"),
    File = field("file"),
    Sheet = ifelse(field("sheet") == "unnamed", "-", field("sheet")),
    Open = structure(rep("Open →", length(pid)), role = "open"),
    row.names = key, check.names = FALSE
  )
}
