source("R/database_statistics.R")
stats <- database_statistics()
n <- stats$counts
projects <- jsonlite::read_json("data/projects.json")
records <- jsonlite::read_json("data/proteins.json")
support <- Filter(function(x) x$count >= 2L, readRDS("data/peptide_support.rds"))
peptides <- unlist(lapply(support, function(x) x$peptides$sequences), use.names = FALSE)
project_sum <- function(key) sum(vapply(projects, `[[`, 0, key))
assigned <- Filter(function(r) isTRUE(r$confidence == "Full match"), records)
stopifnot(
  n$projects == length(projects), n$projects == sum(stats$releases),
  n$laboratories == nrow(laboratory_locations(projects = projects)),
  n$data_tables == project_sum("data_table_count"), n$data_tables == sum(stats$formats),
  n$reports == project_sum("report_count"),
  n$both == sum(vapply(projects, function(p) min(p$report_count, p$data_table_count) > 0, TRUE)),
  n$reconstructed == project_sum("reconstructed_count"),
  n$reconstructed == sum(stats$confidence[, "reconstructed"]),
  n$sequences == sum(stats$confidence), n$sequences == project_sum("sequence_count"),
  n$full_matches == length(unique(vapply(assigned, `[[`, "", "accession"))),
  n$alignments == length(readRDS("data/sequence_alignments.rds")),
  n$maps == length(support), n$peptide_records == length(peptides),
  n$distinct_peptides == length(unique(peptides))
)
message("Database statistics verified across ", n$projects, " projects and ", n$sequences, " sequences.")
