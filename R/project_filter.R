# Project counts follow the selected catalog.
project_filter <- function(tables_only = TRUE, id = "project-filter", data_tables = FALSE) {
  tags <- htmltools::tags
  tags$div(class = "project-picker", `data-catalog` = if (data_tables) "data" else "summary", `data-tables-only` = as.integer(tables_only),
    tags$select(id = id, `aria-label` = "PRIDE project", disabled = NA,
                tags$option(value = "", "Loading projects…")),
    tags$label("Sort by",
      tags$select(`aria-label` = "Sort projects by",
        tags$option(value = "id", "PRIDE ID ↑"),
        tags$option(value = "id-desc", "PRIDE ID ↓"),
        tags$option(value = "most", if (data_tables) "Most tables" else "Most summaries"),
        tags$option(value = "fewest", if (data_tables) "Fewest tables" else "Fewest summaries"))),
    tags$script(htmltools::HTML("
      (() => {
        const picker = document.currentScript.parentElement;
        const [project, sort] = picker.querySelectorAll('select');
        const catalog = picker.dataset.catalog;
        const key = 'hadexdb.projectSort';
        try { sort.value = sessionStorage.getItem(key) || 'id'; } catch {}

        picker.populate = (tables, selected) => {
          const rows = Object.entries(tables)
            .map(([id, project]) => ({id, count: catalog === 'data' ? project.data_table_count : project.report_count}))
            .filter(row => row.count > 0 || picker.dataset.tablesOnly !== '1');
          rows.sort((a,b) => {
            const id = a.id.localeCompare(b.id);
            if (sort.value === 'most') return b.count - a.count || id;
            if (sort.value === 'fewest') return a.count - b.count || id;
            return sort.value === 'id-desc' ? -id : id;
          });
          project.replaceChildren(new Option('All projects', ''));
          for (const {id, count} of rows) {
            const noun = catalog === 'data'
              ? (count === 1 ? 'Table' : 'Tables')
              : (count === 1 ? 'Summary' : 'Summaries');
            project.add(new Option(id + ' (' + count + ' HDX Data ' + noun + ')', id));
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
