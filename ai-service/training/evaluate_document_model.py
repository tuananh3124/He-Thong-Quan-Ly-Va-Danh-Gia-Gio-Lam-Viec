"""Evaluate a saved document classifier on a fixed JSONL split."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from datasets import load_dataset
from sklearn.metrics import accuracy_score, classification_report, f1_score, precision_score, recall_score
from transformers import AutoModelForSequenceClassification, AutoTokenizer, DataCollatorWithPadding, Trainer, TrainingArguments


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", required=True)
    parser.add_argument("--test", required=True)
    parser.add_argument("--output")
    parser.add_argument("--text-field", default="text")
    parser.add_argument("--label-field", default="label")
    args = parser.parse_args()

    dataset = load_dataset("json", data_files={"test": args.test})["test"]
    label_map = {int(key): value for key, value in AutoModelForSequenceClassification.from_pretrained(args.model).config.id2label.items()}
    label_to_id = {value: key for key, value in label_map.items()}
    if args.label_field != "label":
        dataset = dataset.rename_column(args.label_field, "label")
    dataset = dataset.map(lambda row: {"label": label_to_id[row["label"]]})
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    tokenized = dataset.map(
        lambda batch: tokenizer(batch[args.text_field], truncation=True, max_length=256),
        batched=True,
    )
    model = AutoModelForSequenceClassification.from_pretrained(args.model)

    def metrics(prediction):
        predictions = np.argmax(prediction.predictions, axis=-1)
        target = prediction.label_ids
        report = classification_report(
            target,
            predictions,
            labels=sorted(label_map),
            target_names=[label_map[index] for index in sorted(label_map)],
            output_dict=True,
            zero_division=0,
        )
        return {
            "accuracy": accuracy_score(target, predictions),
            "precision_macro": precision_score(target, predictions, average="macro", zero_division=0),
            "recall_macro": recall_score(target, predictions, average="macro", zero_division=0),
            "f1_macro": f1_score(target, predictions, average="macro", zero_division=0),
            "per_label": {
                label_map[index]: {
                    "precision": report[label_map[index]]["precision"],
                    "recall": report[label_map[index]]["recall"],
                    "f1": report[label_map[index]]["f1-score"],
                    "support": report[label_map[index]]["support"],
                }
                for index in sorted(label_map)
            },
        }

    trainer = Trainer(
        model=model,
        args=TrainingArguments(
            output_dir=str(Path(args.model) / "_evaluation"),
            per_device_eval_batch_size=4,
            report_to="none",
        ),
        eval_dataset=tokenized,
        data_collator=DataCollatorWithPadding(tokenizer),
        compute_metrics=metrics,
    )
    result = trainer.evaluate()
    clean = {
        key.removeprefix("eval_"): value
        for key, value in result.items()
        if key.startswith("eval_")
    }
    print(json.dumps(clean, ensure_ascii=False, indent=2))
    if args.output:
        Path(args.output).write_text(json.dumps(clean, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
