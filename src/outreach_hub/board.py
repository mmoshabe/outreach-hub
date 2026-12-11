"""The team board: one page showing every brand, who owns it, what was sent and what came back."""

from __future__ import annotations

import html
import json
from collections import defaultdict
from pathlib import Path

from .store import Store, now

CSS = """
:root{--bg:#f7f7f5;--card:#fff;--ink:#1d1d1b;--muted:#6b6b66;--line:#e4e3de;--accent:#1f5f8b;--ok:#2e7d4f;--warn:#a15c00;--bad:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#161615;--card:#1f1f1d;--ink:#ecebe6;--muted:#a3a29b;--line:#34332f;--accent:#7cb8e4;--ok:#6fcf97;--warn:#f2b45c;--bad:#f28b82}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
main{max-width:1100px;margin:0 auto;padding:24px 16px 48px}h1{font-size:24px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 10px}
.sub{color:var(--muted);margin:0 0 20px}.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.kpi{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px}.kpi b{display:block;font-size:26px}.kpi span{color:var(--muted);font-size:13px}
.wrap{overflow-x:auto;background:var(--card);border:1px solid var(--line);border-radius:10px}
table{border-collapse:collapse;width:100%;min-width:640px}th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);font-weight:600}tr:last-child td{border-bottom:0}
.tag{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;border:1px solid var(--line)}
.ok{color:var(--ok)}.warn{color:var(--warn)}.bad{color:var(--bad)}.muted{color:var(--muted)}small{color:var(--muted)}
"""

OUTCOME_CLASS = {"interested": "ok", "meeting booked": "ok", "not now": "warn", "no reply": "muted", "declined": "bad"}


def _e(x) -> str:
    return html.escape(str(x if x is not None else ""))


def render(store: Store, playbook: dict, path: str | Path) -> Path:
    brands = store.q("SELECT * FROM brands ORDER BY (conflict IS NOT NULL), score DESC, name")
    out = store.q("""SELECT o.*, c.name AS cname, c.title AS ctitle, b.name AS bname FROM outreach o
                     JOIN contacts c ON c.email = o.contact_email JOIN brands b ON b.domain = o.brand_domain
                     ORDER BY o.created_at DESC""")
    blocked = store.q("SELECT e.*, b.name AS bname FROM events e LEFT JOIN brands b ON b.domain = e.brand_domain "
                      "WHERE kind = 'duplicate_blocked' ORDER BY e.at DESC")
    sent = [o for o in out if o["status"] == "sent"]
    replied = [o for o in sent if o["outcome"] in ("interested", "meeting booked", "not now", "declined")]
    contacts = {r["brand_domain"]: r["n"] for r in store.q("SELECT brand_domain, COUNT(*) n FROM contacts GROUP BY brand_domain")}
    labels = {k: v["label"] for k, v in playbook["signals"].items()}

    kpis = [(sum(1 for b in brands if b["score"] >= playbook["shortlist_min_score"] and not b["conflict"]), "brands on the shortlist"),
            (sum(1 for b in brands if b["owner"]), "brands with an owner"),
            (len(out), "AI drafts"), (len(sent), "emails sent by a person"),
            (len(replied), "replies"), (len(blocked), "duplicate approaches stopped")]

    rows = []
    for b in brands:
        reasons = json.loads(b["reasons"])
        if b["conflict"]:
            status = f'<span class="bad">Conflict: {_e(b["conflict"])}</span>'
        elif b["score"] < playbook["shortlist_min_score"]:
            status = '<span class="muted">Below threshold</span>'
        else:
            status = f'<b>{_e(b["owner"])}</b><br><small>since {_e(b["claimed_at"][:10])}</small>' if b["owner"] else '<span class="ok">Free to claim</span>'
        rows.append(f"<tr><td><b>{_e(b['name'])}</b><br><small>{_e(b['industry'])} · {_e(b['hq'])}</small></td>"
                    f"<td>{b['score']}</td><td>{'<br>'.join(_e(r) for r in reasons) or '<span class=muted>none</span>'}</td>"
                    f"<td>{contacts.get(b['domain'], 0)}</td><td>{status}</td></tr>")

    orows = []
    for o in out:
        probs = json.loads(o["problems"])
        check = f'<span class="bad">{_e(probs[0])}</span>' if probs else '<span class="ok">passed</span>'
        oc = o["outcome"] or ("awaiting reply" if o["status"] == "sent" else "draft in Outlook")
        orows.append(f"<tr><td>{_e(o['bname'])}</td><td>{_e(o['cname'])}<br><small>{_e(o['ctitle'])}</small></td>"
                     f"<td>{_e(o['rep'])}</td><td>{_e(o['subject'])}<br><small>angle: {_e(labels.get(o['angle'], o['angle']))}</small></td>"
                     f"<td>{check}</td><td><span class='{OUTCOME_CLASS.get(o['outcome'] or '', 'muted')}'>{_e(oc)}</span></td></tr>")

    by_angle = defaultdict(lambda: [0, 0])
    for o in sent:
        by_angle[o["angle"]][0] += 1
        by_angle[o["angle"]][1] += o["outcome"] in ("interested", "meeting booked")
    arows = [f"<tr><td>{_e(labels.get(a, a))}</td><td>{s}</td><td>{p}</td><td>{p / s:.0%}</td></tr>"
             for a, (s, p) in sorted(by_angle.items(), key=lambda kv: -kv[1][1] / kv[1][0])]

    brows = [f"<tr><td>{_e(e['at'][:16].replace('T', ' '))}</td><td>{_e(e['rep'])}</td><td>{_e(e['bname'])}</td>"
             f"<td>already owned by {_e(json.loads(e['detail']).get('owner'))}</td></tr>" for e in blocked]

    def table(head, body, empty):
        if not body:
            return f'<p class="muted">{empty}</p>'
        return f'<div class="wrap"><table><tr>{"".join(f"<th>{h}</th>" for h in head)}</tr>{"".join(body)}</table></div>'

    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Team Prospect Board</title><style>{CSS}</style></head><body><main>
<h1>Team prospect board: {_e(playbook['property']['name'])}</h1>
<p class="sub">Proof of concept: fictional brands, people and replies. Updated {_e(now()[:16].replace('T', ' '))} UTC.</p>
<div class="kpis">{"".join(f'<div class="kpi"><b>{n}</b><span>{_e(l)}</span></div>' for n, l in kpis)}</div>
<h2>Brands, scored on the team's shared criteria</h2>
{table(["Brand", "Score", "Why", "Decision-makers", "Owner"], rows, "No brands yet.")}
<h2>Outreach</h2>
{table(["Brand", "To", "From", "Email", "Checks", "Outcome"], orows, "No outreach yet.")}
<h2>What's working: positive replies by opening angle</h2>
{table(["Opening angle", "Sent", "Positive replies", "Rate"], arows, "No sent emails yet.")}
<h2>Duplicate approaches stopped</h2>
{table(["When", "Who tried", "Brand", "Why stopped"], brows, "None yet.")}
</main></body></html>"""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(page)
    return path
