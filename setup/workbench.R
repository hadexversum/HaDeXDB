# Supplement previously processed BLAST batches without changing their query IDs.
# Called by setup/peptides.R using the same peptide reader and reconstruction rules.
workbench_records <- function(original, root) {
  files <- subset(readRDS("data/file_descriptions.rds"),
                  manual_classification == "hdx_workbench" & content_reviewed)
  projects <- split(files, files$pride_id)
  additions <- lapply(projects, function(files) {
    pid <- files$pride_id[1]
    existing <- Filter(function(r) r$pride_id == pid, original)
    if (!length(existing)) stop("Missing project metadata for ", pid)
    candidates <- lapply(sort(unique(files$source_file)), function(file) {
      path <- file.path(root,pid,file)
      groups <- read_peptides(path, NA_character_)
      stopifnot(length(groups) == 1L)
      d <- groups[[1]]
      if (nrow(d) < 2L) return(NULL)
      d <- d[order(d$Start,d$End,d$Sequence), c("Start","End","Sequence")]
      rownames(d) <- NULL
      header <- grep("^Experiment Protein Sequence,", readLines(path,n=60,warn=FALSE), value=TRUE)
      full <- toupper(sub("^Experiment Protein Sequence,([^,]+).*", "\\1", header))
      stopifnot(length(full)==1L, all(substring(full,d$Start,d$End)==d$Sequence))
      parent <- names(Filter(function(r) r$source=="deposited" && identical(r$sequence,full),existing))
      if (length(parent)!=1L) stop("No unique deposited record for ",pid," / ",file)
      list(file=file, sequence=reconstruct(d), peptides=d, parent=parent)
    })
    candidates <- Filter(Negate(is.null), candidates)
    if (!length(candidates)) return(NULL)
    sequences <- vapply(candidates, "[[", "", "sequence")
    order_key <- order(-nchar(gsub("X", "", sequences)), vapply(candidates,"[[","","file"))
    unique_sequences <- unique(sequences[order_key])
    prior <- Filter(function(r) r$source == "reconstructed", existing)
    new <- setdiff(unique_sequences, vapply(prior,"[[","","sequence"))
    if (!length(new)) return(NULL)
    last <- max(as.integer(sub("^.*_r([0-9]+)_.*$", "\\1", names(existing))))
    ids <- sprintf("%s_r%02d_reconstructed", pid, last+seq_along(new))
    setNames(lapply(new, function(seq) {
      same <- candidates[sequences == seq]
      if (length(unique(lapply(same,"[[","peptides"))) != 1L)
        stop("Different peptide sets for a Workbench reconstruction in ",pid)
      parent <- unique(vapply(same,"[[","","parent"))
      stopifnot(length(parent)==1L)
      r <- existing[[parent]]
      r$source <- "reconstructed"
      r$source_files <- vapply(same, "[[", "", "file")
      r$source_file <- r$source_files[1]
      r$source_sheet <- NA_character_
      r$sequence <- seq
      r$blast <- r$blast[0, , drop=FALSE]
      r$blast_source <- parent
      r
    }),ids)
  })
  do.call(c,unname(additions))
}
