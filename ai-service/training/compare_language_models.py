"""Evaluate PhoBERT and XLM-R on exactly the same language test split."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from datasets import load_dataset
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from transformers import AutoModelForSequenceClassification, AutoTokenizer


DEFAULT_LABELS = ("Vietnamese", "English", "Russian", "Chinese")


def evaluate(model_path: str, test_path: str, labels: tuple[str, ...], max_length: int, batch_size: int) -> dict:
    tokenizer = AutoTokenizer.from_pretrained(model_path)
    model = AutoModelForSequenceClassification.from_pretrained(model_path)
    model.eval()
    dataset = load_dataset("json", data_files=test_path, split="train")
    label_to_id = {label: index for index, label in enumerate(labels)}
    predictions: list[int] = []
    targets: list[int] = []
    for start in range(0, len(dataset), batch_size):
        rows = dataset[start : start + batch_size]
        texts = [str(text) for text in rows["text"]]
        targets.extend(label_to_id[str(label)] for label in rows["label"])
        encoded = tokenizer(texts, return_tensors="pt", truncation=True, padding=True, max_length=max_length)
        with torch.no_grad():
            logits = model(**encoded).logits
        predictions.extend(torch.argmax(logits, dim=-1).tolist())
    return {
        "accuracy": accuracy_score(targets, predictions),
        "precision_macro": precision_score(targets, predictions, average="macro", zero_division=0),
        "recall_macro": recall_score(targets, predictions, average="macro", zero_division=0),
        "f1_macro": f1_score(targets, predictions, average="macro", zero_division=0),
        "test_samples": len(targets),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", default="data/processed/language_id/test.jsonl")
    parser.add_argument("--xlmr", default="models/language_xlmr_v1")
    parser.add_argument("--phobert", default="models/language_phobert_v1")
    parser.add_argument("--output", default="models/language_model_comparison.json")
    parser.add_argument("--max-length", type=int, default=128)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--labels", default=",".join(DEFAULT_LABELS))
    args = parser.parse_args()

    labels = tuple(item.strip() for item in args.labels.split(",") if item.strip())
    results = {
        "task": "same-task model comparison",
        "labels": list(labels),
        "test_split": args.test,
        "models": {
            "XLM-R": {
                "base_model": "FacebookAI/xlm-roberta-base",
                "checkpoint": args.xlmr,
                "metrics": evaluate(args.xlmr, args.test, labels, args.max_length, args.batch_size),
            },
            "PhoBERT": {
                "base_model": "vinai/phobert-base",
                "checkpoint": args.phobert,
                "metrics": evaluate(args.phobert, args.test, labels, args.max_length, args.batch_size),
            },
        },
    }
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(results, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
