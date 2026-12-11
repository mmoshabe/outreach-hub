"""One owner per brand: the check that stops two people approaching the same company."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .store import Store, now


@dataclass
class ClaimResult:
    ok: bool
    message: str


def _days_since(ts: str | None) -> float:
    if not ts:
        return 1e9
    return (datetime.now(timezone.utc) - datetime.fromisoformat(ts)).total_seconds() / 86400


def who_is_working(store: Store, domain: str) -> str:
    """A plain sentence: who owns the brand, since when, and the last contact made."""
    b = store.brand(domain)
    if not b or not b["owner"]:
        return "Nobody is working this brand yet."
    last = store.one("""SELECT o.*, c.name AS cname, c.title AS ctitle FROM outreach o
                        JOIN contacts c ON c.email = o.contact_email
                        WHERE o.brand_domain = ? ORDER BY o.created_at DESC LIMIT 1""", domain)
    msg = f"{b['owner']} has been working {b['name']} since {b['claimed_at'][:10]}"
    if last:
        did = {"draft": "drafted an email to", "sent": "emailed"}.get(last["status"], "contacted")
        msg += f"; last activity: {did} {last['cname']} ({last['ctitle']}) on {last['created_at'][:10]}"
        if last["outcome"]:
            msg += f", outcome: {last['outcome']}"
    return msg + "."


def claim(store: Store, key: str, rep: str, expires_days: int = 60) -> ClaimResult:
    b = store.brand(key)
    if not b:
        return ClaimResult(False, f"'{key}' isn't on the shared list. Add it through research first.")
    if b["conflict"]:
        return ClaimResult(False, f"{b['name']} has a conflict: {b['conflict']}. Talk to the partnerships lead first.")
    if b["owner"] and b["owner"] != rep and _days_since(b["last_activity"] or b["claimed_at"]) < expires_days:
        store.event("duplicate_blocked", rep, b["domain"], owner=b["owner"])
        return ClaimResult(False, f"Already taken. {who_is_working(store, b['domain'])} "
                                  f"Ask {b['owner']} before approaching anyone there.")
    if b["owner"] == rep:
        return ClaimResult(True, f"You already own {b['name']}.")
    previous = b["owner"]
    store.run("UPDATE brands SET owner = ?, claimed_at = ?, last_activity = ? WHERE domain = ?",
              rep, now(), now(), b["domain"])
    store.event("claimed", rep, b["domain"], released_from=previous)
    note = f" (released from {previous} after {expires_days} days without activity)" if previous else ""
    return ClaimResult(True, f"{rep} now owns {b['name']}{note}.")


def release_stale(store: Store, expires_days: int = 60) -> list[str]:
    out = []
    for b in store.q("SELECT * FROM brands WHERE owner IS NOT NULL"):
        if _days_since(b["last_activity"] or b["claimed_at"]) >= expires_days:
            store.run("UPDATE brands SET owner = NULL, claimed_at = NULL WHERE domain = ?", b["domain"])
            store.event("released", b["owner"], b["domain"], reason=f"no activity for {expires_days} days")
            out.append(b["name"])
    return out
