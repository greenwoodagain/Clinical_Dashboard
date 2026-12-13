#!/usr/bin/env python3
"""
Processes a "Case Log Totals by Student Requirements" export (.xlsx) for one
team into site/cases.json. Run once per team; each run updates only that
team's bucket and leaves other teams' data untouched.

The source file has far more columns than we display — we only pull the
specific case types RFUMS wants tracked on the Key Clinical Training
Requirements page (see CASE_TYPES below). Layout is fixed:
    row 5: column headers
    row 6: "Minimum Required" thresholds
    row 7: "Preferred Number" thresholds
    row 8+: one row per student (name as "Last, First"), until a footer
            row (MIN:/MAX:/TOTALS:/AVERAGES:) ends the data.

Usage:
    python3 scripts/process_cases.py --team "Team 27" data/team27_cases.xlsx
    python3 scripts/process_cases.py --team "Team 28" data/team28_cases.xlsx
"""
import argparse
import csv
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import openpyxl

from report_io import normalize_name, slugify, to_float

PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_JSON = PROJECT_ROOT / "site" / "cases.json"

HEADER_ROW = 5
REQUIRED_ROW = 6
PREFERRED_ROW = 7
STUDENT_START_ROW = 8
FOOTER_LABELS = {"MIN:", "MAX:", "TOTALS:", "AVERAGES:"}

CASE_TYPES = [
    "Total Anes Cases",
    "Total Clinical Hours",
    "Class III-VI",
    "Class III",
    "Class IV",
    "Class V",
    "2-12yrs",
    "< 2yrs",
    "Emerg.",
    "OB Mgmt",
    "Cesarean Deliv",
    "Analgesia Labor",
    "Intracranial",
    "Intracranial Open",
    "Intrathoracic",
    "Intrathoracic Heart",
    "Heart Open",
    "Intrathoracic Lung",
    "Mask Mgmt",
    "Reg Admin",
    "Reg Admin (Spinal)",
    "Reg Admin (Epi)",
    "Reg Admin (Perip)",
    "Insertion",
    "Placement Non-PICC",
]


def match_mentor(name: str, mentors: dict):
    """Exact match first; otherwise fall back to first+last name only, since
    this report sometimes omits a student's middle name that other reports
    (and our mentor lists) include."""
    if name in mentors:
        return mentors[name]
    first, last = name.split()[0], name.split()[-1]
    for student, mentor in mentors.items():
        sparts = student.split()
        if sparts[0] == first and sparts[-1] == last:
            return mentor
    return None


def load_mentors(path: Path) -> dict:
    if not path.exists():
        raise FileNotFoundError(
            f"Mentor list not found: {path}\n"
            f"Create it with columns 'mentor,student' (one row per student)."
        )
    mentor_by_student = {}
    with path.open(newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            mentor_by_student[row["student"].strip()] = row["mentor"].strip()
    return mentor_by_student


def process(report_path: Path, team: str, mentors_path: Path) -> dict:
    wb = openpyxl.load_workbook(report_path, data_only=True)
    ws = wb.active

    header = [c.value for c in ws[HEADER_ROW]]
    col_index = {}
    for i, h in enumerate(header):
        if h in CASE_TYPES and h not in col_index:
            col_index[h] = i

    missing = [c for c in CASE_TYPES if c not in col_index]
    if missing:
        raise ValueError(f"Missing expected columns in {report_path}: {missing}")

    required_row = [c.value for c in ws[REQUIRED_ROW]]
    preferred_row = [c.value for c in ws[PREFERRED_ROW]]
    thresholds = {
        case: {
            "required": to_float(required_row[idx]),
            "preferred": to_float(preferred_row[idx]),
        }
        for case, idx in col_index.items()
    }

    mentors = load_mentors(mentors_path)

    students = []
    for row in ws.iter_rows(min_row=STUDENT_START_ROW, max_row=ws.max_row):
        name_cell = row[0].value
        if not name_cell or str(name_cell).strip() in FOOTER_LABELS:
            continue

        name = normalize_name(name_cell)
        cases = {case: to_float(row[idx].value) for case, idx in col_index.items()}

        mentor = match_mentor(name, mentors)
        if mentor is None:
            print(
                f"WARNING: {name} has no mentor listed in {mentors_path}",
                file=sys.stderr,
            )
            mentor = "Unassigned"

        students.append({"name": name, "team": team, "mentor": mentor, "cases": cases})

    students.sort(key=lambda s: s["name"])

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "case_types": CASE_TYPES,
        "thresholds": thresholds,
        "mentors": sorted(set(mentors.values())),
        "students": students,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("report_path", type=Path)
    parser.add_argument("--team", required=True, help='e.g. "Team 27"')
    parser.add_argument("--mentors", type=Path, default=None)
    args = parser.parse_args()

    report_path = args.report_path.resolve()
    if not report_path.exists():
        print(f"File not found: {report_path}", file=sys.stderr)
        sys.exit(1)

    mentors_path = args.mentors or (
        PROJECT_ROOT / "data" / f"{slugify(args.team)}_mentors.csv"
    )

    team_result = process(report_path, args.team, mentors_path)

    if OUTPUT_JSON.exists():
        full_data = json.loads(OUTPUT_JSON.read_text())
    else:
        full_data = {"case_types": CASE_TYPES, "teams": {}}

    full_data["generated_at"] = datetime.now(timezone.utc).isoformat()
    full_data["case_types"] = CASE_TYPES
    full_data["teams"][args.team] = team_result

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(full_data, indent=2))
    print(
        f"Wrote {args.team} -> {OUTPUT_JSON} "
        f"({len(team_result['students'])} students)"
    )


if __name__ == "__main__":
    main()
