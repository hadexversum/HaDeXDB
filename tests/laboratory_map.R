source("R/laboratory_map.R")
projects <- jsonlite::read_json("data/projects.json")
ids <- vapply(projects, `[[`, "", "lab_id")
labs <- laboratory_locations(projects = projects)
stopifnot(setequal(labs$lab_id, unique(ids)), !anyDuplicated(labs$lab_id),
          sum(labs$project_count) == length(ids), all(labs$project_count > 0),
          !anyNA(labs[c("city","country","latitude","longitude","location_basis")]))
map <- laboratory_map(labs)
layers <- vapply(map$x$calls, `[[`, "", "method")
stopifnot("addPolygons" %in% layers, !any(grepl("Tiles", layers)))
markers <- Filter(function(x) x$method == "addMarkers", map$x$calls)[[1]]$args
stopifnot(inherits(map,"leaflet"), identical(map$elementId,"laboratory-map"),
          identical(markers[[1]],labs$latitude), identical(markers[[2]],labs$longitude),
          identical(markers[[4]],labs$lab_id), markers[[9]]$spiderfyOnMaxZoom)
invisible(lapply(seq_len(nrow(labs)),function(i) {
  key <- labs$lab_id[i]
  stopifnot(sum(ids==key)==labs$project_count[i],
            grepl(paste0("laboratories.html?lab=",key),markers[[7]][i],fixed=TRUE))
}))
message(nrow(labs)," laboratories in ",nrow(unique(labs[c("latitude","longitude")])),
        " locations linked to ",length(projects)," projects.")
