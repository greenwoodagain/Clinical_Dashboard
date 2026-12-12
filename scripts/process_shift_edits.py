#!/usr/bin/env python3
"""
Processes a ResQ "Shift Edit Summary" export (.csv, .xls, or .xlsx) for one
team into site/shift_edits.json. Run once per team; each run updates only
that team's bucket and leaves other teams' data untouched.

Tracks self-service shift edits so we can flag students editing more than
EDITS_PCT_THRESHOLD of their shifts over the trailing 3-month window ResQ
reports on.

Expected columns (only a subset are kept/displayed):
    Trainee | Program | Self-Adjustments | Self-Added Shifts | Admin Edits |
    Total Edits | Shifts In Range | Edits % Of Shifts | Reasons

Names come as "Last, First" and are normalized to "First Last" to match
data/<team>_mentors.csv. "Edits % Of Shifts" is a plain integer (e.g. "5"
means 5%), already computed by ResQ.

Usage:
    python3 scripts/process_shift_edits.py --team "Team 27" data/team27_shift_edits.csv
    python3 scripts/process_shift_edits.py --team "Team 28" data/team28_shift_edits.csv
"""
import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from report_io import read_rows, slugify, to_float, to_int

PROJECT_ROOT = Path(__file__).resolve().parent.parent
OUTPUT_JSON = PROJECT_ROOT / "site" / "shift_edits.json"

EDITS_PCT_THRESHOLD = 8

REQUIRED_HEADER = "Trainee"


def normalize_name(raw: str) -> str:
    raw = str(raw).strip()
    if "," in raw:
        last, first = raw.split(",", 1)
        return f"{first.strip()} {last.strip()}"
    return raw


def process(report_path: Path, team: str) -> dict:
    rows = read_rows(report_path, REQUIRED_HEADER)

    students = []

    for row in rows:
        name = normalize_name(row.get("Trainee", ""))
        if not name:
            continue

        self_adjustments = to_int(row.get("Self-Adjustments"))
        self_added_shifts = to_int(row.get("Self-Added Shifts"))
        total_edits = to_int(row.get("Total Edits"))
        edits_pct = to_float(row.get("Edits % Of Shifts"))

        students.append(
            {
                "name": name,
                "team": team,
                "self_adjustments": self_adjustments,
                "self_added_shifts": self_added_shifts,
                "total_edits": total_edits,
                "edits_pct": edits_pct,
                "flagged": edits_pct >= EDITS_PCT_THRESHOLD,
            }
        )

    students.sort(key=lambda s: s["edits_pct"], reverse=True)

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "students": students,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("report_path", type=Path)
    parser.add_argument("--team", required=True, help='e.g. "Team 27"')
    args = parser.parse_args()

    report_path = args.report_path.resolve()
    if not report_path.exists():
        print(f"File not found: {report_path}", file=sys.stderr)
        sys.exit(1)

    team_result = process(report_path, args.team)

    # Merge into existing shift_edits.json, only touching this team's bucket.
    if OUTPUT_JSON.exists():
        full_data = json.loads(OUTPUT_JSON.read_text())
    else:
        full_data = {
            "edits_pct_threshold": EDITS_PCT_THRESHOLD,
            "teams": {},
        }

    full_data["generated_at"] = datetime.now(timezone.utc).isoformat()
    full_data["teams"][args.team] = team_result

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(full_data, indent=2))
    print(
        f"Wrote {args.team} -> {OUTPUT_JSON} "
        f"({len(team_result['students'])} students, "
        f"{sum(1 for s in team_result['students'] if s['flagged'])} flagged)"
    )


if __name__ == "__main__":
    main()
