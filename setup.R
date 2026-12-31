packages <- c("DT", "htmlwidgets", "knitr", "rmarkdown", "jsonlite")
missing <- setdiff(packages, rownames(installed.packages()))
if ("DT" %in% rownames(installed.packages()) && packageVersion("DT") < "0.34") {
  missing <- union(missing, "DT")
}
if (length(missing)) install.packages(missing, repos = "https://cloud.r-project.org")
message("Dependencies ready. Render the project with: quarto render")
