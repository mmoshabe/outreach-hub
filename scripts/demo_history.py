"""Add (or remove) nine months of fictional outreach history so the portal's Metrics, Reports and Targets have
something to chart in a demo org.

    python3 scripts/demo_history.py            # add it (refuses if it is already there)
    python3 scripts/demo_history.py --remove   # delete every record it added

Uses the Salesforce CLI's login for the org alias in SF_TARGET_ORG (default "prospector"); no token is printed.

What it adds, all fictional and tagged "[demo history]" in Description:
  - brands (Accounts) with a research date, score, signal, industry and country, but no website and no contacts,
    so discovery, research and the drafting workflow can't email anyone at them;
  - one or two deals per approached brand, for Porto Verde FC or Bayview Breakers, with a start date and stage;
  - completed outreach tasks: emails sent (and follow-ups), replies with outcomes, and "already in conversation"
    intros. None has a Gmail thread, so the reply checker ignores them.
Charts date these by their own date fields (task date, research date, deal start), since Salesforce stamps
CreatedDate itself.
"""

import datetime as dt
import json
import os
import random
import subprocess
import sys
import urllib.parse

TAG = "[demo history]"
NOTE = f"{TAG} Fictional record added to fill the analytics charts. Remove with scripts/demo_history.py --remove."
ORG = os.environ.get("SF_TARGET_ORG", "prospector")
TODAY = dt.date.today()
START = dt.date(TODAY.year, TODAY.month, 1) - dt.timedelta(days=255)  # about nine months back

BRANDS = [
    ("Northwind Mobility", "Electric vehicles", "United States", "us_expansion"),
    ("Kestrel Pay", "Payments", "United Kingdom", "funding"),
    ("Lumen Health", "Digital health", "Germany", "global_growth"),
    ("Harbor & Pine", "Outdoor apparel", "Canada", "marketing_push"),
    ("Quillstone Insurance", "Insurance", "Australia", "us_expansion"),
    ("Velora Coffee", "Food and beverage", "Brazil", "global_growth"),
    ("Arcadia Cloud", "Software", "Singapore", "ipo"),
    ("Brightwater Energy", "Renewable energy", "Spain", "marketing_push"),
    ("Tidewell Travel", "Travel", "Portugal", "global_growth"),
    ("Solace Sleep", "Consumer goods", "United States", "funding"),
    ("Corvid Games", "Video games", "Sweden", "us_expansion"),
    ("Meridian Freight", "Logistics", "Netherlands", "global_growth"),
    ("Juniper Telecom", "Telecoms", "South Africa", "marketing_push"),
    ("Atlas Robotics", "Industrial technology", "Japan", "ipo"),
    ("Saffron Kitchens", "Food delivery", "United Kingdom", "funding"),
    ("Polar Peak Water", "Beverages", "Norway", "marketing_push"),
    ("Cobalt Trading", "Online brokerage", "Australia", "us_expansion"),
    ("Ember Fitness", "Fitness", "United States", "funding"),
    ("Silverline Hotels", "Hospitality", "United Arab Emirates", "global_growth"),
    ("Fernway Fashion", "Fashion", "Italy", "marketing_push"),
    ("Nimbus Security", "Cybersecurity", "Israel", "ipo"),
    ("Orchid Beauty", "Beauty", "South Korea", "us_expansion"),
    ("Granite Bank", "Banking", "Ireland", "funding"),
    ("Wavecrest Audio", "Consumer electronics", "Denmark", "global_growth"),
    ("Redwood Analytics", "Software", "United States", "ipo"),
    ("Maple & Moss Foods", "Food and beverage", "New Zealand", "marketing_push"),
]
ISO = {"United States": "US", "United Kingdom": "GB", "Germany": "DE", "Canada": "CA", "Australia": "AU", "Brazil": "BR",
       "Singapore": "SG", "Spain": "ES", "Portugal": "PT", "Sweden": "SE", "Netherlands": "NL", "South Africa": "ZA",
       "Japan": "JP", "Norway": "NO", "United Arab Emirates": "AE", "Italy": "IT", "Israel": "IL", "South Korea": "KR",
       "Ireland": "IE", "Denmark": "DK", "New Zealand": "NZ"}
