#!/usr/bin/env python3
"""Build static site data from the HDX RDS and project and inventory metadata."""
import argparse
from datetime import date
import subprocess
import csv
import hashlib
import re
import json
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load(path):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


def distinct(values):
    return list(dict.fromkeys(v.strip() for v in values if v and v.strip() not in {"NA", "N/A"}))


def prepare(input_dir, output_dir, curated_path):
    original_path = input_dir / "clean_repos.csv"
    inventory_path = input_dir / "file_descriptions.rds"
    summary_path = input_dir / "hdx_summary_tables.rds"
    protein_path = input_dir / "identified_proteins.rds"
    metadata = load(original_path)
    # Reuse the Quarto R readers and keep local paths out of the browser data.
    script = """
        source("R/file_inventory.R")
        source("R/hdx_rds.R")
        source("R/proteins.R")
        paths <- commandArgs(trailingOnly = TRUE)
        data <- list(files = file_inventory(paths[1]), reviews = content_reviews(paths[1]), reports = hdx_records(paths[2]))
        data$proteins <- protein_records(paths[3])
        cat(jsonlite::toJSON(data, auto_unbox = TRUE, rownames = FALSE, digits = NA))
    """
    data = json.loads(subprocess.check_output(
        ["Rscript", "--vanilla", "-e", script, inventory_path.resolve(), summary_path.resolve(), protein_path.resolve()], cwd=ROOT))
    inventory, reports = data["files"], data["reports"]
    metadata_by_id = defaultdict(list)
    for row in metadata:
        metadata_by_id[row["id"]].append(row)
    curated_by_id = {}
    laboratories = {}
    for row in load(curated_path):
        if row["id"] not in metadata_by_id:
            raise ValueError(f"Unknown curated project: {row['id']}")
        if row["id"] in curated_by_id:
            raise ValueError(f"Duplicate curated project: {row['id']}")
        email = row["pi_email"].strip().casefold()
        if not email or email in {"na", "n/a"}:
            raise ValueError(f"Missing lab email for {row['id']}")
        lab = (row["pi"], row["lab"])
        if laboratories.setdefault(email, lab) != lab:
            raise ValueError(f"Inconsistent lab name or affiliation for {row['id']}")
        for field in ("s_date", "p_date"):
            row[field] = date.fromisoformat(row[field]).isoformat()
        curated_by_id[row["id"]] = row
    missing = metadata_by_id.keys() - curated_by_id.keys()
    if missing:
        raise ValueError(f"Missing curated projects: {sorted(missing)}")
    projects, files, table1 = {}, {}, {}
    for pid, rows in sorted(metadata_by_id.items()):
        curated = curated_by_id[pid]
        projects[pid] = {
            "pride_id": pid,
            "lab_id": hashlib.sha256(curated["pi_email"].strip().casefold().encode()).hexdigest()[:16],
            "raw_records": rows,
            "curated_records": [curated],
            "title": distinct(r["title"] for r in rows)[0],
            "titles": distinct(r["title"] for r in rows),
            "pis": distinct([curated["pi"]]),
            "labs": distinct([curated["lab"]]),
            "dois": distinct(r["doi"] for r in rows),
            "pubmed_ids": distinct(r["pubmed"] for r in rows),
            "submission_dates": distinct(r["s_date"] for r in rows),
            "publication_dates": distinct(r["p_date"] for r in rows),
        }
        files[pid], table1[pid] = [], []
    file_index = {}
    for row in inventory:
        pid = row["pride_id"]
        if pid not in projects:
            raise ValueError(f"File inventory has an unknown project: {pid}")
        key = (pid, row["file"])
        if key in file_index:
            raise ValueError(f"Duplicate project and filename: {key}")
        if not row["file"].strip() or not row["extension_classification"].strip():
            raise ValueError(f"Missing filename or classification: {key}")
        record = dict(name=row["file"], extension=row["ext"], classification=row["extension_classification"],
                      worksheets=[], manual_classification=None, content_reviewed=False)
        files[pid].append(record)
        file_index[key] = record

    for row in data["reviews"]:
        record = file_index[row["pride_id"], row["file"]]
        review = dict(manual_classification=row.get("manual_classification"), content_reviewed=row["content_reviewed"])
        if row.get("data_table_type"):
            review["data_table_type"] = row["data_table_type"]
        if row.get("sheet"):
            record["worksheets"].append(dict(sheet=row["sheet"], **review))
        else:
            record.update(review)
    for record in file_index.values():
        if record["worksheets"]:
            record["content_reviewed"] = all(s["content_reviewed"] for s in record["worksheets"])

    unknown = reports.keys() - projects.keys()
    if unknown:
        raise ValueError(f"Unknown RDS projects: {unknown}")

    def normalize(name):
        return re.sub(r"[\s_]+", "", name)

    proteins = data["proteins"]
    sequences = defaultdict(list)
    for key, record in proteins.items():
        pid = record["pride_id"]
        if pid not in projects:
            raise ValueError(f"Unknown protein project: {key}")
        sequences[pid].append(record)

    def match_file(filename, inventory_names, pid):
        if filename in inventory_names:
            return filename
        candidates = [n for n in inventory_names if normalize(n) == normalize(filename)]
        if len(candidates) != 1:
            raise ValueError(f"Cannot uniquely match {pid} / {filename} to file inventory")
        return candidates[0]

    for pid, project in projects.items():
        tables = reports.get(pid, [])
        inventory_names = {f["name"] for f in files[pid]}
        records = sequences[pid]
        for record in records:
            name = match_file(record["source_file"], inventory_names, pid)
            record["inventory_name"] = name
            record["content_available"] = any(s["sheet"] == record.get("source_sheet")
                                              for s in file_index[pid, name]["worksheets"])
        project.update(sequence_count=len(records),
                       protein_count=len({r["accession"] for r in records if r["accession"]}),
                       sequence_origins={origin: sum(r["source"] == origin for r in records)
                                         for origin in ("reconstructed", "deposited")},
                       sequences_with_hits=sum(bool(r["blast"]) for r in records),
                       sequences_with_text=sum(any(h["text_match"] for h in r["blast"]) for r in records))
        project["reconstructed_count"] = project["sequence_origins"]["reconstructed"]
        project["full_match_protein_count"] = len({
            r["accession"] for r in records if r["accession"] and r["confidence"] == "Full match"
        })
        linked = defaultdict(list)
        entries = table1[pid]
        for report in tables:
            filename = report["file"]
            match = match_file(filename, inventory_names, pid)
            linked[match].append(report)
            report["entries"] = []
            for i, row in enumerate(report.pop("values"), 1):
                key = f"{pid}/{report['id']}/{i}"
                report["entries"].append(key)
                category = row.pop("category")
                row.pop("title")
                row.update(entry_id=key, report_id=report["id"], parameter=category, standard_name=category,
                           display_heading=row.pop("heading"), source_filename=filename,
                           inventory_name=match,
                           has_substantive_value=row["value"].strip().upper() not in {"", "NA", "N/A", "-"})
                entries.append(row)
        project.update(report_count=len(tables), file_count=len(files[pid]),
                       data_table_count=sum("data_table_type" in item for f in files[pid]
                                            for item in (f["worksheets"] or [f])),
                       content_entry_count=sum(item["content_reviewed"] for f in files[pid]
                                               for item in (f["worksheets"] or [f])),
                       worksheet_count=sum(len(f["worksheets"]) for f in files[pid]),
                       table1_entry_count=len(entries), table1_file_count=len(linked),
                       table1_sheet_count=len({(r["file"], r["sheet"]) for r in tables}),
                       parameters=sorted({e["parameter"] for e in entries if e["parameter"]}))
        for record in files[pid]:
            matched = linked.get(record["name"], [])
            record.update(report_count=len(matched), table1_sheets=len({r["sheet"] for r in matched}),
                          table1_sources=list(dict.fromkeys(r["file"] for r in matched)))
    counts = dict(worksheets=sum(len(f["worksheets"]) for f in file_index.values()), projects=len(projects), file_entries=len(inventory), reports=sum(map(len, reports.values())),
                  projects_with_table1=len(reports), table1_entries=sum(map(len, table1.values())),
                  source_blocks=sum(len({r["block"] for r in group}) for group in reports.values()),
                  experiments=sum(len(r["headings"]) for group in reports.values() for r in group),
                  table1_files=sum(p["table1_file_count"] for p in projects.values()),
                  table1_sheets=sum(p["table1_sheet_count"] for p in projects.values()))
    counts.update(content_entries=sum(p["content_entry_count"] for p in projects.values()),
                  data_tables=sum(p["data_table_count"] for p in projects.values()),
                  projects_with_data_tables=sum(p["data_table_count"] > 0 for p in projects.values()),
                  proteins=len({r["accession"] for r in proteins.values() if r["accession"]}),
                  sequences=len(proteins), blast_hits=sum(len(r["blast"]) for r in proteins.values()))
    inputs = [original_path, inventory_path, curated_path, summary_path, protein_path]
    manifest = dict(schema_version=5, counts=counts,
                    parameters=sorted({k for p in projects.values() for k in p["parameters"]}),
                    sources=[dict(name=str(path.relative_to(ROOT)) if path.is_relative_to(ROOT) else path.name,
                                  sha256=hashlib.sha256(path.read_bytes()).hexdigest())
                             for path in inputs])
    output_dir.mkdir(parents=True, exist_ok=True)
    for name, value in [("projects", projects), ("files", files), ("manifest", manifest),
                        ("proteins", proteins), ("hdx", dict(reports=reports, entries=table1))]:
        # Quarto watches these resources during preview. Rewriting identical files
        # can reload the previous page while a requested page is still rendering.
        target = output_dir / f"{name}.json"
        content = (json.dumps(value, ensure_ascii=False) + "\n").encode("utf-8")
        if not target.exists() or target.read_bytes() != content:
            target.write_bytes(content)
    print(json.dumps(counts, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=ROOT / "data")
    parser.add_argument("--output", type=Path, default=ROOT / "data")
    parser.add_argument("--curated", type=Path)
    args = parser.parse_args()
    prepare(args.input, args.output, args.curated or args.input / "annotated_labs.csv")
