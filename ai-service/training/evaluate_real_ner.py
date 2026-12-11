"""Evaluate evidence-xlmr-ner on manually checked real article PDFs.

This is deliberately separate from the OpenAlex-derived training/test split.
The three PDFs below are real files supplied in Downloads/data. Their metadata
fields were checked against the project's evidence DOCX before evaluation.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import fitz
import numpy as np
import torch
from seqeval.metrics import f1_score, precision_score, recall_score
from transformers import AutoModelForTokenClassification, AutoTokenizer


DATA_ROOT = Path(r"C:\Users\Admin\Downloads\data")
PROJECT_ROOT = Path(__file__).resolve().parents[1]
MODEL_PATH = PROJECT_ROOT / "models" / "evidence-xlmr-ner"
OUTPUT_DIR = PROJECT_ROOT / "data" / "processed" / "evidence_ner_real_test"

CASES = [
    {
        "file": DATA_ROOT / "minh chứng xét tặng danh hiệu Gương mặt trẻ TS Lý Viết Trường" / "Quan_ly_nuoc_Tay_Nung.pdf",
        "fields": {
            "TITLE": "Indigenous water governance in a China-Vietnam borderland: ethnographic insights from Nung and Tay communities",
            "AUTHOR": ["Ly Viet Truong"],
            "DOI": "https://doi.org/10.1186/s13002-026-00867-8",
            "JOURNAL": "Journal of Ethnobiology and Ethnomedicine",
            "YEAR": "2026",
        },
    },
    {
        "file": DATA_ROOT / "minh chứng xét tặng danh hiệu Gương mặt trẻ TS Lý Viết Trường" / "Thuc_vat_nghi_le_Tay_Nung.pdf",
        "fields": {
            "TITLE": "Ethnographic research on plant species used in ritual festivals of the Nung people in the northern mountainous region of Vietnam",
            "AUTHOR": ["Ly Viet Truong", "Caiwen Huang", "Le Minh Anh", "Xueyu Ma"],
            "DOI": "https://doi.org/10.1186/s13002-026-00894-5",
            "JOURNAL": "Journal of Ethnobiology and Ethnomedicine",
            "YEAR": "2026",
        },
    },
    {
        "file": DATA_ROOT / "minh chứng xét tặng danh hiệu Gương mặt trẻ TS Lý Viết Trường" / "Chu_the_thuc_hanh_di_san_bia_muc_luc_bai_viet.pdf",
        "fields": {
            "TITLE": "Chủ thể thực hành và bảo vệ di sản tín ngưỡng Nùng, Tày (Trường hợp người thực hành Then trẻ tuổi ở Lạng Sơn)",
            "AUTHOR": ["Lý Viết Trường"],
            "ISSN": "2354-1172",
            "JOURNAL": "TẠP CHÍ KHOA HỌC XÃ HỘI VÀ NHÂN VĂN",
            "YEAR": "2026",
        },
    },
]


def normalized_pdf_text(path: Path) -> str:
    document = fitz.open(path)
    # Three pages retain the title/metadata and enough surrounding PDF noise,
    # while avoiding a 15-page document being truncated before the title.
    text = "\n".join(page.get_text() for page in document[:3])
    # PDF text extraction often inserts a newline after a hyphen in a word.
    text = re.sub(r"-\s+", "-", text)
    return re.sub(r"\s+", " ", text).strip()


def make_record(case: dict) -> dict:
    text = normalized_pdf_text(case["file"])
    entities: list[tuple[int, int, str]] = []
    for kind, values in case["fields"].items():
        values = values if isinstance(values, list) else [values]
        for value in values:
            start = text.find(value)
            if start < 0:
                raise ValueError(f"Không tìm thấy {kind}={value!r} trong {case['file'].name}")
            entities.append((start, start + len(value), kind))

    token_matches = list(re.finditer(r"\S+", text))
    tokens = [match.group(0) for match in token_matches]
    tags = ["O"] * len(tokens)
    for start, end, kind in entities:
        positions = [
            index
            for index, match in enumerate(token_matches)
            if match.start() < end and match.end() > start
        ]
        for offset, index in enumerate(positions):
            tags[index] = f"{'B' if offset == 0 else 'I'}-{kind}"
    return {
        "id": f"real-{case['file'].stem}",
        "source_file": str(case["file"]),
        "tokens": tokens,
        "ner_tags_text": tags,
        "supervision": "manual_metadata_annotation_from_real_pdf",
    }


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    records = [make_record(case) for case in CASES]
    label_names = ["O", "B-TITLE", "I-TITLE", "B-AUTHOR", "I-AUTHOR", "B-DOI", "I-DOI", "B-ISSN", "I-ISSN", "B-YEAR", "I-YEAR", "B-JOURNAL", "I-JOURNAL"]
    label_ids = {name: index for index, name in enumerate(label_names)}
    for record in records:
        record["ner_tags"] = [label_ids[tag] for tag in record.pop("ner_tags_text")]

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUTPUT_DIR / "real_test.jsonl").write_text(
        "\n".join(json.dumps(record, ensure_ascii=False) for record in records) + "\n",
        encoding="utf-8",
    )
    (OUTPUT_DIR / "manifest.json").write_text(
        json.dumps(
            {
                "records": len(records),
                "source": "real PDFs supplied in C:/Users/Admin/Downloads/data",
                "supervision": "manual_metadata_annotation_from_real_pdf",
                "warning": "Small diagnostic set; expand with more manually checked PDFs before claiming generalization.",
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    tokenizer = AutoTokenizer.from_pretrained(MODEL_PATH)
    model = AutoModelForTokenClassification.from_pretrained(MODEL_PATH)
    model.eval()
    all_true: list[list[str]] = []
    all_pred: list[list[str]] = []
    per_file = []
    for record in records:
        encoding = tokenizer(record["tokens"], is_split_into_words=True, truncation=True, max_length=512, return_tensors="pt")
        with torch.no_grad():
            logits = model(**encoding).logits[0].cpu().numpy()
        predicted = np.argmax(logits, axis=-1)
        word_ids = encoding.word_ids(batch_index=0)
        true_row, pred_row = [], []
        for prediction, word_id in zip(predicted, word_ids):
            if word_id is None or word_id >= len(record["ner_tags"]):
                continue
            if word_id >= len(true_row):
                true_row.append(label_names[record["ner_tags"][word_id]])
                pred_row.append(label_names[int(prediction)])
        all_true.append(true_row)
        all_pred.append(pred_row)
        per_file.append({"file": record["source_file"], "entities_in_scope": sum(tag != "O" for tag in true_row)})

    metrics = {
        "precision": precision_score(all_true, all_pred),
        "recall": recall_score(all_true, all_pred),
        "f1": f1_score(all_true, all_pred),
        "records": len(records),
        "note": "Real PDF diagnostic set; metadata fields manually checked against project evidence, not an OpenAlex-derived split.",
        "files": per_file,
    }
    (OUTPUT_DIR / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(metrics, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
