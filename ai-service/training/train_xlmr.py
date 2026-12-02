"""Fine-tune XLM-R for evidence document classification.

Input JSONL fields: {"text": "...", "label": 0}
The resulting directory is a real task-specific EvidenceXLMR checkpoint and
can be loaded by the API with ANALYZER_MODEL_PATH.
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import numpy as np
import torch
from torch import nn
from datasets import load_dataset
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from transformers import (
    AutoModelForSequenceClassification,
    AutoTokenizer,
    DataCollatorWithPadding,
    Trainer,
    TrainingArguments,
)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", help="Legacy aggregate JSONL file")
    parser.add_argument("--train", help="Training JSONL file")
    parser.add_argument("--validation", help="Validation JSONL file")
    parser.add_argument("--test", help="Test JSONL file")
    parser.add_argument("--output", required=True)
    parser.add_argument("--model", default="FacebookAI/xlm-roberta-base")
    parser.add_argument("--labels", required=True, help="Comma-separated labels in id order")
    parser.add_argument("--text-field", default="document_text")
    parser.add_argument("--label-field", default="reference_label_id", help="Dataset field containing integer labels")
    parser.add_argument("--epochs", type=float, default=4)
    parser.add_argument("--batch-size", type=int, default=8)
    parser.add_argument("--max-length", type=int, default=512)
    parser.add_argument("--max-steps", type=int, default=-1)
    parser.add_argument("--class-weighted", action="store_true", help="Use softened inverse-frequency class weights")
    parser.add_argument("--oversample", action="store_true", help="Repeat minority classes to balance the training split")
    parser.add_argument("--skip-eval", action="store_true", help="Skip validation/test evaluation during training")
    args = parser.parse_args()

    labels = [item.strip() for item in args.labels.split(",") if item.strip()]
    if args.train and args.validation and args.test:
        dataset = load_dataset(
            "json",
            data_files={"train": args.train, "validation": args.validation, "test": args.test},
        )
    elif args.data:
        aggregate = load_dataset("json", data_files=args.data, split="train")
        split = aggregate.train_test_split(test_size=0.2, seed=42)
        dataset = {"train": split["train"], "validation": split["test"], "test": split["test"]}
    else:
        raise ValueError("Cần truyền --train --validation --test hoặc --data")

    def normalize_labels(dataset_split):
        if args.label_field != "label" and "label" in dataset_split.column_names:
            dataset_split = dataset_split.remove_columns("label")
        if args.label_field != "label":
            dataset_split = dataset_split.rename_column(args.label_field, "label")
        return dataset_split

    dataset = {name: normalize_labels(split) for name, split in dataset.items()}
    # Support both the existing integer reference labels and the new
    # reviewable document-type corpus, whose labels are strings.
    first_label = dataset["train"][0]["label"]
    if isinstance(first_label, str):
        label_to_id = {label: index for index, label in enumerate(labels)}
        unknown = sorted({row["label"] for row in dataset["train"] if row["label"] not in label_to_id})
        if unknown:
            raise ValueError(f"Nhãn không có trong --labels: {unknown}")

        def encode_label(row: dict) -> dict:
            return {"label": label_to_id[row["label"]]}

        dataset = {
            name: split.map(encode_label)
            for name, split in dataset.items()
        }
        Path(args.output).mkdir(parents=True, exist_ok=True)
        (Path(args.output) / "label_map.json").write_text(
            json.dumps(label_to_id, ensure_ascii=False, indent=2), encoding="utf-8"
        )

    if args.oversample:
        train = dataset["train"]
        counts = np.bincount(train["label"], minlength=len(labels))
        target = int(counts.max()) if len(counts) else 0
        balanced_indices: list[int] = []
        for label_id, count in enumerate(counts):
            indices = [index for index, value in enumerate(train["label"]) if value == label_id]
            if not indices:
                continue
            balanced_indices.extend(indices[index % len(indices)] for index in range(target))
        dataset["train"] = train.select(balanced_indices)
    tokenizer = AutoTokenizer.from_pretrained(args.model)

    def tokenize(batch):
        return tokenizer(batch[args.text_field], truncation=True, max_length=args.max_length)

    tokenized = {
        name: split.map(tokenize, batched=True)
        for name, split in dataset.items()
    }
    model = AutoModelForSequenceClassification.from_pretrained(
        args.model,
        num_labels=len(labels),
        id2label={index: label for index, label in enumerate(labels)},
        label2id={label: index for index, label in enumerate(labels)},
    )

    class WeightedTrainer(Trainer):
        def __init__(self, *trainer_args, class_weights=None, **trainer_kwargs):
            super().__init__(*trainer_args, **trainer_kwargs)
            self.class_weights = class_weights

        def compute_loss(self, model, inputs, return_outputs=False, num_items_in_batch=None):
            labels = inputs.pop("labels")
            outputs = model(**inputs)
            if self.class_weights is not None:
                loss = nn.CrossEntropyLoss(weight=self.class_weights.to(outputs.logits.device))(
                    outputs.logits, labels
                )
            else:
                loss = nn.CrossEntropyLoss()(outputs.logits, labels)
            return (loss, outputs) if return_outputs else loss

    def metrics(eval_prediction):
        predictions, target = eval_prediction
        predicted = np.argmax(predictions, axis=-1)
        return {
            "accuracy": accuracy_score(target, predicted),
            "precision_macro": precision_score(target, predicted, average="macro", zero_division=0),
            "recall_macro": recall_score(target, predicted, average="macro", zero_division=0),
            "f1_macro": f1_score(target, predicted, average="macro", zero_division=0),
        }

    trainer_args = TrainingArguments(
            output_dir=args.output,
            num_train_epochs=args.epochs,
            max_steps=args.max_steps,
            per_device_train_batch_size=args.batch_size,
            per_device_eval_batch_size=args.batch_size,
            eval_strategy="no" if args.skip_eval else "epoch",
            save_strategy="no" if args.skip_eval else "epoch",
            save_total_limit=1 if not args.skip_eval else None,
            load_best_model_at_end=not args.skip_eval,
            metric_for_best_model="f1_macro",
            report_to="none",
        )
    class_weights = None
    if args.class_weighted:
        train_counts = np.bincount(dataset["train"]["label"], minlength=len(labels)).astype(np.float32)
        max_count = max(float(train_counts.max()), 1.0)
        # Square-root weighting avoids letting the 19 teaching rows dominate.
        class_weights = torch.tensor(
            [np.sqrt(max_count / max(count, 1.0)) for count in train_counts],
            dtype=torch.float32,
        )

    trainer_kwargs = dict(
        model=model,
        args=trainer_args,
        train_dataset=tokenized["train"],
        eval_dataset=tokenized["validation"],
        data_collator=DataCollatorWithPadding(tokenizer),
        compute_metrics=metrics,
    )
    try:
        trainer = WeightedTrainer(processing_class=tokenizer, class_weights=class_weights, **trainer_kwargs)
    except TypeError:
        trainer = WeightedTrainer(tokenizer=tokenizer, class_weights=class_weights, **trainer_kwargs)
    trainer.train()
    trainer.save_model(args.output)
    tokenizer.save_pretrained(args.output)
    if not args.skip_eval:
        test_metrics = trainer.evaluate(tokenized["test"], metric_key_prefix="test")
        Path(args.output).mkdir(parents=True, exist_ok=True)
        (Path(args.output) / "test_metrics.json").write_text(
            json.dumps(test_metrics, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        print(json.dumps(test_metrics, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
