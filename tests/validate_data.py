import csv
from datetime import date
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
load = lambda name: json.loads((root / 'data' / f'{name}.json').read_text())
projects, files, manifest = [load(n) for n in ['projects', 'files', 'manifest']]
hdx = load('hdx')
table1, reports = hdx['entries'], hdx['reports']
assert len(projects) == 370
with (root / "data/annotated_labs.csv").open(encoding="utf-8-sig", newline="") as stream:
    curated = list(csv.DictReader(stream))
assert len(curated) == len(projects)
assert {r["id"] for r in curated} == set(projects)
labs = {}
for record in curated:
    project = projects[record["id"]]
    email = record["pi_email"].strip().casefold()
    assert email and "@" not in project["lab_id"]
    identity = (project["lab_id"], record["pi"], record["lab"])
    assert labs.setdefault(email, identity) == identity
    for field in ("s_date", "p_date"):
        assert date.fromisoformat(record[field]).isoformat() == record[field]
    assert project["curated_records"] == [record]
    assert project["pis"] == [record["pi"]]
    assert project["labs"] == [record["lab"]]
assert len({lab[0] for lab in labs.values()}) == len(labs)
for page in ("index", "laboratories", "proteins", "protein", "sequences", "sequence", "search", "project", "worksheets", "files", "table1", "data-tables", "about"):
    assert 'href="./data-tables.html"' in (root / "docs" / f"{page}.html").read_text()
    assert 'href="./laboratories.html"' in (root / "docs" / f"{page}.html").read_text()
print(f"{len(labs)} lab IDs match curated emails across {len(projects)} projects.")
assert set(projects) == set(files) == set(table1)
# Independently verify the registry against the full worksheet-level inventory.
source = json.loads(subprocess.check_output(["Rscript", "--vanilla", "-e", """
    x <- readRDS("data/file_descriptions.rds")
    files <- unique(x[c("pride_id", "file", "ext", "extension_classification")])
    cat(jsonlite::toJSON(list(files=files, reviews=x[c("pride_id","file","sheet","manual_classification","content_reviewed")]), rownames = FALSE))
"""], cwd=root))
reviews = source["reviews"]
eligible = {"uptake", "custom_uptake", "recommended_table_2", "hdx_examiner", "hdx_workbench"}
catalog = {(r["pride_id"],r["file"],r.get("sheet")) for r in reviews
           if r["content_reviewed"] and r["manual_classification"] in eligible}
assert catalog == {(pid, f["name"], r.get("sheet")) for pid, group in files.items()
                   for f in group for r in (f["worksheets"] or [f]) if r.get("data_table_type")}
assert len(catalog) == manifest["counts"]["data_tables"]
assert len({pid for pid,_,_ in catalog}) == manifest["counts"]["projects_with_data_tables"]
for pid, project in projects.items():
    assert project["data_table_count"] == sum(key[0] == pid for key in catalog)
source = source["files"]
observed = {(pid, f["name"], r.get("sheet")): (r["manual_classification"],r["content_reviewed"])
            for pid, group in files.items() for f in group for r in (f["worksheets"] or [f])}
assert len(observed) == len(reviews)
assert observed == {(r["pride_id"],r["file"],r.get("sheet")): (r["manual_classification"],r["content_reviewed"]) for r in reviews}
assert sum(r["content_reviewed"] for r in reviews) == manifest["counts"]["content_entries"]
assert sum(bool(r.get("sheet")) for r in reviews) == manifest["counts"]["worksheets"]
expected = {(r["pride_id"], r["file"]): (r["ext"], r["extension_classification"]) for r in source}
actual = {(pid, f["name"]): (f["extension"], f["classification"]) for pid, rows in files.items() for f in rows}
assert len(actual) == len(source) == sum(map(len, files.values())) == manifest["counts"]["file_entries"]
assert actual == expected
assert sum(c == "Vendor-Specific Raw Instrument Data" for ext, c in actual.values()) == 17155
for (pid, name), (ext, category) in actual.items():
    if name.lower().endswith((".raw.zip", ".raw.rar", ".d.zip", ".d.rar")):
        assert category == "Vendor-Specific Raw Instrument Data"
        assert ext.lower() == name.lower().split(".")[-1]

counts = manifest["counts"]
assert len(reports) == counts["projects_with_table1"]
assert sum(map(len, reports.values())) == counts["reports"]
assert sum(map(len, table1.values())) == counts["table1_entries"]
assert sum(len(t['headings']) for group in reports.values() for t in group) == counts['experiments']
for pid, project in projects.items():
    tables = reports.get(pid, [])
    entries = table1[pid]
    assert len({t["id"] for t in tables}) == len(tables)
    index = {e["entry_id"]:e for e in entries}
    for t in tables:
        assert len(t["headings"]) == 1
        assert all(index[k]["report_id"] == t["id"] for k in t["entries"])
        assert {index[k]["display_heading"] for k in t["entries"]} == set(t["headings"])
    assert project["table1_entry_count"] == len(entries)
    assert project["file_count"] == len(files[pid])
    assert project["content_entry_count"] == sum(r["content_reviewed"] for r in reviews if r["pride_id"] == pid)
    assert project["worksheet_count"] == sum(len(f["worksheets"]) for f in files[pid])
    assert project["report_count"] == len(tables) == sum(f["report_count"] for f in files[pid])
    keys = [e["entry_id"] for e in entries]
    assert len(set(keys)) == len(keys)
    assert keys == [key for t in tables for key in t["entries"]]
    for e in entries:
        assert e["pride_id"] == pid and (pid, e["inventory_name"]) in actual
        assert e["source_label"] and e["source_value"]
        assert e["parameter"] in manifest["parameters"]
    for f in files[pid]:
        assert f["report_count"] == sum(t["file"] in f["table1_sources"] for t in tables)
for name in ["projects","files","hdx","proteins","manifest"]:
    data = (root/"data"/f"{name}.json").read_bytes()
    assert b"/Users/" not in data and b"CloudStorage" not in data
    assert data == (root/"docs/data"/f"{name}.json").read_bytes()
assert not set(["reports.json","table1.json","hdx_summary_tables.rds"]).intersection(p.name for p in (root/"docs/data").iterdir())
print("Rendered files, counts, inventory links and source coordinates passed.")

proteins = load('proteins')
assert len(proteins) == counts['sequences'] == sum(p['sequence_count'] for p in projects.values())
assert sum(len(r['blast']) for r in proteins.values()) == counts['blast_hits']
for pid, project in projects.items():
    records = [r for r in proteins.values() if r['pride_id'] == pid]
    assert len(records) == project['sequence_count'] == sum(project['sequence_origins'].values())
    assert project['reconstructed_count'] == sum(r['source'] == 'reconstructed' for r in records)
    assert project['full_match_protein_count'] == len({
        r['accession'] for r in records for h in r['blast']
        if h['protein_id'] == r['accession'] and h['organism_match'] and h['text_match']
    })
    assert project['sequences_with_hits'] == sum(bool(r['blast']) for r in records)
    assert project['sequences_with_text'] == sum(any(h['text_match'] for h in r['blast']) for r in records)
    for r in records:
        assert (pid, r['inventory_name']) in actual
        if r['source_sheet']:
            assert r['content_available'] and (pid, r['inventory_name'], r['source_sheet']) in observed
        for h in r['blast']:
            if h['text_match']:
                assert all(term.strip() in r['description'] for term in h['matched_text'].split(';'))
print("Protein sources, counts and text matches passed.")
