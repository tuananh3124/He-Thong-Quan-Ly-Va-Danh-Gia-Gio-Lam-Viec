"""Prepare a balanced four-language dataset from the downloaded HF corpus."""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

from datasets import load_from_disk


LANGUAGES = ("Vietnamese", "English", "Russian", "Chinese")
SOURCE_URL = "https://huggingface.co/datasets/minhleduc/multilang-classify-dataset-02"


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        "".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows),
        encoding="utf-8",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="data/external/language_id")
    parser.add_argument("--output-dir", default="data/processed/language_id")
    parser.add_argument("--train-per-label", type=int, default=1000)
    parser.add_argument("--eval-per-label", type=int, default=250)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    dataset = load_from_disk(args.input)
    rng = random.Random(args.seed)
    output = Path(args.output_dir)
    counts: dict[str, int] = {}

    for split_name, limit in (("train", args.train_per_label), ("validation", args.eval_per_label), ("test", args.eval_per_label)):
        grouped = {language: [] for language in LANGUAGES}
        for row in dataset[split_name]:
            label = row["Language"]
            if isinstance(label, int):
                label = dataset[split_name].features["Language"].int2str(label)
            if label in grouped and row["Text"] and len(row["Text"].strip()) >= 20:
                grouped[label].append(row["Text"].strip())

        rows: list[dict] = []
        for label in LANGUAGES:
            values = grouped[label]
            rng.shuffle(values)
            selected = values[:limit]
            rows.extend({"text": text, "label": label} for text in selected)
            counts[f"{split_name}:{label}"] = len(selected)
        rng.shuffle(rows)
        write_jsonl(output / f"{split_name}.jsonl", rows)

    (output / "manifest.json").write_text(
        json.dumps(
            {
                "labels": list(LANGUAGES),
                "counts": counts,
                "source": str(Path(args.input)),
                "source_url": SOURCE_URL,
                "note": "Balanced subset for four-language XLM-R fine-tuning.",
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    print(json.dumps({"labels": LANGUAGES, "counts": counts}, ensure_ascii=False))


if __name__ == "__main__":
    main()
