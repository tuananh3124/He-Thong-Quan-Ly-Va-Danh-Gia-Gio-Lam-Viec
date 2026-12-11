"""Evidence classification and metadata extraction.

The primary path is a task-specific XLM-R classifier plus BIO NER model. An
OpenAI-compatible LLM is used only as a controlled fallback for low-confidence
or incomplete predictions, and the deterministic heuristic remains the final
fallback so the declaration flow can continue without external AI access.
"""
from __future__ import annotations

import io
import json
import re
import base64
from dataclasses import dataclass
from functools import lru_cache

from app.config import get_settings
from app.schemas import EvidenceAnalyzeResponse, EvidenceField
from app.services.openai_client import get_client
from app.services.publication_reference import classify_publication_item, item_from_code


@dataclass
class PageText:
    page: int
    text: str


_DOI = re.compile(r"\b10\.\d{4,9}/[-._;()/:A-Z0-9]+\b", re.I)
_YEAR = re.compile(r"\b(?:19|20)\d{2}\b")


def _pdf_pages(data: bytes) -> list[PageText]:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return [PageText(index + 1, page.extract_text() or "") for index, page in enumerate(reader.pages)]


def _ocr_pdf(data: bytes) -> dict | None:
    '''OCR image-only PDF pages through the configured vision model.'''
    settings = get_settings()
    if not settings.analyzer_ocr_enabled or not settings.analyzer_use_llm:
        return None
    if not settings.openai_api_key or settings.openai_api_key == 'not-configured':
        return None
    try:
        import fitz

        document = fitz.open(stream=data, filetype='pdf')
        scale = max(1.0, min(settings.analyzer_ocr_dpi, 220) / 72)
        images: list[dict] = []
        for index, page in enumerate(document):
            if index >= settings.analyzer_ocr_max_pages:
                break
            pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
            image = base64.b64encode(pixmap.tobytes('jpeg', jpg_quality=75)).decode('ascii')
            images.append({
                'type': 'image_url',
                'image_url': {'url': f'data:image/jpeg;base64,{image}', 'detail': 'low'},
            })
        if not images:
            return None

        prompt = '''
Read the text in these scanned academic-document images. Return only one JSON object.
Include these keys: text, title, authors, doi, issn, source_name, publication_year.
Do not guess. Use null or an empty array when a field is not readable.
'''.strip()
        response = get_client().chat.completions.create(
            model=settings.analyzer_ocr_model,
            messages=[{'role': 'user', 'content': [{'type': 'text', 'text': prompt}, *images]}],
            temperature=0,
            max_tokens=1800,
        )
        content = (response.choices[0].message.content or '').strip()
        content = re.sub(r'^```(?:json)?\s*|\s*```$', '', content, flags=re.I)
        start, end = content.find('{'), content.rfind('}')
        if start < 0 or end <= start:
            return None
        result = json.loads(content[start : end + 1])
        return result if isinstance(result, dict) else None
    except Exception:
        return None


def _first_match(pattern: str, text: str) -> str | None:
    match = re.search(pattern, text, re.I | re.M)
    return match.group(1).strip(" .,:;\n\r\t") if match else None


def _classify(text: str) -> tuple[str, str, float, str | None]:
    normalized = text.lower()
    research_terms = (
        "abstract", "doi", "issn", "journal", "conference", "tạp chí",
        "hội thảo", "nghiên cứu", "research", "publication", "bài báo",
    )
    teaching_terms = ("giáo án", "lecture", "teaching", "môn học", "syllabus", "bài giảng")
    transfer_terms = ("chuyển giao", "hợp đồng", "technology transfer", "consulting")
    scores = {
        "RESEARCH": sum(normalized.count(term) for term in research_terms),
        "TEACHING": sum(normalized.count(term) for term in teaching_terms),
        "KNOWLEDGE_TRANSFER": sum(normalized.count(term) for term in transfer_terms),
    }
    activity = max(scores, key=scores.get)
    best = scores[activity]
    confidence = min(0.95, 0.55 + min(best, 8) * 0.05)
    rule = {
        "RESEARCH": "RESEARCH_PUBLICATION",
        "TEACHING": "TEACHING_MATERIAL",
        "KNOWLEDGE_TRANSFER": "KNOWLEDGE_TRANSFER",
    }[activity]
    return activity, "PUBLICATION" if activity == "RESEARCH" else "ACTIVITY_RECORD", confidence, rule


