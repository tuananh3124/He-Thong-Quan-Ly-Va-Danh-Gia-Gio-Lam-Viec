"""Build a reviewable document-type corpus from OpenAlex metadata.

The output is deliberately separate from the training splits. Records are
eligible for training only when the source type supports a high-confidence
label. Textbook and teaching-assignment labels are treated conservatively:
books are labelled as TEXTBOOK only when the title contains an explicit
textbook/manual/teaching signal, while teaching assignments must come from
the project's real assignment files.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen


LANGUAGES = ("vi", "en", "ru", "zh")
TYPE_FILTERS = {
    "JOURNAL_ARTICLE": (("article", None),),
    # OpenAlex stores conference papers as type=article whose source type is conference.
    "CONFERENCE_PAPER": (("article", "conference"),),
    "THESIS": (("dissertation", None),),
    "RESEARCH_REPORT": (("report", None),),
    "TEXTBOOK": (("book", None), ("book-chapter", None)),
    "OTHER": (("review", None), ("editorial", None), ("letter", None), ("dataset", None), ("standard", None)),
}
TEXTBOOK_TERMS = re.compile(
    r"\b(textbook|text book|manual|handbook|coursebook|study guide|teaching guide)\b"
    r"|giáo trình|sách giáo khoa|giáo khoa|cẩm nang|教科书|教材|учебник|пособие",
    re.IGNORECASE,
)


def reconstruct_abstract(index: dict[str, list[int]] | None) -> str:
    if not index:
        return ""
    tokens: dict[int, str] = {}
    for token, positions in index.items():
        for position in positions:
            tokens[position] = token
    return " ".join(tokens[pos] for pos in sorted(tokens))


def fetch_page(
    type_name: str,
    source_kind: str | None,
    language: str | None,
    per_page: int,
    require_abstract: bool = True,
    search_term: str | None = None,
) -> list[dict]:
    filters = [f"type:{type_name}"]
    if require_abstract:
        filters.append("has_abstract:true")
    if source_kind:
        filters.append(f"primary_location.source.type:{source_kind}")
    if language:
        filters.append(f"language:{language}")
    params = {
        "filter": ",".join(filters),
        "per-page": min(per_page, 200),
        "select": "id,doi,title,publication_year,language,authorships,primary_location,abstract_inverted_index,type,open_access",
    }
    if search_term:
        params["search"] = search_term
    request = Request(
        "https://api.openalex.org/works?" + urlencode(params),
        headers={"Accept": "application/json", "User-Agent": "AcademicEvidence/1.0"},
    )
    with urlopen(request, timeout=45) as response:  # noqa: S310 - fixed HTTPS endpoint
        return json.load(response).get("results", [])


def normalize(work: dict, label: str, source_type: str) -> dict | None:
    location = work.get("primary_location") or {}
    source = location.get("source") or {}
    title = (work.get("title") or "").strip()
    abstract = reconstruct_abstract(work.get("abstract_inverted_index"))
    text = "\n".join(part for part in (title, abstract) if part).strip()
    if len(text) < 40 and not (label in {"TEXTBOOK", "CONFERENCE_PAPER"} and len(title) >= 20):
        return None

    # OpenAlex marks a book as a book, not necessarily as a textbook.
    # Keep only explicit textbook-like titles as TEXTBOOK; the rest is review.
    if label == "TEXTBOOK" and not TEXTBOOK_TERMS.search(title):
        return {
            "id": work.get("id"),
            "title": title,
            "text": text,
            "document_label": None,
            "source_type": source_type,
            "label_confidence": 0.0,
            "label_origin": "needs_manual_textbook_review",
            "review_reason": "OpenAlex book type does not prove that the book is a textbook",
        }

    authors = [
        (item.get("author") or {}).get("display_name")
        for item in work.get("authorships", [])
        if (item.get("author") or {}).get("display_name")
    ]
    return {
        "id": work.get("id"),
        "text": text,
        "title": title,
        "abstract": abstract,
        "authors": authors,
        "doi": work.get("doi"),
        "issn": source.get("issn_l") or ((source.get("issn") or [None])[0]),
        "journal": source.get("display_name"),
        "publication_year": work.get("publication_year"),
        "language": work.get("language"),
        "document_label": label,
        "source_type": source_type,
        "label_confidence": 0.95 if label != "TEXTBOOK" else 0.90,
        "label_origin": "openalex_work_type",
        "review_reason": None,
        "open_access": (work.get("open_access") or {}).get("is_oa", False),
        "source_url": location.get("landing_page_url"),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-label", type=int, default=250)
    parser.add_argument(
        "--languages",
        default=",".join(LANGUAGES),
        help="Comma-separated OpenAlex language codes, for example vi or vi,en,ru,zh",
    )
    parser.add_argument(
        "--output",
        default="data/external/document_types/openalex_document_type_corpus.jsonl",
    )
    args = parser.parse_args()
    languages = tuple(item.strip() for item in args.languages.split(",") if item.strip())
    if not languages:
        raise ValueError("--languages must contain at least one language code")

    records: list[dict] = []
    seen: set[str] = set()
    for label, types in TYPE_FILTERS.items():
        requested_per_language = max(1, math.ceil(args.per_label / len(languages)))
        for source_type, source_kind in types:
            candidates: list[dict] = []
            search_terms = [None]
            if label == "TEXTBOOK":
                search_terms = ["textbook", "handbook", "manual", "coursebook", "giáo trình", "sách giáo khoa", "教材", "учебник"]
            for search_term in search_terms:
                query_languages = languages if search_term is None else (None,)
                for language in query_languages:
                    page_size = requested_per_language if search_term is None else min(200, args.per_label)
                    try:
                        candidates.extend(
                            fetch_page(source_type, source_kind, language, page_size, search_term=search_term)
                        )
                    except Exception as exc:  # keep one unavailable language from stopping the batch
                        print(f"warning: {source_type}/{language}/{search_term}: {exc}")
                    time.sleep(0.2)
                if sum(1 for record in records if record["document_label"] == label) >= args.per_label:
                    break
            # Keep the broad fallback for types with sparse language coverage.
            for language in ():
                try:
                    candidates.extend(fetch_page(source_type, source_kind, language, requested_per_language))
                except Exception as exc:  # keep one unavailable language from stopping the batch
                    print(f"warning: {source_type}/{language}: {exc}")
                time.sleep(0.2)
            # Fill missing quotas from any of the four requested languages.
            if len(candidates) < args.per_label:
                try:
                    candidates.extend(fetch_page(source_type, source_kind, None, args.per_label - len(candidates)))
                except Exception as exc:
                    print(f"warning: {source_type}/fallback: {exc}")
            if len(candidates) < args.per_label:
                try:
                    candidates.extend(
                        fetch_page(
                            source_type,
                            source_kind,
                            None,
                            args.per_label - len(candidates),
                            require_abstract=False,
                        )
                    )
                except Exception as exc:
                    print(f"warning: {source_type}/metadata-fallback: {exc}")
            for work in candidates:
                key = work.get("doi") or work.get("id")
                if not key or key in seen:
                    continue
                item = normalize(work, label, source_type)
                if item is None:
                    continue
                seen.add(key)
                records.append(item)
                if sum(1 for record in records if record["document_label"] == label) >= args.per_label:
                    break
            if sum(1 for record in records if record["document_label"] == label) >= args.per_label:
                break

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf-8") as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False) + "\n")

    review = [record for record in records if not record["document_label"]]
    usable = [record for record in records if record["document_label"]]
    manifest = {
        "records": len(records),
        "usable_for_training": len(usable),
        "needs_manual_review": len(review),
        "labels": {
            label: sum(record["document_label"] == label for record in usable)
            for label in TYPE_FILTERS
        },
        "teaching_assignment_note": "Teaching assignments must be labelled from institute assignment documents; OpenAlex is not an authoritative source for this class.",
        "output": str(output),
    }
    output.with_name("manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(manifest, ensure_ascii=False))


if __name__ == "__main__":
    main()
