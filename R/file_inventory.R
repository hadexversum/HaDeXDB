# A workbook can have several reviewed sheets. The file registry counts it once.
file_inventory <- function(path = "data/file_descriptions.rds") {
  descriptions <- readRDS(path)
  files <- unique(descriptions[c("pride_id", "file", "ext", "extension_classification")])
  stopifnot(!anyDuplicated(files[c("pride_id", "file")]))
  files
}

# Preserve manual reviews at their recorded level without exposing local paths.
content_reviews <- function(path = "data/file_descriptions.rds") {
  x <- readRDS(path)
  fields <- c("pride_id", "file", "sheet", "manual_classification", "content_reviewed")
  stopifnot(!anyDuplicated(x[fields[1:3]]), !anyNA(x$content_reviewed))
  reviews <- x[fields]
  reviews$data_table_type <- hdx_data_table_type(reviews)
  reviews
}

# One reviewed worksheet or standalone file is one candidate HDX Data Table.
hdx_data_table_type <- function(reviews) {
  labels <- c(uptake = "Uptake", custom_uptake = "Custom uptake",
              recommended_table_2 = "Recommended HDX Data Table",
              hdx_examiner = "HDExaminer", hdx_workbench = "HDX Workbench")
  type <- unname(labels[as.character(reviews$manual_classification)])
  type[!reviews$content_reviewed] <- NA_character_
  type
}
