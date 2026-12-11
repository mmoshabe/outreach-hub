"""Score brands against the team's shared criteria, and keep only decision-makers from enrichment exports."""

from __future__ import annotations

import csv
import json
from pathlib import Path

import yaml

from .store import Store, now


def load_playbook(path: str | Path) -> dict:
    return yaml.safe_load(Path(path).read_text())


def score(brand: dict, playbook: dict) -> tuple[int, list[str], str | None]:
    """Each signal counts once, however many facts support it. A partner-category clash is a conflict."""
    signals = playbook["signals"]
    seen = {f["signal"] for f in brand["facts"] if f["signal"] in signals}
    total = sum(signals[s]["weight"] for s in seen)
    reasons = [f"{signals[s]['label']} (+{signals[s]['weight']})" for s in sorted(seen, key=lambda s: -signals[s]["weight"])]
    industry = brand.get("industry", "").lower()
    clash = next((c for c in playbook["property"]["existing_partner_categories"] if c in industry), None)
    conflict = f"Clashes with the property's existing {clash} partner" if clash else None
    return total, reasons, conflict


def ingest_research(store: Store, feed_path: str | Path, playbook: dict, found_by: str = "team research") -> list[dict]:
    """Add or refresh brands from research output. A brand already on the list is updated, never duplicated."""
    added = []
    for b in yaml.safe_load(Path(feed_path).read_text()):
        total, reasons, conflict = score(b, playbook)
        existing = store.brand(b["domain"])
        store.run("""INSERT INTO brands(domain, name, industry, hq, facts, score, reasons, conflict, found_by)
                     VALUES (?,?,?,?,?,?,?,?,?)
                     ON CONFLICT(domain) DO UPDATE SET facts=excluded.facts, score=excluded.score,
                     reasons=excluded.reasons, conflict=excluded.conflict""",
                  b["domain"], b["name"], b.get("industry"), b.get("hq"), json.dumps(b["facts"]), total,
                  json.dumps(reasons), conflict, found_by)
        added.append({"name": b["name"], "score": total, "conflict": conflict, "new": existing is None})
    store.event("research_ingested", detail_count=len(added))
    return added


def is_decision_maker(title: str, playbook: dict) -> bool:
    t = title.lower().replace("&", " ")
    words = set(t.replace(",", " ").split())
    for d in playbook["decision_maker_titles"]:
        if (" " in d and d in t) or d in words:
            return True
    return False


def import_contacts(store: Store, csv_path: str | Path, playbook: dict) -> dict:
    """Import an enrichment-tool export. Keeps decision-makers only; one record per email address."""
    kept, skipped_role, duplicates, unknown_brand = 0, [], 0, []
    for row in csv.DictReader(Path(csv_path).open()):
        email = row["email"].strip().lower()
        if not store.brand(row["brand_domain"]):
            unknown_brand.append(email)
            continue
        if not is_decision_maker(row["title"], playbook):
            skipped_role.append(f"{row['name']} ({row['title']})")
            continue
        if store.one("SELECT 1 FROM contacts WHERE email = ?", email):
            duplicates += 1
            continue
        store.run("INSERT INTO contacts(email, brand_domain, name, title, source) VALUES (?,?,?,?,?)",
                  email, row["brand_domain"], row["name"].strip(), row["title"].strip(),
                  f"enrichment export by {row.get('exported_by') or 'unknown'}")
        kept += 1
    store.event("contacts_imported", kept=kept, duplicates=duplicates, not_decision_makers=len(skipped_role))
    return {"kept": kept, "duplicates": duplicates, "not_decision_makers": skipped_role, "unknown_brand": unknown_brand}


def shortlist(store: Store, playbook: dict) -> list:
    return store.q("SELECT * FROM brands WHERE score >= ? AND conflict IS NULL ORDER BY score DESC, name",
                   playbook["shortlist_min_score"])
