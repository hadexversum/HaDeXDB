source("R/tables.R")

# Each page uses the same project widget, with the lab supplied by the page
# heading when browsing a single laboratory.
project_registry <- function(show_lab = TRUE) {
  columns <- project_columns
  if (!show_lab) columns <- columns[names(columns) != "lab_head"]
  projects <- jsonlite::read_json("data/projects.json")
  counts <- c("file_count", "content_entry_count", "reconstructed_count", "full_match_protein_count", "report_count", "data_table_count")
  dates <- c("s_date", "p_date")
  ranges <- c(
    setNames(lapply(counts, function(key) {
      range(vapply(projects, `[[`, integer(1), key))
    }), counts),
    setNames(lapply(dates, function(key) {
      values <- vapply(projects, function(p) p$curated_records[[1]][[key]], character(1))
      range(as.Date(values))
    }), dates)
  )
  positions <- function(fields) which(names(columns) %in% fields) - 1L
  definitions <- list(
    list(targets = positions(counts), type = "num",
         orderable = TRUE, className = "dt-right"),
    list(targets = positions(dates), type = "date", orderable = TRUE)
  )
  hadexdb_table(columns, "projects", filter = "top", filter_ranges = ranges,
                options = list(pageLength = 10, columnDefs = definitions))
}

registry_filters <- function() {
  tags <- htmltools::tags
  date_range <- function(field) {
    label <- project_columns[[field]]
    tags$fieldset(
      tags$legend(label),
      lapply(c("from", "to"), function(bound) {
        tags$label(if (bound == "from") "From" else "To",
                   tags$input(type = "date", id = paste(field, bound, sep = "-"),
                              `aria-label` = paste(label, bound)))
      })
    )
  }
  tags$div(class = "registry-filters",
    tags$div(class = "filter-panel",
      tags$label("Filter by HDX Data Summaries",
        tags$select(id = "availability-filter",
          tags$option(value = "", "No filter"),
          tags$option(value = "yes", "At least one summary"),
          tags$option(value = "no", "No summaries"))),
      tags$button(id = "toggle-dates", type = "button", class = "btn btn-outline-secondary",
                  `aria-expanded` = "false", `aria-controls` = "date-ranges", "Date filters"),
      tags$button(id = "reset-filters", class = "btn btn-outline-secondary",
                  type = "button", "Reset filters")),
    tags$div(id = "date-ranges", hidden = NA,
      lapply(c("s_date", "p_date"), date_range),
      tags$p(id = "date-error", role = "alert", hidden = NA))
  )
}
