"""Fetch and extract bibliographic metadata from a public article URL."""
from __future__ import annotations

import html
import ipaddress
import json
import re
import socket
from html.parser import HTMLParser
from urllib.parse import quote, urljoin, urlparse

import httpx

from app.services.analyzer import (
    _document_predict_for_language,
    _language_heuristic,
    _language_predict,
    analyze_pdf,
)
from app.services.journal_ranking import extract_issn, lookup_quartile, resolve_issn_from_doi
from app.services.publication_reference import QUARTILE_RULE_CODES, classify_publication_item


DOI_RE = re.compile(r"\b10\.\d{4,9}/[-._;()/:A-Z0-9]+\b", re.I)


class _MetadataParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, list[str]] = {}
        self.title_parts: list[str] = []
        self.text_parts: list[str] = []
        self.json_ld: list[str] = []
        self._in_title = False
        self._in_json_ld = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key.lower(): value or "" for key, value in attrs}
        if tag.lower() == "meta":
            key = (values.get("name") or values.get("property") or values.get("itemprop") or "").lower()
            content = values.get("content", "").strip()
            if key and content:
                self.meta.setdefault(key, []).append(content)
        elif tag.lower() == "title":
            self._in_title = True
        elif tag.lower() == "script" and values.get("type", "").lower() == "application/ld+json":
            self._in_json_ld = True

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self._in_title = False
        elif tag.lower() == "script" and self._in_json_ld:
            self._in_json_ld = False

    def handle_data(self, data: str) -> None:
        value = " ".join(data.split())
        if not value:
            return
        self.text_parts.append(value)
        if self._in_title:
            self.title_parts.append(value)
        if self._in_json_ld:
            self.json_ld.append(data)


def _first(meta: dict[str, list[str]], *keys: str) -> str | None:
    for key in keys:
        values = meta.get(key.lower()) or []
        if values and values[0].strip():
            return values[0].strip()
    return None


def _years(value: str | None) -> int | None:
    if not value:
        return None
    match = re.search(r"\b((?:19|20)\d{2})\b", value)
    return int(match.group(1)) if match else None


def _doi_from_url(value: str) -> str | None:
    match = DOI_RE.search(value)
    return match.group(0).rstrip(".,;)").strip() if match else None


def _crossref_year(message: dict) -> int | None:
    for key in ("published-print", "published-online", "published", "issued", "created"):
        date_parts = message.get(key, {}).get("date-parts") if isinstance(message.get(key), dict) else None
        if date_parts and date_parts[0] and date_parts[0][0]:
            try:
                return int(date_parts[0][0])
            except (TypeError, ValueError):
                continue
    return None


def _json_ld_values(parser: _MetadataParser) -> dict:
    for raw in parser.json_ld:
        try:
            value = json.loads(raw)
        except json.JSONDecodeError:
            continue
        items = value if isinstance(value, list) else [value]
        for item in items:
            if isinstance(item, dict) and any(key in item for key in ("headline", "author", "datePublished")):
                return item
    return {}


