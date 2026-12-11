"""Fine-tune XLM-R for evidence field extraction (BIO token classification).

Input JSONL fields: {"tokens": ["Title", ":", "..."], "ner_tags": [0, 0, 1]}
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import numpy as np
import torch
from datasets import load_dataset
from seqeval.metrics import f1_score, precision_score, recall_score
from transformers import (
    AutoModelForTokenClassification,
    AutoTokenizer,
    DataCollatorForTokenClassification,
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
    parser.add_argument("--labels", required=True, help="Comma-separated BIO labels")
    parser.add_argument("--max-length", type=int, default=512)
    parser.add_argument("--max-steps", type=int, default=-1)
    parser.add_argument("--epochs", type=float, default=4.0)
    parser.add_argument("--class-weighted", action="store_true")
    parser.add_argument("--learning-rate", type=float, default=3e-5)
    parser.add_argument("--warmup-ratio", type=float, default=0.1)
    parser.add_argument("--batch-size", type=int, default=8)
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
    tokenizer = AutoTokenizer.from_pretrained(args.model)

    def tokenize_and_align(batch):
        encoded = tokenizer(batch["tokens"], is_split_into_words=True, truncation=True, max_length=args.max_length)
        aligned = []
        for row, encoding in enumerate(encoded.encodings):
            word_ids = encoding.word_ids
            previous = None
            tags = []
            for word_id in word_ids:
                if word_id is None:
                    tags.append(-100)
                elif word_id != previous:
                    tags.append(batch["ner_tags"][row][word_id])
                else:
                    tags.append(-100)
                previous = word_id
            aligned.append(tags)
        encoded["labels"] = aligned
        return encoded

    tokenized = {
        name: split.map(tokenize_and_align, batched=True, remove_columns=split.column_names)
        for name, split in dataset.items()
    }
    model = AutoModelForTokenClassification.from_pretrained(
        args.model,
        num_labels=len(labels),
        id2label={index: label for index, label in enumerate(labels)},
        label2id={label: index for index, label in enumerate(labels)},
    )

    class_weights = None
    if args.class_weighted:
        counts = np.zeros(len(labels), dtype=np.float64)
        for row in tokenized["train"]:
            for label_id in row["labels"]:
                if label_id != -100:
                    counts[label_id] += 1
        # Down-weight the dominant O class and use a bounded inverse-square-root
        # weight for entity labels. This improves recall without letting rare BIO
        # labels dominate the whole loss.
        safe = np.maximum(counts, 1.0)
        weights = 1.0 / np.sqrt(safe)
        weights = weights / weights.mean()
        weights[0] = min(weights[0], 0.25)
        weights = np.clip(weights, 0.25, 5.0)
        class_weights = torch.tensor(weights, dtype=torch.float32)

    def metrics(eval_prediction):
        logits, target = eval_prediction
        predicted = np.argmax(logits, axis=-1)
        true_labels, true_predictions = [], []
        for prediction_row, target_row in zip(predicted, target):
            current_labels, current_predictions = [], []
            for prediction, actual in zip(prediction_row, target_row):
                if actual != -100:
                    current_labels.append(labels[actual])
                    current_predictions.append(labels[prediction])
            true_labels.append(current_labels)
            true_predictions.append(current_predictions)
        return {
            "precision": precision_score(true_labels, true_predictions),
            "recall": recall_score(true_labels, true_predictions),
            "f1": f1_score(true_labels, true_predictions),
        }

    class WeightedTokenTrainer(Trainer):
        def compute_loss(self, model, inputs, return_outputs=False, num_items_in_batch=None):
            labels_tensor = inputs.pop("labels")
            outputs = model(**inputs)
            loss_fct = torch.nn.CrossEntropyLoss(
                weight=class_weights.to(outputs.logits.device) if class_weights is not None else None,
                ignore_index=-100,
            )
            loss = loss_fct(outputs.logits.view(-1, model.config.num_labels), labels_tensor.view(-1))
            return (loss, outputs) if return_outputs else loss

    trainer_args = TrainingArguments(
            output_dir=args.output,
            num_train_epochs=args.epochs,
            max_steps=args.max_steps,
            per_device_train_batch_size=args.batch_size,
            per_device_eval_batch_size=args.batch_size,
            eval_strategy="epoch",
            save_strategy="epoch",
            save_total_limit=1,
            load_best_model_at_end=True,
            metric_for_best_model="f1",
            learning_rate=args.learning_rate,
            warmup_ratio=args.warmup_ratio,
            weight_decay=0.01,
            report_to="none",
        )
    trainer_kwargs = dict(
        model=model,
        args=trainer_args,
        train_dataset=tokenized["train"],
        eval_dataset=tokenized["validation"],
        data_collator=DataCollatorForTokenClassification(tokenizer),
        compute_metrics=metrics,
    )
    try:
        trainer = WeightedTokenTrainer(processing_class=tokenizer, **trainer_kwargs)
    except TypeError:
        trainer = WeightedTokenTrainer(tokenizer=tokenizer, **trainer_kwargs)
    trainer.train()
    trainer.save_model(args.output)
    tokenizer.save_pretrained(args.output)
    test_metrics = trainer.evaluate(tokenized["test"], metric_key_prefix="test")
    Path(args.output).mkdir(parents=True, exist_ok=True)
    (Path(args.output) / "test_metrics.json").write_text(
        json.dumps(test_metrics, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(test_metrics, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
