"""hub: one shared prospecting workflow for a sponsorship sales team.

    hub research data/research_feed.yaml        # add brands found by research, scored on shared criteria
    hub contacts data/enrichment_export.csv     # import decision-makers from an enrichment-tool export
    hub list                                    # the shortlist, with owners
    hub claim "Lumio Pay" --rep Sam             # one owner per brand; a second person is stopped
    hub who "Lumio Pay"                         # who is working it and what happened last
    hub draft "Lumio Pay" --rep Sam             # AI drafts, code checks, draft lands in Outlook
    hub sent "Lumio Pay" --rep Sam              # the salesperson sent it from Outlook
    hub outcome ana.ribeiro@lumiopay.example interested
    hub board --open                            # the team board
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from dotenv import load_dotenv

from . import board, claims, discover, draft, outlook
from .store import Store, now

ROOT = Path(__file__).resolve().parents[2]
DB = ROOT / "runs" / "hub.db"
OUTBOX = ROOT / "outbox"
PLAYBOOK = ROOT / "data" / "playbook.yaml"
OUTCOMES = ["interested", "meeting booked", "not now", "declined", "no reply"]


def store() -> Store:
    return Store(DB)


def cmd_reset(a, s, pb):
    s.db.close()
    DB.unlink(missing_ok=True)
    shutil.rmtree(OUTBOX, ignore_errors=True)
    print("Demo data cleared.")


def cmd_research(a, s, pb):
    for r in discover.ingest_research(s, a.feed, pb, found_by=a.rep or "team research"):
        flag = f"  CONFLICT: {r['conflict']}" if r["conflict"] else ("" if r["score"] >= pb["shortlist_min_score"] else "  (below threshold)")
        print(f"{'added  ' if r['new'] else 'updated'} {r['name']:<16} score {r['score']}{flag}")


def cmd_contacts(a, s, pb):
    r = discover.import_contacts(s, a.csv, pb)
    print(f"Kept {r['kept']} decision-makers; skipped {r['duplicates']} duplicate(s) already on the list.")
    for x in r["not_decision_makers"]:
        print(f"  not a decision-maker, skipped: {x}")
    for x in r["unknown_brand"]:
        print(f"  brand not on the list, skipped: {x}")


def cmd_list(a, s, pb):
    for b in discover.shortlist(s, pb):
        print(f"{b['name']:<16} score {b['score']}  {'owner: ' + b['owner'] if b['owner'] else 'free to claim'}")


def cmd_claim(a, s, pb):
    r = claims.claim(s, a.brand, a.rep, pb["claim_expires_days"])
    print(("OK: " if r.ok else "STOPPED: ") + r.message)
    return 0 if r.ok else 1


def cmd_who(a, s, pb):
    b = s.brand(a.brand)
    print(claims.who_is_working(s, b["domain"]) if b else f"'{a.brand}' isn't on the shared list.")


def cmd_draft(a, s, pb):
    b = s.brand(a.brand)
    if not b:
        raise SystemExit(f"'{a.brand}' isn't on the shared list.")
    if b["owner"] != a.rep:
        raise SystemExit(f"Claim {b['name']} first (hub claim \"{b['name']}\" --rep {a.rep}). {claims.who_is_working(s, b['domain'])}")
    people = s.q("SELECT * FROM contacts WHERE brand_domain = ?" + (" AND email = ?" if a.contact else ""),
                 *([b["domain"], a.contact.lower()] if a.contact else [b["domain"]]))
    if not people:
        raise SystemExit(f"No decision-makers for {b['name']} yet. Import contacts first.")
    for c in people[: a.max]:
        if s.one("SELECT 1 FROM outreach WHERE contact_email = ?", c["email"]):
            print(f"skip {c['name']}: already contacted ({claims.who_is_working(s, b['domain'])})")
            continue
        r = draft.write(b, c, a.rep, pb)
        if not r.draft:
            print(f"{c['name']}: no draft ({'; '.join(r.problems)})")
            continue
        status = "draft"
        s.run("""INSERT INTO outreach(brand_domain, contact_email, rep, subject, body, angle, problems, status,
                 created_at, cost_usd) VALUES (?,?,?,?,?,?,?,?,?,?)""", b["domain"], c["email"], a.rep, r.draft.subject,
              r.draft.body, r.draft.angle, json.dumps(r.problems), status, now(), r.cost_usd)
        s.run("UPDATE brands SET last_activity = ? WHERE domain = ?", now(), b["domain"])
        s.event("drafted", a.rep, b["domain"], contact=c["email"], problems=len(r.problems), cost_usd=r.cost_usd)
        print(f"\n=== To {c['name']} ({c['title']})   ${r.cost_usd}")
        print(f"Subject: {r.draft.subject}\n\n{r.draft.body}\n")
        for p in r.problems:
            print(f"  FIX before sending: {p}")
        for w in r.warnings:
            print(f"  check: {w}")
        if r.problems:
            print("  Not placed in Outlook: fix the problems or redraft.")
            continue
        sender = f"{a.rep} <{a.rep.lower()}@portoverde.example>"
        if os.environ.get("GRAPH_TOKEN"):
            mid = outlook.graph_create_draft(os.environ["GRAPH_TOKEN"], c["name"], c["email"], r.draft.subject, r.draft.body)
            print(f"  In {a.rep}'s Outlook Drafts (message {mid[:12]}...). Review it and press Send.")
        else:
            p = outlook.write_eml(OUTBOX / a.rep, sender, c["name"], c["email"], r.draft.subject, r.draft.body)
            print(f"  Outlook draft: {p.relative_to(ROOT)} (opens in Outlook with a Send button)")


def cmd_sent(a, s, pb):
    b = s.brand(a.brand)
    rows = s.q("SELECT * FROM outreach WHERE brand_domain = ? AND rep = ? AND status = 'draft' AND problems = '[]'",
               b["domain"], a.rep)
    for o in rows:
        s.run("UPDATE outreach SET status = 'sent', sent_at = ? WHERE id = ?", now(), o["id"])
        s.event("sent", a.rep, b["domain"], contact=o["contact_email"])
    s.run("UPDATE brands SET last_activity = ? WHERE domain = ?", now(), b["domain"])
    print(f"Marked {len(rows)} email(s) to {b['name']} as sent by {a.rep}.")


def cmd_outcome(a, s, pb):
    o = s.one("SELECT * FROM outreach WHERE contact_email = ? ORDER BY created_at DESC LIMIT 1", a.email.lower())
    if not o:
        raise SystemExit("No outreach to that address.")
    s.run("UPDATE outreach SET outcome = ?, outcome_at = ? WHERE id = ?", a.outcome, now(), o["id"])
    s.run("UPDATE brands SET last_activity = ? WHERE domain = ?", now(), o["brand_domain"])
    s.event("outcome", o["rep"], o["brand_domain"], contact=a.email, outcome=a.outcome)
    print(f"Logged '{a.outcome}' for {a.email}; the whole team can see it on the board.")


def cmd_board(a, s, pb):
    p = board.render(s, pb, ROOT / "runs" / "board.html")
    print(f"Board: {p}")
    if a.open:
        subprocess.run(["open", str(p)], check=False)


def cmd_report(a, s, pb):
    d = s.q("SELECT * FROM outreach")
    if not d:
        print("No drafts yet.")
        return
    passed = sum(o["problems"] == "[]" for o in d)
    cost = sum(o["cost_usd"] for o in d)
    print(f"Drafts: {len(d)}; passed checks first time: {passed} ({passed / len(d):.0%}); AI cost ${cost:.3f} "
          f"(${cost / len(d):.4f} per draft)")
    blocked = len(s.q("SELECT 1 FROM events WHERE kind = 'duplicate_blocked'"))
    print(f"Duplicate approaches stopped: {blocked}")


def main() -> int:
    load_dotenv(ROOT / ".env")
    ap = argparse.ArgumentParser(prog="hub", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("reset")
    p = sub.add_parser("research"); p.add_argument("feed"); p.add_argument("--rep")
    p = sub.add_parser("contacts"); p.add_argument("csv")
    sub.add_parser("list")
    for name in ("claim", "sent"):
        p = sub.add_parser(name); p.add_argument("brand"); p.add_argument("--rep", required=True)
    p = sub.add_parser("who"); p.add_argument("brand")
    p = sub.add_parser("draft"); p.add_argument("brand"); p.add_argument("--rep", required=True)
    p.add_argument("--contact"); p.add_argument("--max", type=int, default=2, help="most drafts per run (cost control)")
    p = sub.add_parser("outcome"); p.add_argument("email"); p.add_argument("outcome", choices=OUTCOMES)
    p = sub.add_parser("board"); p.add_argument("--open", action="store_true")
    sub.add_parser("report")
    a = ap.parse_args()
    pb = discover.load_playbook(PLAYBOOK)
    return globals()[f"cmd_{a.cmd}"](a, store(), pb) or 0


if __name__ == "__main__":
    sys.exit(main())
