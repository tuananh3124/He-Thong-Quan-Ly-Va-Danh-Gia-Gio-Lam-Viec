"""Build a larger, reproducible XLM-R BIO NER dataset from scholarly metadata.

The OpenAlex records are metadata supervision: the field values are known and
are placed in explicit labelled lines.  This is useful for bootstrapping the
NER model, but the manifest records that it is not a substitute for a
manually-annotated evaluation set.
"""
from __future__ import annotations

import argparse
import json
import random
import re
from pathlib import Path


LABELS = [
    "O",
    "B-TITLE", "I-TITLE",
    "B-AUTHOR", "I-AUTHOR",
    "B-DOI", "I-DOI",
    "B-ISSN", "I-ISSN",
    "B-YEAR", "I-YEAR",
    "B-JOURNAL", "I-JOURNAL",
]
LABEL_IDS = {label: index for index, label in enumerate(LABELS)}


def tokenise_with_offsets(text: str):
    matches = list(re.finditer(r"\S+", text))
    return [m.group(0) for m in matches], [(m.start(), m.end()) for m in matches]


def mark_span(tags: list[str], offsets: list[tuple[int, int]], start: int, end: int, kind: str) -> None:
    matched = [i for i, (left, right) in enumerate(offsets) if left < end and right > start]
    for position, index in enumerate(matched):
        tags[index] = f"{'B' if position == 0 else 'I'}-{kind}"


def build_record(row: dict, include_abstract: bool = False) -> dict | None:
    title = str(row.get("title") or "").strip()
    if not title:
        return None
    authors = row.get("authors") or []
    if isinstance(authors, str):
        authors = [authors]
    authors = [str(item).strip() for item in authors if str(item).strip()]
    doi = str(row.get("doi") or "").strip()
    issn = str(row.get("issn") or "").strip()
    journal = str(row.get("journal") or "").strip()
    year = str(row.get("publication_year") or "").strip()
    abstract = str(row.get("abstract") or row.get("text") or "").strip()

    fields: list[tuple[str, str, str]] = [("Title", title, "TITLE")]
    if authors:
        fields.append(("Authors", " ; ".join(authors), "AUTHOR"))
    if doi:
        fields.append(("DOI", doi, "DOI"))
    if issn:
        fields.append(("ISSN", issn, "ISSN"))
    if journal:
        fields.append(("Journal", journal, "JOURNAL"))
    if year:
        fields.append(("Year", year, "YEAR"))

    lines: list[str] = []
    spans: list[tuple[int, int, str]] = []
    cursor = 0
    for label, value, kind in fields:
        line = f"{label}: {value}"
        value_start = cursor + len(label) + 2
        lines.append(line)
        spans.append((value_start, value_start + len(value), kind))
        cursor += len(line) + 1
    if include_abstract and abstract:
        lines.extend(["Abstract:", abstract])
    text = "\n".join(lines)
    tokens, offsets = tokenise_with_offsets(text)
    tags = ["O"] * len(tokens)
    for start, end, kind in spans:
        mark_span(tags, offsets, start, end, kind)
    return {
        "id": f"openalex-{str(row.get('id') or '').split('/')[-1]}",
        "tokens": tokens,
        "ner_tags": [LABEL_IDS[tag] for tag in tags],
        "language": row.get("language") or row.get("language_name"),
        "supervision": "metadata_derived",
    }


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--input",
        default="data/external/scholarly_metadata/openalex_multilingual.jsonl",
    )
    parser.add_argument("--output", default="data/processed/evidence_ner")
    parser.add_argument("--seed", type=int, default=42)
    abstract_group = parser.add_mutually_exclusive_group()
    abstract_group.add_argument("--include-abstract", dest="include_abstract", action="store_true")
    abstract_group.add_argument("--exclude-abstract", dest="include_abstract", action="store_false")
    parser.set_defaults(include_abstract=True)
    args = parser.parse_args()

    source = Path(args.input)
    rows: list[dict] = []
    for line in source.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        record = build_record(json.loads(line), include_abstract=args.include_abstract)
        if record:
            rows.append(record)
    if len(rows) < 20:
        raise ValueError(f"NER source has too few usable rows: {len(rows)}")

    random.Random(args.seed).shuffle(rows)
    train_end = round(len(rows) * 0.70)
    validation_end = train_end + round(len(rows) * 0.15)
    splits = {
        "train": rows[:train_end],
        "validation": rows[train_end:validation_end],
        "test": rows[validation_end:],
    }
    output = Path(args.output)
    for name, split in splits.items():
        write_jsonl(output / f"{name}.jsonl", split)

    manifest = {
        "source": str(source),
        "records": len(rows),
        "splits": {name: len(split) for name, split in splits.items()},
        "split_ratio": "70/15/15",
        "labels": LABELS,
        "supervision": "metadata_derived",
        "include_abstract": args.include_abstract,
        "warning": "Use a manually annotated, held-out set for the final scientific evaluation.",
    }
    (output / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(manifest, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