SIGNAL_TEXT = {
    "us_expansion": "Announced plans to grow its US business over the next two years (fictional).",
    "funding": "Raised a large funding round this year (fictional).",
    "global_growth": "Revenue outside its home market grew strongly last year (fictional).",
    "marketing_push": "Launched a new brand campaign and is hiring a sponsorship lead (fictional).",
    "ipo": "Reported to be preparing a stock-market listing (fictional).",
}
CLIENTS = {"Porto Verde FC": ["Mosh", "Sam"], "Bayview Breakers": ["Priya"]}
TIERS = ["Founding Partner - Technology", "Founding Partner - Hospitality", "Founding Partner - Mobility", "Community Programme"]
FIRST = ["Ava", "Liam", "Noah", "Mia", "Ethan", "Zara", "Leo", "Isla", "Omar", "Nina", "Kai", "Lena"]
LAST = ["Hart", "Okafor", "Silva", "Novak", "Reyes", "Lund", "Byrne", "Tan", "Moreau", "Adler"]


class SF:
    """Calls the REST API through the Salesforce CLI (`sf api request rest`), which handles the login."""
    def __init__(self, org):
        self.org = org

    def call(self, method, path, body=None):
        cmd = ["sf", "api", "request", "rest", f"/services/data/v62.0{path}", "-X", method, "-o", self.org]
        tmp = None
        if body is not None:
            import tempfile
            tmp = tempfile.NamedTemporaryFile("w", suffix=".json", delete=False)
            json.dump(body, tmp)
            tmp.close()
            cmd += ["-b", "@" + tmp.name]
        try:
            r = subprocess.run(cmd, capture_output=True, text=True)
        finally:
            if tmp:
                os.unlink(tmp.name)
        if r.returncode:
            raise SystemExit(f"{method} {path.split('?')[0]} failed: {r.stdout[:800]} {r.stderr[-400:]}")
        return json.loads(r.stdout) if r.stdout.strip() else None

    def query(self, soql):
        out, res = [], self.call("GET", "/query?q=" + urllib.parse.quote(soql))
        while True:
            out += res["records"]
            if res.get("done", True):
                return out
            res = self.call("GET", res["nextRecordsUrl"].split("/v62.0")[1])

    def create(self, sobject, rows):
        ids = []
        for i in range(0, len(rows), 200):
            res = self.call("POST", "/composite/sobjects", {"allOrNone": True, "records": [{"attributes": {"type": sobject}, **r} for r in rows[i:i + 200]]})
            bad = [r for r in res if not r["success"]]
            if bad:
                real = [e for r in bad for e in r["errors"] if e["statusCode"] != "ALL_OR_NONE_OPERATION_ROLLED_BACK"]
                raise SystemExit(f"{sobject}: {real[:2] or bad[0]['errors']}")
            ids += [r["id"] for r in res]
        return ids

    def delete(self, ids):
        for i in range(0, len(ids), 200):
            self.call("DELETE", "/composite/sobjects?allOrNone=false&ids=" + ",".join(ids[i:i + 200]))


def tagged(sf, sobject, extra=""):
    return [r["Id"] for r in sf.query(f"SELECT Id, Description FROM {sobject}{extra}") if TAG in (r.get("Description") or "")]


def remove(sf):
    tasks = tagged(sf, "Task")
    deals = tagged(sf, "Opportunity")
    brands = tagged(sf, "Account", " WHERE Prospect_Score__c != null")
    for ids in (tasks, deals, brands):
        sf.delete(ids)
    print(f"Removed {len(tasks)} tasks, {len(deals)} deals and {len(brands)} brands tagged {TAG}.")


def day(d):
    return min(d, TODAY).isoformat()


