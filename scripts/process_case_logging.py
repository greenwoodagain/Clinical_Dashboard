#!/usr/bin/env python3
"""Process a weekly case-logging export (one row per logged case, with the
date it was entered) into site/case_logging.json.

For each student, computes the most recent log date and checks the last
four rolling 7-day windows (ending today) for at least one log entry,
classifying them as logging weekly, having missed one week, or having
missed two or more weeks in the past month.
"""
import argparse
import json
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from report_io import belongs_to_team, normalize_name, read_rows

ROOT = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT / "site" / "case_logging.json"


REPORT_START = date(2026, 11, 14)


def classify(dates, today):
    # Fixed 7-day blocks anchored to the report's start date, not a window
    # that slides with today - so a week is only ever judged once it's over.
    completed_weeks = (today - REPORT_START).days // 7
    last_n = min(4, completed_weeks)

    missed = 0
    for week_index in range(completed_weeks - last_n, completed_weeks):
        week_start = REPORT_START + timedelta(days=7 * week_index)
        week_end = week_start + timedelta(days=6)
        if not any(week_start <= d <= week_end for d in dates):
            missed += 1

    if missed == 0:
        return missed, "Logging weekly", True
    if missed == 1:
        return missed, "Missed at least one week in the past month", False
    return missed, "Missed two weeks in the past month", False


def process(team: str, path: Path, today: date):
    dates_by_student = defaultdict(list)

    for row in read_rows(path, "Date"):
        raw_date = row.get("Date")
        if isinstance(raw_date, datetime):
            d = raw_date.date()
        elif isinstance(raw_date, date):
            d = raw_date
        else:
            continue

        name = normalize_name(row.get("Student"))
        if not name or not belongs_to_team(name, team):
            continue
        dates_by_student[name].append(d)

    students = []
    for name, dates in dates_by_student.items():
        dates.sort()
        missed_weeks, rating, compliant = classify(dates, today)
        students.append(
            {
                "name": name,
                "team": team,
                "most_recent_log": dates[-1].isoformat(),
                "missed_weeks": missed_weeks,
                "rating": rating,
                "compliant": compliant,
            }
        )

    students.sort(key=lambda s: s["name"])

    output = json.loads(OUTPUT_PATH.read_text()) if OUTPUT_PATH.exists() else {"teams": {}}
    output["generated_at"] = datetime.now().astimezone().isoformat()
    output["teams"][team] = {"students": students}

    OUTPUT_PATH.write_text(json.dumps(output, indent=2))
    flagged = sum(1 for s in students if not s["compliant"])
    print(f"Wrote {team} -> {OUTPUT_PATH} ({len(students)} students, {flagged} flagged)")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--team", required=True)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    process(args.team, args.source, date.today())


if __name__ == "__main__":
    main()
