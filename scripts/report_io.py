"""Shared helpers for reading ResQ exports (.xls, .xlsx, .csv) with a metadata
preamble above the real header row.
"""
import csv
import re
from pathlib import Path


def slugify(team: str) -> str:
    return re.sub(r"[^a-z0-9]", "", team.lower())


# Known name variants across source reports (married/legal name changes, or
# typos in a particular export) mapped to the canonical name used in the
# mentor lists (data/*_mentors.csv). Applied by normalize_name below so every
# report-processing script stays consistent.
NAME_CORRECTIONS = {
    "Kortney Rodgers": "Kourtney Rodgers",
    "Emma Kowieski": "Emma Langenohl",
    "Omolara Shola-Elufisan": "Omolara Araromi",
}


# Students whose ResQ/case records sometimes appear under the wrong team
# (e.g. a dual-enrollment artifact in the source system) - only ever show
# them under their real team, suppressing them elsewhere.
STUDENT_TEAM_OVERRIDES = {
    "Demarques Sanders": "Team 28",
}


def belongs_to_team(name: str, team: str) -> bool:
    """True unless this student has a known-correct team different from `team`."""
    return STUDENT_TEAM_OVERRIDES.get(name, team) == team


def normalize_name(raw) -> str:
    """ResQ/export names come as 'Last, First' - convert to 'First Last' and
    apply any known corrections so every report matches the same mentor
    list entry for a given student."""
    raw = str(raw).strip()
    if "," in raw:
        last, first = raw.split(",", 1)
        name = f"{first.strip()} {last.strip()}"
    else:
        name = raw
    return NAME_CORRECTIONS.get(name, name)


def find_header_row(rows, required_header: str):
    """rows: list of lists (raw values). Returns (header_list, data_rows)."""
    for i, row in enumerate(rows):
        if row and str(row[0]).strip() == required_header:
            header = [str(h).strip() if h is not None else "" for h in row]
            return header, rows[i + 1 :]
    raise ValueError(f"Could not find a header row starting with '{required_header}'")


def read_rows_xls(path: Path, required_header: str):
    import xlrd

    wb = xlrd.open_workbook(str(path))
    ws = wb.sheet_by_index(0)
    raw_rows = [[ws.cell_value(r, c) for c in range(ws.ncols)] for r in range(ws.nrows)]
    header, data_rows = find_header_row(raw_rows, required_header)
    for row in data_rows:
        if not any(str(v).strip() for v in row):
            continue
        yield dict(zip(header, row))


def read_rows_xlsx(path: Path, required_header: str):
    from openpyxl import load_workbook

    wb = load_workbook(path, read_only=True, data_only=True)
    ws = wb.active
    raw_rows = [list(r) for r in ws.iter_rows(values_only=True)]
    raw_rows = [[("" if v is None else v) for v in row] for row in raw_rows]
    header, data_rows = find_header_row(raw_rows, required_header)
    for row in data_rows:
        if not any(str(v).strip() for v in row):
            continue
        yield dict(zip(header, row))


def read_rows_csv(path: Path, required_header: str):
    with path.open(newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    header, data_rows = find_header_row(rows, required_header)
    for row in data_rows:
        if not any(str(v).strip() for v in row):
            continue
        # Skip trailing footnote/disclaimer rows that aren't real data rows
        # (e.g. ResQ's "Edits older than 2 years are not retained..." notice),
        # recognizable because they have far fewer populated cells than the header.
        if len([v for v in row if str(v).strip()]) < len(header) - 2:
            continue
        yield dict(zip(header, row))


def read_rows(path: Path, required_header: str):
    suffix = path.suffix.lower()
    if suffix == ".xls":
        return read_rows_xls(path, required_header)
    elif suffix in (".xlsx", ".xlsm"):
        return read_rows_xlsx(path, required_header)
    elif suffix == ".csv":
        return read_rows_csv(path, required_header)
    raise ValueError(f"Unsupported file type: {suffix}")


def to_float(value) -> float:
    if value is None or value == "":
        return 0.0
    if isinstance(value, (int, float)):
        return float(value)
    return float(str(value).strip().replace("%", ""))


def to_int(value) -> int:
    return int(round(to_float(value)))
