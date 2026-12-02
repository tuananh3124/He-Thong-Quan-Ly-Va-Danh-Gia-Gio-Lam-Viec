"""Merge a new external crawl with the previously reviewed corpus safely."""
from __future__ import annotations

import argparse
import json
from pathlib import Path


def rows(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--new", default="data/external/document_types/openalex_document_type_corpus.jsonl")
    parser.add_argument("--previous", default="data/processed/document_type/all.jsonl")
    parser.add_argument("--output", default="data/external/document_types/document_type_corpus_merged.jsonl")
    args = parser.parse_args()

    merged: dict[str, dict] = {}
    for source in (Path(args.previous), Path(args.new)):
        for item in rows(source):
            key = item.get("id") or item.get("title") or item.get("text")
            if not key:
                continue
            # Normalize the already-prepared records to the external schema.
            if not item.get("document_label") and item.get("label"):
                item = {
                    **item,
                    "document_label": item["label"],
                    "label_origin": item.get("label_origin", "previous_reviewed_corpus"),
                    "label_confidence": item.get("label_confidence", 1.0),
                }
            merged[str(key)] = item

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(
        "".join(json.dumps(item, ensure_ascii=False) + "\n" for item in merged.values()),
        encoding="utf-8",
    )
    print(json.dumps({"records": len(merged), "output": str(output)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