def _extract_fields(pages: list[PageText], entities: list[tuple[str, str]] | None = None):
    text = "\n".join(page.text for page in pages)
    title = _first_match(r"^(?:title|tiêu đề|tên bài)\s*[:：]\s*(.+)$", text)
    doi_match = _DOI.search(text)
    doi = doi_match.group(0).rstrip(".,;") if doi_match else None
    years = [int(value) for value in _YEAR.findall(text)]
    year = next((value for value in years if 1950 <= value <= 2100), None)
    source = _first_match(r"^(?:journal|tạp chí|conference|hội thảo|venue)\s*[:：]\s*(.+)$", text)
    issn_match = re.search(r"\b(?:e-?issn|issn)\s*[:：]?\s*([0-9]{4}-?[0-9]{3}[0-9Xx])\b", text, re.I)
    issn = issn_match.group(1) if issn_match else None
    authors_line = _first_match(r"^(?:authors?|tác giả)\s*[:：]\s*(.+)$", text)
    authors = [item.strip() for item in re.split(r"[,;]|\band\b|\bvà\b", authors_line or "") if item.strip()]
    for label, value in entities or []:
        if "TITLE" in label and not title:
            title = value
        elif "AUTHOR" in label:
            if value not in authors:
                authors.append(value)
        elif "DOI" in label and not doi:
            doi = value
        elif "YEAR" in label and not year and value.isdigit():
            year = int(value)
        elif "ISSN" in label and not issn:
            issn = value
        elif ("JOURNAL" in label or "SOURCE" in label) and not source:
            source = value
    evidence: list[EvidenceField] = []
    for page in pages:
        for field, value in (("title", title), ("doi", doi), ("source_name", source)):
            if value and value.lower() in page.text.lower():
                evidence.append(EvidenceField(page=page.page, field=field, text=value))
    return title, authors, doi, issn, year, source, evidence


def _xlmr_predict(text: str) -> tuple[str, float, str] | None:
    model_path = get_settings().analyzer_model_path
    if not model_path:
        return None
    try:
        import torch

        tokenizer, model = _load_sequence_model(model_path)
        inputs = tokenizer(text[:12000], return_tensors="pt", truncation=True, max_length=512)
        with torch.no_grad():
            probabilities = torch.softmax(model(**inputs).logits, dim=-1)[0]
        index = int(torch.argmax(probabilities))
        label = str(model.config.id2label.get(index, index))
        return label, float(probabilities[index]), "EvidenceXLMR"
    except Exception:
        return None


@lru_cache(maxsize=4)
def _load_sequence_model(model_path: str):
    from transformers import AutoModelForSequenceClassification, AutoTokenizer

    tokenizer = AutoTokenizer.from_pretrained(model_path)
    model = AutoModelForSequenceClassification.from_pretrained(model_path)
    model.eval()
    return tokenizer, model


def _predict_sequence_model(text: str, model_path: str | None, model_name: str):
    if not model_path or len(text.strip()) < 40:
        return None
    try:
        import torch

        tokenizer, model = _load_sequence_model(model_path)
        inputs = tokenizer(text[:12000], return_tensors="pt", truncation=True, max_length=128)
        with torch.no_grad():
            probabilities = torch.softmax(model(**inputs).logits, dim=-1)[0]
        index = int(torch.argmax(probabilities))
        label = str(model.config.id2label.get(index, index))
        return label, float(probabilities[index]), model_name
    except Exception:
        return None


def _document_predict(text: str):
    return _predict_sequence_model(
        text,
        get_settings().analyzer_document_model_path,
        "DocumentTypeXLMR",
    )


def _vietnamese_document_predict(text: str):
    return _predict_sequence_model(
        text,
        get_settings().analyzer_vietnamese_document_model_path,
        "DocumentTypePhoBERT",
    )


def _document_predict_for_language(text: str, language: str | None):
    if language == "Vietnamese" and get_settings().analyzer_vietnamese_document_model_path:
        return _vietnamese_document_predict(text)
    return _document_predict(text)


def _language_predict(text: str):
    return _predict_sequence_model(
        text,
        get_settings().analyzer_language_model_path,
        "LanguageXLMR",
    )


