records <- Filter(function(r) r$source == "reconstructed", c(readRDS("data/identified_proteins.rds"), readRDS("data/workbench_reconstructions.rds")))
support <- readRDS("data/peptide_support.rds")
stopifnot(setequal(names(records), names(support)))
records <- records[names(Filter(function(r) r$count >= 2L, support))]
index <- jsonlite::read_json("data/peptides.json", simplifyVector = TRUE)
stopifnot(setequal(names(records), names(index)))
checks <- lapply(names(records), function(id) {
  r <- records[[id]]
  item <- support[[id]]
  web <- index[[id]]
  stopifnot(length(item$protein) > 0L, item$count >= 2L,
            all(lengths(web) == item$count), isTRUE(all.equal(web, item$peptides)),
            identical(item$sequence,r$sequence), identical(item$source_file,r$source_file),
            identical(item$source_sheet,r$source_sheet))
  d <- data.frame(Start=web$starts, Sequence=web$sequences, Lane=web$lanes)
  d$End <- d$Start + nchar(d$Sequence) - 1L
  stopifnot(all(d$Start >= 1), max(d$End) == nchar(r$sequence),
            !anyDuplicated(d[c("Start","End","Sequence")]))
  stopifnot(all(d$Lane > 0L), all(vapply(split(d,d$Lane), function(lane) {
    all(head(lane$End,-1) < tail(lane$Start,-1))
  }, logical(1))))
  pos <- sequence(nchar(d$Sequence), from = d$Start)
  stopifnot(max(tabulate(pos)) == max(d$Lane))
  aa <- unlist(strsplit(d$Sequence, ""))
  reconstructed <- rep("X", max(pos))
  reconstructed[pos] <- aa
  reconstructed[pos[reconstructed[pos] != aa]] <- "X"
  stopifnot(paste(reconstructed, collapse="") == r$sequence)
  c(peptides=nrow(d), positions=length(aa))
})
print(colSums(do.call(rbind,checks)))
