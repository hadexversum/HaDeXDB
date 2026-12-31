# Project counts follow the selected catalog.
project_filter <- function(tables_only = TRUE, id = "project-filter", catalog = "summary") {
  tags <- htmltools::tags
  label <- switch(catalog, summary = "summaries", data = "tables", content = "content entries", files = "files")
  field <- switch(catalog, summary = "report_count", data = "data_table_count",
                  content = "content_entry_count", files = "file_count")
  nouns <- switch(catalog, summary = c("HDX Data Summary", "HDX Data Summaries"),
                  data = c("HDX Data Table", "HDX Data Tables"),
                  content = c("content entry", "content entries"), files = c("file", "files"))
  tags$div(class = "project-picker", `data-catalog` = catalog, `data-field` = field,
    `data-one` = nouns[1], `data-many` = nouns[2], `data-tables-only` = as.integer(tables_only),
    tags$select(id = id, `aria-label` = "PRIDE project", disabled = NA,
                tags$option(value = "", "Loading projects…")),
    tags$label("Sort by",
      tags$select(`aria-label` = "Sort projects by",
        tags$option(value = "id", "PRIDE ID ↑"),
        tags$option(value = "id-desc", "PRIDE ID ↓"),
        tags$option(value = "most", paste("Most", label)),
        tags$option(value = "fewest", paste("Fewest", label)))),
    tags$script(htmltools::HTML("
      (() => {
        const picker = document.currentScript.parentElement;
        const [project, sort] = picker.querySelectorAll('select');
        const {field, one, many} = picker.dataset;
        const key = 'hadexdb.projectSort';
        try { sort.value = sessionStorage.getItem(key) || 'id'; } catch {}

        picker.populate = (tables, selected) => {
          const rows = Object.entries(tables)
            .map(([id, project]) => ({id, count: project[field]}))
            .filter(row => row.count > 0 || picker.dataset.tablesOnly !== '1');
          rows.sort((a,b) => {
            const id = a.id.localeCompare(b.id);
            if (sort.value === 'most') return b.count - a.count || id;
            if (sort.value === 'fewest') return a.count - b.count || id;
            return sort.value === 'id-desc' ? -id : id;
          });
          project.replaceChildren(new Option('All projects', ''));
          for (const {id, count} of rows) {
            const noun = count === 1 ? one : many;
            project.add(new Option(id + ' (' + count + ' ' + noun + ')', id));
          }
          project.value = selected;
          if (project.selectedIndex < 0) {
            const prompt = new Option('Choose a project', '');
            prompt.disabled = prompt.hidden = true;
            project.prepend(prompt);
            project.selectedIndex = 0;
          }
          project.disabled = false;
          sort.onchange = () => {
            try { sessionStorage.setItem(key, sort.value); } catch {}
            picker.populate(tables, project.selectedOptions[0].disabled ? selected : project.value);
          };
        };
      })();
    "))
  )
}