def _language_heuristic(text: str) -> tuple[str, float, str] | None:
    """Use script/diacritic signals when PDF extraction is too noisy for XLM-R."""
    if not text.strip():
        return None
    cyrillic = len(re.findall(r"[\u0400-\u04ff]", text))
    cjk = len(re.findall(r"[\u3400-\u9fff]", text))
    vietnamese = len(re.findall(r"[ăâđêôơưĂÂĐÊÔƠƯàáảãạằắẳẵặèéẻẽẹìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]", text))
    if cyrillic > 8:
        return "Russian", 0.88, "LanguageHeuristic"
    if cjk > 8:
        return "Chinese", 0.88, "LanguageHeuristic"
    if vietnamese > 8:
        return "Vietnamese", 0.84, "LanguageHeuristic"
    return "English", 0.62, "LanguageHeuristic"


def _xlmr_entities(text: str) -> list[tuple[str, str]]:
    model_path = get_settings().analyzer_ner_model_path
    if not model_path:
        return []
    try:
        from transformers import AutoModelForTokenClassification, AutoTokenizer
        import torch

        tokenizer = AutoTokenizer.from_pretrained(model_path, use_fast=True)
        model = AutoModelForTokenClassification.from_pretrained(model_path)
        encoded = tokenizer(
            text[:12000], return_tensors="pt", truncation=True,
            max_length=512, return_offsets_mapping=True,
        )
        offsets = encoded.pop("offset_mapping")[0].tolist()
        word_ids = encoded.word_ids(batch_index=0)
        with torch.no_grad():
            probabilities = torch.softmax(model(**encoded).logits[0], dim=-1)

        # XLM-R tokenizes one visible word into several subwords. Aggregate
        # probabilities at word level before decoding BIO tags; otherwise the
        # API can return fragments such as "Indi", "geno", "us" separately.
        words: dict[int, dict[str, object]] = {}
        for token_index, word_id in enumerate(word_ids):
            if word_id is None:
                continue
            start, end = offsets[token_index]
            if end <= start:
                continue
            item = words.setdefault(word_id, {"start": start, "end": end, "scores": []})
            item["start"] = min(int(item["start"]), start)
            item["end"] = max(int(item["end"]), end)
            item["scores"].append(probabilities[token_index])

        header_words = {"title", "tiêu đề", "tên bài", "authors", "author", "tác giả", "doi", "issn", "e-issn", "journal", "tạp chí", "year", "năm"}
        entities: list[tuple[str, str]] = []
        current_kind: str | None = None
        current_parts: list[str] = []

        def flush() -> None:
            if current_kind and current_parts:
                entities.append((current_kind, " ".join(current_parts)))

        for word in words.values():
            start, end = int(word["start"]), int(word["end"])
            scores = torch.stack(word["scores"])
            label_id = int(torch.argmax(scores.mean(dim=0)))
            label = str(model.config.id2label.get(label_id, "O"))
            if label == "O":
                continue
            value = text[start:end].strip()
            if not value:
                continue
            if value.rstrip(":：").strip().lower() in header_words:
                continue
            kind = label.removeprefix("B-").removeprefix("I-")
            if label.startswith("B-") or current_kind != kind:
                flush()
                current_kind = kind
                current_parts = [value]
            else:
                current_parts.append(value)
        flush()
        return entities
    except Exception:
        return []


def _llm_predict(text: str) -> dict | None:
    """Use an OpenAI-compatible chat API as a temporary analyzer backend."""
    settings = get_settings()
    if not settings.analyzer_use_llm:
        return None
    prompt = f"""
Phân tích nội dung minh chứng học thuật dưới đây. Chỉ trả về một JSON object,
không markdown, theo đúng các trường:
document_type, activity_type, suggested_rule_code, title, authors, doi,
publication_year, source_name, classification, confidence, needs_review,
publication_item_code, publication_item_label.

activity_type chỉ được là RESEARCH, TEACHING, KNOWLEDGE_TRANSFER hoặc OTHER.
confidence là số thực từ 0 đến 1. authors là mảng chuỗi. Nếu không xác định
được trường nào thì dùng null hoặc mảng rỗng.

Nội dung minh chứng:
{text[:24000]}
"""
    try:
        response = get_client().chat.completions.create(
            model=settings.openai_chat_model,
            messages=[
                {
                    "role": "system",
                    "content": "Bạn là bộ phân loại và trích xuất thông tin minh chứng cho hệ thống quản lý giờ làm việc.",
                },
                {"role": "user", "content": prompt},
            ],
            temperature=settings.analyzer_llm_temperature,
        )
        content = (response.choices[0].message.content or "").strip()
        content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content, flags=re.I)
        start, end = content.find("{"), content.rfind("}")
        if start < 0 or end <= start:
            return None
        result = json.loads(content[start : end + 1])
        return result if isinstance(result, dict) else None
    except Exception:
        return None


