"""Prepare the Vietnamese document-type split used by PhoBERT/XLM-R comparison."""
from __future__ import annotations

import argparse
import json
import random
from collections import Counter, defaultdict
from pathlib import Path


LABELS = (
    "JOURNAL_ARTICLE",
    "CONFERENCE_PAPER",
    "THESIS",
    "TEXTBOOK",
    "RESEARCH_REPORT",
    "TEACHING_ASSIGNMENT",
    "OTHER",
)


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="data/external/document_types/document_type_corpus_merged.jsonl")
    parser.add_argument("--output-dir", default="data/processed/document_type_vi")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument(
        "--labels",
        default=",".join(LABELS),
        help="Comma-separated labels to keep; useful when a model intentionally uses a subset of document types",
    )
    args = parser.parse_args()
    selected_labels = tuple(item.strip() for item in args.labels.split(",") if item.strip())

    rows: list[dict] = []
    for line in Path(args.input).read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        item = json.loads(line)
        language = str(item.get("language") or "").lower()
        label = item.get("document_label")
        text = str(item.get("text") or "").strip()
        if language not in {"vi", "vie", "vietnamese"} or label not in selected_labels or len(text) < 20:
            continue
        rows.append({"text": text, "label": label, "language": "Vietnamese", "id": item.get("id")})

    grouped: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        grouped[row["label"]].append(row)
    rng = random.Random(args.seed)
    splits: dict[str, list[dict]] = {"train": [], "validation": [], "test": []}
    for label in selected_labels:
        values = grouped.get(label, [])
        rng.shuffle(values)
        n_test = max(1, round(len(values) * 0.15)) if values else 0
        n_validation = max(1, round(len(values) * 0.15)) if len(values) >= 3 else 0
        splits["test"].extend(values[:n_test])
        splits["validation"].extend(values[n_test:n_test + n_validation])
        splits["train"].extend(values[n_test + n_validation:])
    for name, values in splits.items():
        rng.shuffle(values)
        write_jsonl(Path(args.output_dir) / f"{name}.jsonl", values)
    write_jsonl(Path(args.output_dir) / "all.jsonl", rows)
    manifest = {
        "language": "Vietnamese",
        "labels": [label for label in selected_labels if grouped.get(label)],
        "counts": dict(Counter(row["label"] for row in rows)),
        "splits": {name: len(values) for name, values in splits.items()},
        "split_ratio": "70/15/15 approximately, stratified by label",
        "source": args.input,
    }
    Path(args.output_dir).mkdir(parents=True, exist_ok=True)
    (Path(args.output_dir) / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(manifest, ensure_ascii=False))


if __name__ == "__main__":
    main()
