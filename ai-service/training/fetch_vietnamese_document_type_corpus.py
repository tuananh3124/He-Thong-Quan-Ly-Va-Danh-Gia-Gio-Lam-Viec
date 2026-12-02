"""Fetch a reviewable Vietnamese document-type corpus from OpenAlex.

This is intentionally metadata-only. It uses OpenAlex cursor paging so that
the same first page is not repeatedly downloaded, and applies a conservative
Vietnamese-text filter because a work marked ``language=vi`` can still contain
an English abstract.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from fetch_document_type_corpus import TYPE_FILTERS, normalize


VI_DIACRITICS = set("ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ")
VI_MARKERS = {
    "nghiên",
    "cứu",
    "bài",
    "báo",
    "giáo",
    "trình",
    "luận",
    "án",
    "đề",
    "tài",
    "phương",
    "pháp",
    "kết",
    "quả",
    "mục",
    "tiêu",
    "tóm",
    "tắt",
    "học",
    "việt",
    "nam",
    "giảng",
    "dạy",
    "thực",
    "hành",
}


def looks_vietnamese(text: str) -> bool:
    words = set(re.findall(r"[\wÀ-ỹĐđ]+", text.lower(), flags=re.UNICODE))
    marker_count = len(words & VI_MARKERS)
    diacritic_count = sum(char in VI_DIACRITICS for char in text)
    return diacritic_count >= 4 or marker_count >= 2


def fetch_page(
    type_name: str,
    source_kind: str | None,
    cursor: str,
    per_page: int,
    search_term: str | None = None,
    require_abstract: bool = True,
) -> tuple[list[dict], str | None]:
    filters = [f"type:{type_name}", "language:vi"]
    if require_abstract:
        filters.append("has_abstract:true")
    if source_kind:
        filters.append(f"primary_location.source.type:{source_kind}")
    params = {
        "filter": ",".join(filters),
        "per-page": min(per_page, 200),
        "cursor": cursor,
        "select": "id,doi,title,publication_year,language,authorships,primary_location,abstract_inverted_index,type,open_access",
    }
    api_key = os.getenv("OPENALEX_API_KEY")
    if api_key:
        params["api_key"] = api_key
    if search_term:
        params["search"] = search_term
    request = Request(
        "https://api.openalex.org/works?" + urlencode(params),
        headers={"Accept": "application/json", "User-Agent": "AcademicEvidence/1.0"},
    )
    with urlopen(request, timeout=45) as response:  # noqa: S310 - fixed HTTPS endpoint
        payload = json.load(response)
    return payload.get("results", []), (payload.get("meta") or {}).get("next_cursor")


def collect_label(
    label: str,
    type_name: str,
    source_kind: str | None,
    target: int,
    search_terms: list[str],
) -> list[dict]:
    records: list[dict] = []
    seen: set[str] = set()
    for search_term in search_terms:
        cursor = "*"
        while cursor and len(records) < target:
            try:
                works, next_cursor = fetch_page(
                    type_name,
                    source_kind,
                    cursor,
                    200,
                    search_term=search_term,
                    require_abstract=label not in {"TEXTBOOK", "CONFERENCE_PAPER"},
                )
            except Exception as exc:  # keep one source query from stopping the batch
                print(f"warning: {label}/{search_term}/{cursor}: {exc}")
                break
            if not works:
                break
            for work in works:
                key = work.get("doi") or work.get("id")
                if not key or key in seen:
                    continue
                item = normalize(work, label, source_kind or type_name)
                if item is None or item.get("language") != "vi" or not looks_vietnamese(item.get("text", "")):
                    continue
                seen.add(key)
                records.append(item)
                if len(records) >= target:
                    break
            cursor = next_cursor
            time.sleep(0.15)
    return records


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-label", type=int, default=300)
    parser.add_argument(
        "--output",
        default="data/external/document_types/openalex_document_type_corpus_vi_cursor.jsonl",
    )
    args = parser.parse_args()

    plans = {
        "JOURNAL_ARTICLE": [("article", None, [""])],
        "CONFERENCE_PAPER": [("article", "conference", [""])],
        "THESIS": [("dissertation", None, [""])],
        "RESEARCH_REPORT": [("report", None, [""])],
        "TEXTBOOK": [("book", None, ["giáo trình", "sách giáo khoa", "textbook", "manual"])],
        "OTHER": [
            ("review", None, [""]),
            ("editorial", None, [""]),
            ("letter", None, [""]),
            ("dataset", None, [""]),
        ],
    }
    records: list[dict] = []
    seen: set[str] = set()
    for label, sources in plans.items():
        label_records: list[dict] = []
        for type_name, source_kind, search_terms in sources:
            label_records.extend(
                collect_label(label, type_name, source_kind, args.per_label - len(label_records), search_terms)
            )
            if len(label_records) >= args.per_label:
                break
        for item in label_records:
            key = item.get("doi") or item.get("id")
            if key and key not in seen:
                seen.add(key)
                records.append(item)

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text("".join(json.dumps(item, ensure_ascii=False) + "\n" for item in records), encoding="utf-8")
    manifest = {
        "records": len(records),
        "language": "Vietnamese",
        "labels": {
            label: sum(item.get("document_label") == label for item in records)
            for label in TYPE_FILTERS
        },
        "source": "OpenAlex works API with cursor paging",
        "filter": "language:vi + Vietnamese character/marker check",
        "teaching_assignment_note": "Teaching assignments remain sourced from the project's real assignment files.",
        "output": str(output),
    }
    output.with_name("manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(manifest, ensure_ascii=False))


if __name__ == "__main__":
    main()
