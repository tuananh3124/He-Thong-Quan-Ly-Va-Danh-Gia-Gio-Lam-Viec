"""Download a small, multilingual scholarly metadata corpus from OpenAlex.

The corpus is intended for language/document-classification augmentation. It
stores titles and abstracts plus bibliographic metadata; it does not download
publisher PDFs. Full text must only be added when it is open access or supplied
by the project owner.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import time
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen


LANGUAGES = {
    "vi": "Vietnamese",
    "en": "English",
    "ru": "Russian",
    "zh": "Chinese",
}


def reconstruct_abstract(inverted_index: dict[str, list[int]] | None) -> str:
    if not inverted_index:
        return ""
    tokens: dict[int, str] = {}
    for token, positions in inverted_index.items():
        for position in positions:
            tokens[position] = token
    return " ".join(tokens[index] for index in sorted(tokens))


def normalize_issn(value: str | None) -> str:
    return re.sub(r"[^0-9Xx]", "", value or "").upper()


def load_scimago_quartiles(path: Path) -> dict[str, str]:
    if not path.exists():
        return {}
    quartiles: dict[str, str] = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream, delimiter=";"):
            quartile = (row.get("SJR Best Quartile") or "").strip().upper()
            if quartile not in {"Q1", "Q2", "Q3", "Q4"}:
                continue
            for issn in (row.get("Issn") or "").split(","):
                normalized = normalize_issn(issn)
                if normalized:
                    quartiles.setdefault(normalized, quartile)
    return quartiles


def fetch_page(language: str, per_page: int) -> list[dict]:
    query = urlencode(
        {
            "filter": f"language:{language},has_abstract:true,type:article",
            "per-page": per_page,
            "select": "id,doi,title,publication_year,language,authorships,primary_location,abstract_inverted_index,type,open_access",
        }
    )
    request = Request(
        f"https://api.openalex.org/works?{query}",
        headers={"Accept": "application/json", "User-Agent": "AcademicEvidence/1.0"},
    )
    with urlopen(request, timeout=30) as response:  # noqa: S310 - fixed HTTPS endpoint
        payload = json.load(response)
    return payload.get("results", [])


def normalize_work(work: dict, language: str, quartiles: dict[str, str]) -> dict:
    location = work.get("primary_location") or {}
    source = location.get("source") or {}
    authors = [
        (item.get("author") or {}).get("display_name")
        for item in work.get("authorships", [])
        if (item.get("author") or {}).get("display_name")
    ]
    abstract = reconstruct_abstract(work.get("abstract_inverted_index"))
    title = (work.get("title") or "").strip()
    issn = source.get("issn_l") or ((source.get("issn") or [None])[0])
    quartile = quartiles.get(normalize_issn(issn))
    return {
        "id": work.get("id"),
        "text": "\n".join(value for value in (title, abstract) if value),
        "title": title,
        "abstract": abstract,
        "authors": authors,
        "doi": work.get("doi"),
        "issn": issn,
        "journal": source.get("display_name"),
        "publication_year": work.get("publication_year"),
        "language": language,
        "language_name": LANGUAGES[language],
        "document_label": "JOURNAL_ARTICLE",
        "reference_label": "PUBLICATION_1_1" if quartile else None,
        "quartile": quartile,
        "quartile_source": "scimago_2025_local" if quartile else None,
        "suggested_rule_code": f"RESEARCH_ARTICLE_WOS_SCOPUS_{quartile}" if quartile else None,
        "label_origin": "openalex_metadata_plus_scimago_2025" if quartile else "openalex_metadata_unverified",
        "type": work.get("type"),
        "open_access": (work.get("open_access") or {}).get("is_oa", False),
        "source_url": location.get("landing_page_url"),
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--per-language", type=int, default=100)
    parser.add_argument(
        "--output",
        default="data/external/scholarly_metadata/openalex_multilingual.jsonl",
    )
    args = parser.parse_args()

    records: list[dict] = []
    seen: set[str] = set()
    quartiles = load_scimago_quartiles(Path("data/rankings/scimago/scimagojr_2025_vn.csv"))
    for language in LANGUAGES:
        for work in fetch_page(language, args.per_language):
            key = work.get("doi") or work.get("id")
            if not key or key in seen:
                continue
            seen.add(key)
            record = normalize_work(work, language, quartiles)
            if record["text"]:
                records.append(record)
        time.sleep(0.5)

    target = Path(args.output)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False) + "\n")

    print(json.dumps({"records": len(records), "output": str(target)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
