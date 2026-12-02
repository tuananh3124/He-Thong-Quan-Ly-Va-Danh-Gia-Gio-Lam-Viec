"""Create conservative layout variants for minority classes.

Only the training split is augmented. Validation and test remain untouched so
their metrics still measure performance on real examples. The transformations
model common PDF/DOCX extraction differences; they do not invent titles,
authors, hours, or labels.
"""
from __future__ import annotations

import argparse
import json
import random
import re
from collections import Counter
from pathlib import Path


def read_rows(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def write_rows(path: Path, rows: list[dict]) -> None:
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8")


def layout_variant(text: str, variant: int) -> str:
    lines = [line.strip() for line in re.split(r"\r?\n+", text) if line.strip()]
    if not lines:
        return text
    if variant % 4 == 0:
        return "\n".join(lines)
    if variant % 4 == 1:
        return " ".join(lines)
    if variant % 4 == 2:
        return "\n".join(line.replace(": ", ":") for line in lines)
    # OCR/PDF extraction can move a row marker or merge a table row. Rotating
    # fields preserves all facts while exposing the classifier to that layout.
    offset = variant % len(lines)
    return "\n".join(lines[offset:] + lines[:offset])


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="data/processed/document_type_vi/train.jsonl")
    parser.add_argument("--output", default="data/processed/document_type_vi/train_balanced.jsonl")
    parser.add_argument("--target-per-label", type=int, default=80)
    parser.add_argument("--max-variants-per-row", type=int, default=8)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    rows = read_rows(Path(args.input))
    grouped: dict[str, list[dict]] = {}
    for row in rows:
        grouped.setdefault(str(row["label"]), []).append(row)

    rng = random.Random(args.seed)
    output_rows = list(rows)
    before = Counter(row["label"] for row in output_rows)
    generated = Counter()
    for label, label_rows in grouped.items():
        needed = max(0, args.target_per_label - len(label_rows))
        if not needed:
            continue
        candidates = list(label_rows)
        rng.shuffle(candidates)
        index = 0
        while needed and candidates:
            source = candidates[index % len(candidates)]
            variant = (index // len(candidates)) + 1
            if variant > args.max_variants_per_row:
                break
            augmented = dict(source)
            augmented["id"] = f"{source.get('id', label)}::layout-{variant}-{index}"
            augmented["text"] = layout_variant(str(source.get("text", "")), variant)
            augmented["synthetic"] = True
            augmented["augmentation_method"] = "layout_perturbation_only"
            output_rows.append(augmented)
            generated[label] += 1
            needed -= 1
            index += 1

    rng.shuffle(output_rows)
    Path(args.output).parent.mkdir(parents=True, exist_ok=True)
    write_rows(Path(args.output), output_rows)
    print(json.dumps({"before": before, "generated": generated, "after": Counter(row["label"] for row in output_rows)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