def analyze_pdf(data: bytes) -> EvidenceAnalyzeResponse:
    pages = _pdf_pages(data)[: get_settings().max_analyze_pages]
    text = "\n".join(page.text for page in pages)
    settings = get_settings()
    ocr_result = None
    if len(text.strip()) < 80:
        ocr_result = _ocr_pdf(data)
        ocr_text = str((ocr_result or {}).get('text') or '').strip()
        if ocr_text:
            pages = [PageText(1, ocr_text)]
            text = ocr_text
    heuristic_activity, heuristic_document_type, heuristic_confidence, heuristic_rule = _classify(text)
    activity, document_type, confidence, rule = (
        heuristic_activity,
        heuristic_document_type,
        heuristic_confidence,
        heuristic_rule,
    )
    model_name = "heuristic-v1"
    document_label: str | None = None
    document_confidence: float | None = None
    document_model: str | None = None
    language: str | None = None
    language_confidence: float | None = None
    language_prediction = _language_predict(text)
    language_heuristic_used = False
    if language_prediction and language_prediction[1] < settings.analyzer_min_confidence:
        language_fallback = _language_heuristic(text)
        if language_fallback and language_fallback[1] > language_prediction[1]:
            language_prediction = language_fallback
            language_heuristic_used = True
    elif not language_prediction:
        language_prediction = _language_heuristic(text)
        language_heuristic_used = language_prediction is not None
    if language_prediction:
        language, language_confidence, _ = language_prediction

    document_prediction = _document_predict_for_language(text, language)
    if document_prediction:
        document_label, document_confidence, document_model = document_prediction
        activity_by_document = {
            "JOURNAL_ARTICLE": "RESEARCH",
            "CONFERENCE_PAPER": "RESEARCH",
            "THESIS": "RESEARCH",
            "TEXTBOOK": "RESEARCH",
            "RESEARCH_REPORT": "RESEARCH",
            "TEACHING_ASSIGNMENT": "TEACHING",
        }
        predicted_activity = activity_by_document.get(document_label)
        if predicted_activity:
            activity = predicted_activity
            document_type = document_label
        if document_label == "OTHER":
            document_type = "ACTIVITY_RECORD"

    xlmr_publication_code: str | None = None
    prediction = _xlmr_predict(text)
    if prediction:
        predicted_label, confidence, model_name = prediction
        activity = predicted_label.upper()
        if activity.startswith("PUBLICATION_"):
            candidate_code = activity.removeprefix("PUBLICATION_").replace("_", ".")
            if item_from_code(candidate_code):
                xlmr_publication_code = candidate_code
                activity = "RESEARCH"
                rule = item_from_code(candidate_code)["rule_code"]
        if not xlmr_publication_code:
            rule = {
                "RESEARCH": "RESEARCH_PUBLICATION",
                "TEACHING": "TEACHING_MATERIAL",
                "KNOWLEDGE_TRANSFER": "KNOWLEDGE_TRANSFER",
            }.get(activity, rule)
        if activity not in {"RESEARCH", "TEACHING", "KNOWLEDGE_TRANSFER", "OTHER"}:
            activity = heuristic_activity
            rule = heuristic_rule
        document_type = "PUBLICATION" if activity == "RESEARCH" else "ACTIVITY_RECORD"
    title, authors, doi, issn, year, source, evidence = _extract_fields(pages, _xlmr_entities(text))
    if ocr_result:
        title = title or ocr_result.get('title')
        authors = authors or [str(item).strip() for item in ocr_result.get('authors', []) if str(item).strip()]
        doi = doi or ocr_result.get('doi')
        year = year or ocr_result.get('publication_year')
        source = source or ocr_result.get('source_name')
    issn = issn or (ocr_result.get('issn') if ocr_result else None)
    publication = classify_publication_item(text, source, title)
    if xlmr_publication_code and not publication["publication_item_code"]:
        xlmr_item = item_from_code(xlmr_publication_code)
        if xlmr_item:
            publication = {
                **publication,
                "publication_item_code": xlmr_item["publication_item_code"],
                "publication_item_label": xlmr_item["label"],
                "publication_category": xlmr_item["category"],
                "suggested_rule_code": xlmr_item["rule_code"],
                "confidence": confidence,
                "needs_review": confidence < settings.analyzer_min_confidence,
                "classification_reason": "Mô hình XLM-R đã dự đoán dòng trong Bảng 1.",
            }
    metadata_incomplete = not title or not source or (activity == "RESEARCH" and not doi)
    use_llm_fallback = settings.analyzer_use_llm and (
        prediction is None
        or confidence < settings.analyzer_min_confidence
        or metadata_incomplete
    )
    llm_result = _llm_predict(text) if use_llm_fallback else None
    if llm_result:
        predicted_activity = str(llm_result.get("activity_type") or activity).upper()
        if predicted_activity in {"RESEARCH", "TEACHING", "KNOWLEDGE_TRANSFER", "OTHER"}:
            activity = predicted_activity
        document_type = str(llm_result.get("document_type") or document_type)
        rule = llm_result.get("suggested_rule_code") or rule
        title = llm_result.get("title") or title
        authors = llm_result.get("authors") or authors
        doi = llm_result.get("doi") or doi
        year = llm_result.get("publication_year") or year
        source = llm_result.get("source_name") or source
        confidence = max(0.0, min(1.0, float(llm_result.get("confidence", confidence))))
        llm_item = item_from_code(str(llm_result.get("publication_item_code") or ""))
        if llm_item:
            publication = {
                **publication,
                "publication_item_code": llm_item["publication_item_code"],
                "publication_item_label": llm_item["label"],
                "publication_category": llm_item["category"],
                "suggested_rule_code": llm_item["rule_code"],
                "confidence": max(publication["confidence"], confidence),
                "needs_review": confidence < get_settings().analyzer_min_confidence,
                "classification_reason": "Mô hình LLM đã xác nhận dòng trong Bảng 1.",
            }
        model_name = (
            f"{model_name}+OpenAICompatible:{settings.openai_chat_model}"
            if prediction
            else f"OpenAICompatible:{settings.openai_chat_model}"
        )
    elif prediction is None:
        model_name = "heuristic-v1"
    model_parts = []
    if language_prediction:
        model_parts.append("LanguageXLMR")
        if language_heuristic_used:
            model_parts.append("LanguageHeuristic")
    if document_model:
        model_parts.append(document_model)
    if ocr_result:
        model_parts.append('OpenAICompatibleVisionOCR')
    if prediction:
        model_parts.append("PublicationXLMR")
    if llm_result:
        model_parts.append(f"OpenAICompatible:{settings.openai_chat_model}")
    if not model_parts:
        model_parts.append("heuristic-v1")
    model_name = "+".join(model_parts)
    if publication["publication_item_code"]:
        activity = "RESEARCH"
        document_type = "PUBLICATION"
        rule = publication["suggested_rule_code"] or rule
        if publication["publication_item_code"] == "1.1" and not publication.get("quartile"):
            rule = None
        confidence = min(confidence, publication["confidence"])
    elif activity == "RESEARCH":
        # Do not emit a generic code that does not exist in Table 1.
        # The declaration must be reviewed until the exact row is known.
        rule = None
    return EvidenceAnalyzeResponse(
        document_type=document_type,
        document_label=document_label,
        document_confidence=round(document_confidence, 4) if document_confidence is not None else None,
        document_model=document_model,
        language=language,
        language_confidence=round(language_confidence, 4) if language_confidence is not None else None,
        activity_type=activity,
        reference_table=publication["reference_table"],
        publication_item_code=publication["publication_item_code"],
        publication_item_label=publication["publication_item_label"],
        publication_category=publication["publication_category"],
        classification_reason=publication["classification_reason"],
        suggested_rule_code=rule,
        quartile=publication.get("quartile"),
        quartile_source=publication.get("quartile_source"),
        title=title,
        authors=authors,
        doi=doi,
        publication_year=year,
        source_name=source,
        issn=issn,
        classification=source,
        confidence=round(confidence, 4),
        needs_review=confidence < get_settings().analyzer_min_confidence or publication["needs_review"],
        model=model_name,
        evidence=evidence,
    )
