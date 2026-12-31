source("R/laboratory_map.R")
source("R/file_inventory.R")

database_statistics <- function() {
  read_data <- function(name) jsonlite::read_json(file.path("data", paste0(name, ".json")))
  counts <- read_data("manifest")$counts
  projects <- read_data("projects")
  labs <- laboratory_locations(projects = projects)
  records <- read_data("proteins")
  peptides <- read_data("peptides")
  alignments <- read_data("alignments")

  counts$laboratories <- length(unique(vapply(projects, `[[`, "", "lab_id")))
  counts$countries <- length(unique(na.omit(labs$country)))
  years <- vapply(projects, function(p) as.integer(substr(p$curated_records[[1]]$p_date, 1, 4)), 0L)
  releases <- table(factor(years, levels = seq(min(years), max(years))))
  formats <- sort(table(content_reviews()$data_table_type), decreasing = TRUE)
  counts$both <- sum(vapply(projects, function(p) p$report_count > 0 && p$data_table_count > 0, TRUE))

  origins <- c("reconstructed", "deposited")
  statuses <- c("Full match", "Partial match (organism)", "Partial match (text)",
                "BLAST only", "Ambiguous", "Unidentified")
  origin <- vapply(records, `[[`, "", "source")
  status <- vapply(records, `[[`, "", "confidence")
  confidence <- table(factor(status, levels = statuses), factor(origin, levels = origins))
  counts$reconstructed <- sum(origin == "reconstructed")
  ids <- vapply(records, `[[`, "", "pride_id")
  counts$sequence_projects <- length(unique(ids))
  counts$reconstruction_projects <- length(unique(ids[origin == "reconstructed"]))
  matched <- vapply(records[status == "Full match"], `[[`, "", "accession")
  counts$full_matches <- length(unique(matched))
  counts$alignments <- sum(vapply(alignments, function(x) length(x$rows), 0L))

  strings <- unlist(lapply(peptides, `[[`, "sequences"), use.names = FALSE)
  counts$peptide_records <- length(strings)
  counts$distinct_peptides <- length(unique(strings))
  # Coverage and retention use the same search index.
  stopifnot(setequal(names(peptides), names(records)[origin == "reconstructed"]))
  counts$maps <- length(peptides)
  stopifnot(sum(releases) == counts$projects, sum(formats) == counts$data_tables,
            sum(confidence) == counts$sequences, all(names(peptides) %in% names(records)))
  list(counts = counts, releases = releases, formats = formats, confidence = confidence)
}

stat_number <- function(n) format(n, big.mark = ",", scientific = FALSE, trim = TRUE)

# Keep Pandoc from adding paragraph wrappers inside the chart grids.
chart_html <- function(chart) {
  knitr::asis_output(paste("
```{=html}", as.character(chart), "```
", sep = "
"))
}

stat_bars <- function(values, annual = FALSE) {
  tags <- htmltools::tags
  tags$div(class = if (annual) "release-chart" else "format-chart",
    lapply(seq_along(values), function(i) {
      size <- sprintf("%s:%.4f%%", if (annual) "height" else "width", 100 * values[i] / max(values))
      tags$div(tags$span(names(values)[i]), tags$div(tags$i(style = size)),
               tags$strong(stat_number(values[i])))
    }))
}

confidence_chart <- function(x) {
  tags <- htmltools::tags
  colors <- c("#087658", "#485696", "#8b74b4", "#d18b38", "#697789", "#c5cbd6")
  labels <- c("Reconstructed", "Deposited")
  bars <- lapply(seq_len(ncol(x)), function(j) {
    total <- sum(x[, j])
    tags$div(class = "confidence-bar", tags$strong(labels[j], " (", stat_number(total), ")"),
      tags$div(lapply(seq_len(nrow(x)), function(i) {
        tooltip <- sprintf("%s: %s", rownames(x)[i], stat_number(x[i, j]))
        tags$span(title = tooltip, style = sprintf("background:%s;width:%.4f%%",
                  colors[i], 100 * x[i, j] / max(total, 1)))
      })))
  })
  rows <- lapply(seq_len(nrow(x)), function(i) {
    tags$tr(tags$th(scope = "row", tags$i(style = paste0("background:", colors[i])), rownames(x)[i]),
            lapply(c(x[i, ], sum(x[i, ])), function(n) tags$td(stat_number(n))))
  })
  tags$div(class = "confidence-chart", bars,
    tags$div(class = "table-responsive",
      tags$table(class = "table", tags$thead(tags$tr(
        lapply(c("Confidence level", labels, "Total"), function(label) tags$th(scope = "col", label)))),
        tags$tbody(rows), tags$tfoot(tags$tr(tags$th(scope = "row", "Total"),
          lapply(c(colSums(x), sum(x)), function(n) tags$td(stat_number(n))))))))
}
