"""Prepare only high-confidence document-type records for later fine-tuning.

This does not train a model. It excludes records that need manual review and
creates reproducible 70/15/15 splits plus a manifest describing whether the
corpus is ready for fine-tuning.
"""
from __future__ import annotations

import argparse
import json
import random
from collections import Counter, defaultdict
from pathlib import Path

from docx import Document


LABELS = (
    "JOURNAL_ARTICLE",
    "CONFERENCE_PAPER",
    "THESIS",
    "TEXTBOOK",
    "RESEARCH_REPORT",
    "TEACHING_ASSIGNMENT",
    "OTHER",
)


def read_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )


def load_teaching_assignments(path: Path) -> list[dict]:
    if not path.exists():
        return []
    document = Document(path)
    if not document.tables:
        return []
    rows: list[dict] = []
    table = document.tables[0]
    # The first three rows are multi-row headers in the institute template.
    for index, row in enumerate(table.rows[3:], start=1):
        values = [cell.text.replace("\n", " ").strip() for cell in row.cells]
        if len(values) < 4 or not values[1] or values[1].lower() in {"họ và tên", "nguyễn văn a"}:
            continue
        text = "\n".join(
            f"{column}: {value}" for column, value in zip(
                ("TT", "Họ và tên", "Chức danh", "Môn giảng dạy", "Số lớp", "Trình độ", "Số tín chỉ", "Lý thuyết", "Thực hành", "Tự học", "Hướng dẫn"),
                values,
            ) if value
        )
        rows.append({
            "id": f"teaching-assignment-{index}",
            "text": text,
            "label": "TEACHING_ASSIGNMENT",
            "label_confidence": 1.0,
            "label_origin": "institute_assignment_docx",
            "source_type": "docx_table_row",
            "language": "vi",
            "doi": None,
            "title": values[3],
        })
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--input",
        default="data/external/document_types/openalex_document_type_corpus.jsonl",
    )
    parser.add_argument(
        "--output-dir",
        default="data/processed/document_type",
    )
    parser.add_argument(
        "--teaching-source",
        default="data/source/THỐNG KÊ THỰC HIỆN NHIỆM VỤ GIẢNG DẠY NĂM 2026.docx",
    )
    parser.add_argument("--min-confidence", type=float, default=0.9)
    parser.add_argument("--min-per-label", type=int, default=100)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    raw = read_jsonl(Path(args.input))
    usable: list[dict] = []
    for row in raw:
        label = row.get("document_label")
        confidence = float(row.get("label_confidence") or 0)
        if label not in LABELS or confidence < args.min_confidence:
            continue
        usable.append(
            {
                "id": row.get("id"),
                "text": row.get("text", ""),
                "label": label,
                "label_confidence": confidence,
                "label_origin": row.get("label_origin"),
                "source_type": row.get("source_type"),
                "language": row.get("language"),
                "doi": row.get("doi"),
                "title": row.get("title"),
            }
        )

    teaching_rows = load_teaching_assignments(Path(args.teaching_source))
    usable.extend(teaching_rows)
    deduped: dict[str, dict] = {}
    for row in usable:
        key = str(row.get("id") or row.get("title") or row.get("text"))
        deduped[key] = row
    usable = list(deduped.values())

    grouped: dict[str, list[dict]] = defaultdict(list)
    for row in usable:
        grouped[row["label"]].append(row)

    rng = random.Random(args.seed)
    splits: dict[str, list[dict]] = {"train": [], "validation": [], "test": []}
    for label in LABELS:
        rows = grouped.get(label, [])
        rng.shuffle(rows)
        n = len(rows)
        n_test = max(1, round(n * 0.15)) if n else 0
        n_validation = max(1, round(n * 0.15)) if n >= 3 else 0
        splits["test"].extend(rows[:n_test])
        splits["validation"].extend(rows[n_test : n_test + n_validation])
        splits["train"].extend(rows[n_test + n_validation :])

    output_dir = Path(args.output_dir)
    for name, rows in splits.items():
        write_jsonl(output_dir / f"{name}.jsonl", rows)
    write_jsonl(output_dir / "all.jsonl", usable)

    counts = Counter(row["label"] for row in usable)
    insufficient = [label for label in LABELS if counts[label] < args.min_per_label]
    manifest = {
        "source": str(Path(args.input)),
        "records_seen": len(raw) + len(teaching_rows),
        "records_usable": len(usable),
        "records_excluded_for_review": len(raw) - (len(usable) - len(teaching_rows)),
        "labels": list(LABELS),
        "counts": dict(counts),
        "splits": {name: len(rows) for name, rows in splits.items()},
        "split_ratio": "70/15/15 approximately, stratified by label",
        "ready_for_finetune": not insufficient,
        "insufficient_labels": insufficient,
        "minimum_records_per_label": args.min_per_label,
        "excluded_policy": "Only document_label with confidence >= min-confidence is included; teaching assignments require real institute assignment documents.",
    }
    (output_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(manifest, ensure_ascii=False))


if __name__ == "__main__":
    main()