def add(sf):
    if tagged(sf, "Account", " WHERE Prospect_Score__c != null"):
        raise SystemExit("Demo history is already in this org. Run with --remove first to replace it.")
    rnd = random.Random(26)
    clients = {r["Name"]: r["Id"] for r in sf.query("SELECT Id, Name FROM Client__c")}
    missing = [c for c in CLIENTS if c not in clients]
    if missing:
        raise SystemExit(f"Clients not found: {missing}")
    span = (TODAY - START).days

    # Brands: discovery picks up over time (more recent months are busier).
    plan = []
    for name, industry, country, signal in BRANDS:
        found = START + dt.timedelta(days=int(span * rnd.random() ** 0.7))
        rep = rnd.choice(["Mosh", "Sam", "Priya"])
        plan.append(dict(name=name, found=found, rep=rep, signal=signal, row={
            "Name": name, "Industry": industry, "BillingCountryCode": ISO[country], "Prospect_Score__c": rnd.randint(4, 9),
            "Prospect_Signals__c": f"[{signal}] {SIGNAL_TEXT[signal]}", "Research_Status__c": "Approved",
            "Reviewed_By__c": "Sales manager", "Last_Researched__c": day(found), "Sales_Rep__c": rep,
            "Claimed_On__c": day(found + dt.timedelta(days=2)), "Description": NOTE}))
    for b, bid in zip(plan, sf.create("Account", [b["row"] for b in plan])):
        b["id"] = bid

    deals, tasks = [], []
    for b in plan:
        if (TODAY - b["found"]).days < 4 or rnd.random() < 0.2:
            continue  # discovered, not approached yet
        options = [c for c, reps in CLIENTS.items() if b["rep"] in reps] or ["Porto Verde FC"]
        if rnd.random() < 0.3:
            options = list(CLIENTS)
        for client in options:
            start = b["found"] + dt.timedelta(days=rnd.randint(2, 14))
            if start >= TODAY:
                continue
            age = (TODAY - start).days
            emails = [start + dt.timedelta(days=k * rnd.randint(6, 10)) for k in range(rnd.randint(1, 3))]
            emails = [e for e in emails if e <= TODAY]
            # How far it got: older deals had time to move.
            roll = rnd.random()
            reply = None if roll < 0.45 or age < 5 else rnd.choices(["Interested", "Not now", "Declined", "Out of office"], [5, 2, 2, 1])[0]
            stage = "Outreach"
            if reply == "Interested":
                stage = rnd.choices(["Discovery Meeting", "Valuation", "Proposal", "Negotiation", "Contracted", "Lost"],
                                    [3, 2, 2, 1, 2 if age > 45 else 0, 1])[0]
            elif reply == "Declined":
                stage = "Lost"
            close = start + dt.timedelta(days=rnd.randint(30, 80))
            if stage in ("Contracted", "Lost"):
                close = min(close, TODAY)
            else:
                close = max(close, TODAY + dt.timedelta(days=30))
            row = {"Name": f"{b['name']} - {client}", "AccountId": b["id"], "Client__c": clients[client], "StageName": stage,
                   "Sales_Rep__c": b["rep"], "Started_On__c": day(start), "CloseDate": close.isoformat(), "Description": NOTE}
            if stage not in ("Outreach", "Lost"):
                row["Partnership_Tier__c"] = rnd.choice(TIERS)
            if stage in ("Valuation", "Proposal", "Negotiation", "Contracted"):
                row["Amount"] = rnd.randrange(120_000, 900_000, 10_000)
            deals.append(dict(row=row, brand=b, client=client, emails=emails, reply=reply))

    for d, did in zip(deals, sf.create("Opportunity", [d["row"] for d in deals])):
        b, client = d["brand"], d["client"]
        for k, e in enumerate(d["emails"]):
            subj = f"Sent: {b['name']} and {client}" if k == 0 else f"Sent: follow-up {k} to {b['name']} for {client}"
            tasks.append({"Subject": subj, "Status": "Completed", "ActivityDate": day(e), "Outreach_Status__c": "Sent",
                          "Lead_Angle__c": b["signal"], "WhatId": did, "Priority": "Normal", "Description": NOTE})
        if d["reply"]:
            when = d["emails"][-1] + dt.timedelta(days=rnd.randint(1, 6))
            if when <= TODAY:
                tasks.append({"Subject": f"Replied ({d['reply']}): {client} and {b['name']}", "Status": "Completed", "ActivityDate": day(when),
                              "Outreach_Status__c": "Replied", "Reply_Outcome__c": d["reply"], "Lead_Angle__c": b["signal"],
                              "WhatId": did, "Priority": "Normal", "Description": NOTE})
        if rnd.random() < 0.15:
            who = f"{rnd.choice(FIRST)} {rnd.choice(LAST)}"
            tasks.append({"Subject": f"Already in conversation: ask for an intro to {who}", "Status": "Completed",
                          "ActivityDate": day(d["emails"][0] - dt.timedelta(days=1)), "WhatId": did, "Priority": "Normal", "Description": NOTE})
    sf.create("Task", tasks)
    print(f"Added {len(plan)} brands, {len(deals)} deals and {len(tasks)} tasks ({START} to {TODAY}), tagged {TAG}.")


if __name__ == "__main__":
    sf = SF(ORG)
    remove(sf) if "--remove" in sys.argv else add(sf)