def _safe_public_url(value: str) -> str:
    parsed = urlparse(value.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("URL must use http or https")
    try:
        addresses = socket.getaddrinfo(parsed.hostname, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError("URL host cannot be resolved") from exc
    for address in addresses:
        ip = ipaddress.ip_address(address[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
            raise ValueError("Private and local network URLs are not allowed")
    return value.strip()


async def _extract_html(url: str, body: bytes) -> dict:
    decoded = body.decode("utf-8", errors="replace")
    parser = _MetadataParser()
    parser.feed(decoded)
    meta = parser.meta
    schema = _json_ld_values(parser)
    page_text = html.unescape(" ".join(parser.text_parts))

    title = _first(meta, "citation_title", "dc.title", "og:title", "headline")
    title = title or (schema.get("headline") if isinstance(schema.get("headline"), str) else None)
    title = title or " ".join(parser.title_parts).strip() or None

    authors = list(meta.get("citation_author", []))
    if not authors:
        creators = meta.get("dc.creator", []) or meta.get("author", [])
        authors = creators[:]
    if not authors and isinstance(schema.get("author"), (dict, list)):
        schema_authors = schema["author"] if isinstance(schema["author"], list) else [schema["author"]]
        authors = [item.get("name", "").strip() for item in schema_authors if isinstance(item, dict) and item.get("name")]

    doi_match = re.search(r"\b10\.\d{4,9}/[-._;()/:A-Z0-9]+\b", page_text, re.I)
    doi = _first(meta, "citation_doi", "dc.identifier") or (doi_match.group(0).rstrip(".,;") if doi_match else None)

    site_name = _first(meta, "og:site_name")
    source_name = _first(meta, "citation_journal_title", "dc.source")
    issn = extract_issn(
        _first(meta, "citation_issn", "prism.issn", "issn", "dc.identifier.issn"),
        page_text,
    )
    source_year = _years(_first(meta, "citation_publication_date", "article:published_time", "date"))
    publication_year = source_year or _years(schema.get("datePublished") if isinstance(schema.get("datePublished"), str) else None)

    cited_match = re.search(
        r"của\s+((?:GS|PGS|TS|ThS)[^!?]{3,120}?)\s+đăng trên\s+(.+?)\s+số\s+\d+/(?:\s*)?((?:19|20)\d{2})",
        page_text,
        re.I,
    )
    if cited_match:
        cited_author = cited_match.group(1).strip(" .,:;")
        source_name = cited_match.group(2).strip(" .,:;")
        publication_year = int(cited_match.group(3))
        authors = [cited_author]

    source_name = source_name or site_name

    model_text = "\n".join(
        value
        for value in (title, source_name, " ".join(authors), page_text[:12000])
        if value
    )
    language_prediction = _language_predict(model_text)
    language_heuristic_used = False
    if language_prediction and language_prediction[1] < 0.70:
        language_fallback = _language_heuristic(model_text)
        if language_fallback and language_fallback[1] > language_prediction[1]:
            language_prediction = language_fallback
            language_heuristic_used = True
    elif not language_prediction:
        language_prediction = _language_heuristic(model_text)
        language_heuristic_used = language_prediction is not None
    document_prediction = _document_predict_for_language(
        model_text,
        language_prediction[0] if language_prediction else None,
    )

    fields_found = sum(bool(value) for value in (title, authors, doi, publication_year, source_name))
    metadata_confidence = min(0.98, 0.45 + fields_found * 0.10)
    publication = classify_publication_item(page_text, source_name, title)
    ranking = await lookup_quartile(issn or await resolve_issn_from_doi(doi), publication_year)
    if ranking["quartile"] and publication["publication_category"] == "ARTICLE":
        publication = classify_publication_item(
            f"{page_text} Scopus {ranking['quartile']}",
            source_name,
            title,
        )
    confidence = min(metadata_confidence, publication["confidence"])
    verified_quartile = ranking["quartile"] or publication.get("quartile")
    quartile_source = ranking["quartile_source"] or publication.get("quartile_source")
    ranking_warning = ranking["quartile_reason"] if ranking["quartile_status"] != "verified" else None
    model_parts = ["url-metadata-v1"]
    if language_prediction:
        model_parts.append("LanguageXLMR")
        if language_heuristic_used:
            model_parts.append("LanguageHeuristic")
    if document_prediction:
        model_parts.append("DocumentTypeXLMR")
    return {
        "source_url": url,
        "content_type": "text/html",
        # A scholarly URL is handled as a publication by the URL workflow;
        # the model-specific document class is returned separately.
        "document_type": "PUBLICATION",
        "document_label": document_prediction[0] if document_prediction else "JOURNAL_ARTICLE",
        "document_confidence": round(document_prediction[1], 4) if document_prediction else None,
        "document_model": document_prediction[2] if document_prediction else None,
        "language": language_prediction[0] if language_prediction else None,
        "language_confidence": round(language_prediction[1], 4) if language_prediction else None,
        "activity_type": "RESEARCH",
        "reference_table": publication["reference_table"],
        "publication_item_code": publication["publication_item_code"],
        "publication_item_label": publication["publication_item_label"],
        "publication_category": publication["publication_category"],
        "classification_reason": publication["classification_reason"],
        "suggested_rule_code": publication["suggested_rule_code"],
        "issn": ranking["issn"] or issn,
        "quartile": verified_quartile,
        "quartile_source": quartile_source,
        "quartile_year": ranking["quartile_year"],
        "quartile_provider": ranking["quartile_source"],
        "quartile_status": ranking["quartile_status"],
        "title": title,
        "authors": authors,
        "doi": doi,
        "publication_year": publication_year,
        "source_name": source_name,
        "classification": publication["publication_item_code"] or source_name,
        "confidence": round(confidence, 4),
        "needs_review": confidence < 0.70 or publication["needs_review"] or (publication["publication_item_code"] == "1.1" and ranking["quartile_status"] != "verified"),
        "model": "+".join(model_parts),
        "warnings": (["Some metadata fields could not be verified from the page"] if fields_found < 3 else [])
        + ([ranking_warning] if ranking_warning else []),
    }


async def _enrich_pdf_ranking(result: dict) -> dict:
    issn = result.get("issn") or await resolve_issn_from_doi(result.get("doi"))
    ranking = await lookup_quartile(issn, result.get("publication_year"))
    result["issn"] = ranking["issn"] or issn
    result["quartile_year"] = ranking["quartile_year"]
    result["quartile_status"] = ranking["quartile_status"]
    result["quartile_provider"] = ranking["quartile_source"]
    if ranking["quartile"] and result.get("publication_item_code") == "1.1":
        result["quartile"] = ranking["quartile"]
        result["quartile_source"] = ranking["quartile_source"]
        result["suggested_rule_code"] = QUARTILE_RULE_CODES[ranking["quartile"]]
        result["needs_review"] = False
    elif result.get("publication_item_code") == "1.1":
        result["needs_review"] = True
        warnings = result.setdefault("warnings", [])
        if ranking["quartile_reason"]:
            warnings.append(ranking["quartile_reason"])
    return result


async def _fetch_crossref_metadata(source_url: str, doi: str) -> dict:
    """Read DOI metadata without depending on a publisher's HTML page.

    Publisher pages commonly block automated requests or render metadata only
    in JavaScript. Crossref is the canonical DOI registry, so it is a stable
    fallback (and the preferred path for DOI links).
    """
    async with httpx.AsyncClient(
        timeout=12.0,
        follow_redirects=True,
        headers={"User-Agent": "AcademicEvidence/1.0 (mailto:academic-evidence@example.org)"},
    ) as client:
        response = await client.get(f"https://api.crossref.org/works/{quote(doi, safe='')}")
        response.raise_for_status()
        message = response.json().get("message", {})

    title = next((item.strip() for item in message.get("title", []) if isinstance(item, str) and item.strip()), None)
    authors = []
    for author in message.get("author", []) or []:
        if not isinstance(author, dict):
            continue
        name = " ".join(
            part.strip()
            for part in (author.get("given"), author.get("family"))
            if isinstance(part, str) and part.strip()
        )
        if name:
            authors.append(name)
    source_name = next(
        (item.strip() for item in message.get("container-title", []) if isinstance(item, str) and item.strip()),
        None,
    )
    publication_year = _crossref_year(message)
    issn = extract_issn(*(message.get("ISSN") or []))

    model_text = "\n".join(value for value in (title, source_name, " ".join(authors)) if value)
    language_prediction = _language_predict(model_text) or _language_heuristic(model_text)
    document_prediction = _document_predict_for_language(
        model_text,
        language_prediction[0] if language_prediction else None,
    )

    publication = classify_publication_item(
        f"{title or ''} {source_name or ''} DOI {doi} journal article",
        source_name,
        title,
    )
    ranking = await lookup_quartile(issn, publication_year)
    if ranking["quartile"] and publication["publication_category"] == "ARTICLE":
        publication = classify_publication_item(
            f"{title or ''} {source_name or ''} Scopus {ranking['quartile']}",
            source_name,
            title,
        )

    fields_found = sum(bool(value) for value in (title, authors, doi, publication_year, source_name))
    metadata_confidence = min(0.98, 0.50 + fields_found * 0.10)
    confidence = min(metadata_confidence, publication["confidence"])
    verified_quartile = ranking["quartile"] or publication.get("quartile")
    quartile_source = ranking["quartile_source"] or publication.get("quartile_source")
    ranking_warning = ranking["quartile_reason"] if ranking["quartile_status"] != "verified" else None
    model_parts = ["crossref-metadata-v1"]
    if language_prediction:
        model_parts.append("LanguageXLMR")
    if document_prediction:
        model_parts.append("DocumentTypeXLMR")

    return {
        "source_url": source_url,
        "content_type": "application/vnd.crossref+json",
        "document_type": "PUBLICATION",
        "document_label": document_prediction[0] if document_prediction else "JOURNAL_ARTICLE",
        "document_confidence": round(document_prediction[1], 4) if document_prediction else None,
        "document_model": document_prediction[2] if document_prediction else None,
        "language": language_prediction[0] if language_prediction else None,
        "language_confidence": round(language_prediction[1], 4) if language_prediction else None,
        "activity_type": "RESEARCH",
        "reference_table": publication["reference_table"],
        "publication_item_code": publication["publication_item_code"],
        "publication_item_label": publication["publication_item_label"],
        "publication_category": publication["publication_category"],
        "classification_reason": publication["classification_reason"],
        "suggested_rule_code": publication["suggested_rule_code"],
        "issn": ranking["issn"] or issn,
        "quartile": verified_quartile,
        "quartile_source": quartile_source,
        "quartile_year": ranking["quartile_year"],
        "quartile_provider": ranking["quartile_source"],
        "quartile_status": ranking["quartile_status"],
        "title": title,
        "authors": authors,
        "doi": message.get("DOI") or doi,
        "publication_year": publication_year,
        "source_name": source_name,
        "classification": publication["publication_item_code"] or source_name,
        "confidence": round(confidence, 4),
        "needs_review": confidence < 0.70
        or publication["needs_review"]
        or (publication["publication_item_code"] == "1.1" and ranking["quartile_status"] != "verified"),
        "model": "+".join(model_parts),
        "warnings": (["Metadata được lấy từ Crossref theo DOI."] if fields_found < 5 else [])
        + ([ranking_warning] if ranking_warning else []),
    }


async def fetch_url_metadata(url: str) -> dict:
    current = _safe_public_url(url)
    doi = _doi_from_url(current)
    if doi:
        try:
            return await _fetch_crossref_metadata(current, doi)
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            # Fall back to the publisher page when Crossref has no record.
            pass
    headers = {"User-Agent": "EvidenceMetadataBot/1.0 (+academic-evidence)"}
    async with httpx.AsyncClient(timeout=20.0, follow_redirects=False, headers=headers) as client:
        for _ in range(4):
            response = await client.get(current)
            if response.status_code in {301, 302, 303, 307, 308}:
                location = response.headers.get("location")
                if not location:
                    break
                current = _safe_public_url(urljoin(current, location))
                continue
            response.raise_for_status()
            if len(response.content) > 8 * 1024 * 1024:
                raise ValueError("Remote document is larger than 8 MB")
            content_type = response.headers.get("content-type", "").lower()
            if "application/pdf" in content_type or current.lower().split("?", 1)[0].endswith(".pdf"):
                result = await _enrich_pdf_ranking(analyze_pdf(response.content).model_dump())
                result.update({"source_url": current, "content_type": "application/pdf", "model": f"{result['model']}+url"})
                return result
            return await _extract_html(current, response.content)
    raise ValueError("Too many redirects while fetching URL")
