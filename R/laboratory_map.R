laboratory_locations <- function(path = "data/laboratory_locations.csv",
                                 projects = jsonlite::read_json("data/projects.json")) {
  locations <- read.csv(path, colClasses = c(lab_id = "character"), fileEncoding = "UTF-8",
                        stringsAsFactors = FALSE, na.strings = "")
  ids <- vapply(projects, `[[`, "", "lab_id")
  if (anyDuplicated(locations$lab_id)) stop("Duplicate lab_id in ", path)
  labs <- projects[!duplicated(ids)]
  lab_ids <- ids[!duplicated(ids)]
  rows <- locations[match(lab_ids, locations$lab_id), ]
  current <- function(key) vapply(labs, function(x) x$curated_records[[1]][[key]], "")
  # Do not silently reuse coordinates for a changed affiliation.
  valid <- !is.na(rows$lab_id) & rows$affiliation == current("lab") &
    is.finite(rows$latitude) & abs(rows$latitude) <= 90 &
    is.finite(rows$longitude) & abs(rows$longitude) <= 180
  valid[is.na(valid)] <- FALSE
  if (any(!valid)) warning("Update ", path, " for ", paste(current("pi")[!valid], collapse = ", "))
  rows$pi <- current("pi")
  rows$project_count <- tabulate(match(ids, lab_ids), nbins = length(lab_ids))
  rows[valid, ]
}

laboratory_map <- function(labs) {
  world <- rnaturalearth::ne_countries(scale = 110, returnclass = "sf")
  dot <- leaflet::makeIcon(
    iconUrl = paste0("data:image/svg+xml,", utils::URLencode(paste0(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20">',
      '<circle cx="10" cy="10" r="8" fill="#087658" stroke="white" stroke-width="2"/></svg>'
    ), reserved = TRUE)),
    iconWidth = 20, iconHeight = 20, iconAnchorX = 10, iconAnchorY = 10,
    popupAnchorX = 0, popupAnchorY = -10
  )
  esc <- htmltools::htmlEscape
  popups <- sprintf(paste0('<strong>%s</strong><br>%s<br><small>%s</small>',
                           '<p>%s</p><a href="laboratories.html?lab=%s">View %d %s</a>'),
                    esc(labs$pi), esc(paste(labs$city, labs$country, sep = ", ")),
                    esc(labs$location_basis), esc(labs$affiliation), esc(labs$lab_id),
                    labs$project_count, ifelse(labs$project_count == 1, "project", "projects"))
  leaflet::leaflet(labs, width = "100%", height = 560, elementId = "laboratory-map",
                   options = leaflet::leafletOptions(minZoom = 0, maxZoom = 7, zoomSnap = 0.25,
                                                     scrollWheelZoom = FALSE)) |>
    leaflet::addPolygons(data = world, label = ~name, color = "#ffffff", weight = 0.8,
                         opacity = 1, fillColor = "#c5d6d3", fillOpacity = 1,
                         smoothFactor = 0.3) |>
    leaflet::addMarkers(lng = ~longitude, lat = ~latitude, layerId = ~lab_id,
                        icon = dot, label = ~pi, popup = popups,
                        options = leaflet::markerOptions(title = ~pi),
                        clusterOptions = leaflet::markerClusterOptions(
                          showCoverageOnHover = FALSE, maxClusterRadius = 46,
                          spiderfyOnMaxZoom = TRUE)) |>
    leaflet::fitBounds(min(labs$longitude), min(labs$latitude),
                       max(labs$longitude), max(labs$latitude),
                       options = list(padding = c(32, 32)))
}
