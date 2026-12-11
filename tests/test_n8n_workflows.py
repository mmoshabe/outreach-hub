"""Offline checks of the n8n workflows: wiring, credentials, and the Code nodes run under Node with stubbed inputs."""

import importlib.util
import json
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("bw", ROOT / "n8n" / "build_workflows.py")
bw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bw)
WORKFLOWS = {w["id"]: w for w in (bw.setup(), bw.discovery(), bw.contacts(), bw.drafts(), bw.replies())}
node_bin = shutil.which("node")


def code_of(wf, name):
    return next(n for n in WORKFLOWS[wf]["nodes"] if n["name"] == name)["parameters"]["jsCode"]


def run_js(js, input_items, refs=None):
    """Run a Code node body with $input and $('Node') stubbed; returns its output items' json."""
    harness = f"""
const refs = {json.dumps(refs or {})};
const wrap = a => ({{ all: () => a.map(j => ({{ json: j }})), first: () => ({{ json: a[0] }}) }});
const $input = wrap({json.dumps(input_items)});
const $ = n => {{ if (!(n in refs)) throw new Error('no ref ' + n); return wrap(refs[n]); }};
(async () => {{ const r = await (async () => {{ {js} }})(); console.log(JSON.stringify(r.map(x => x.json))); }})()
  .catch(e => {{ console.error(e.stack); process.exit(1); }});
"""
    r = subprocess.run([node_bin, "-e", harness], capture_output=True, text=True, timeout=30)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def test_every_connection_points_at_a_real_node():
    for w in WORKFLOWS.values():
        names = {n["name"] for n in w["nodes"]}
        for src, outs in w["connections"].items():
            assert src in names, (w["id"], src)
            for branch in outs["main"]:
                for c in branch:
                    assert c["node"] in names, (w["id"], c["node"])


def test_nothing_sends_email_and_claude_never_gets_salesforce_credentials():
    for w in WORKFLOWS.values():
        for n in w["nodes"]:
            url = n["parameters"].get("url", "")
            assert "messages/send" not in url, "drafts only: a person sends"
            if "api.anthropic.com" in url:
                assert "credentials" not in n
            if "my.salesforce.com" in url or "/services/data/" in url:
                assert "salesforceJwtApi" in n["credentials"]


pytestmark = pytest.mark.skipif(not node_bin, reason="node not installed")

FACTS = ("[us_expansion] Plans to launch its consumer app in the US in 2027 (https://lumiopay.example/press/us-launch)\n"
         "[global_growth] Grew to 9 million users across Europe and Latin America (https://lumiopay.example/about)")
GOOD = ("Hi Ana,\n\nLumio Pay's plan to launch its consumer app in the US in 2027 caught our attention. Porto Verde FC "
        "is broadcast in 120 countries, including the US, and a digital partnership could introduce Lumio Pay to a "
        "large, loyal audience there before launch, alongside the 9 million users you already have across Europe and "
        "Latin America. We would work with you on how that exposure is measured, so the case is clear from the "
        "start. Would you be open to a 20-minute introductory call in the next few weeks to explore whether there is "
        "a fit?\n\nBest regards,\nSam\nPartnerships, Porto Verde FC")


def claude_reply(obj, model="claude-sonnet-5-5"):
    return {"model": model, "stop_reason": "end_turn", "usage": {"input_tokens": 1000, "output_tokens": 300},
            "content": [{"type": "text", "text": json.dumps(obj)}]}


def plan(contacts, tasks=()):
    accs = [{"Id": "001A", "Name": "Lumio Pay", "Industry": "fintech", "Prospect_Signals__c": FACTS, "Sales_Rep__c": "Sam",
             "Contacts": {"records": contacts}, "Tasks": {"records": [{"WhoId": t} for t in tasks]} if tasks else None}]
    return run_js(code_of("outreachDrafts", "Plan drafts"), [{"records": accs}],
                  {"Requested drafts": [{"records": [{"Id": "006A", "AccountId": "001A"}]}]})


ANA = {"Id": "003A", "Name": "Ana Ribeiro", "FirstName": "Ana", "Title": "Chief Marketing Officer", "Email": "ana@x.example"}


def test_plan_skips_people_already_contacted_and_blocks_brands_without_contacts():
    assert [p["contact"]["Id"] for p in plan([ANA])] == ["003A"]
    assert plan([ANA], tasks=["003A"])[0]["mode"] == "blocked"
    blocked = plan([])[0]
    assert blocked["mode"] == "blocked" and "import contacts" in blocked["reason"]
    assert plan([ANA])[0]["facts"][0] == {"id": "f1", "signal": "us_expansion",
                                          "text": "Plans to launch its consumer app in the US in 2027",
                                          "source": "https://lumiopay.example/press/us-launch"}


def check(body, angle="us_expansion", used=("f1", "f2")):
    p = plan([ANA])[0]
    reqs = run_js(code_of("outreachDrafts", "Build draft requests"), [p])
    assert reqs[0]["request"]["output_config"]["format"]["type"] == "json_schema"
    d = {"subject": "Lumio Pay's US launch", "body": body, "angle": angle, "facts_used": list(used)}
    return run_js(code_of("outreachDrafts", "Check drafts"), [claude_reply(d)], {"Build draft requests": reqs})[0]


def test_good_draft_passes_and_becomes_a_gmail_draft():
    r = check(GOOD)
    assert r["passed"] and r["problems"] == [] and r["cost_usd"] == pytest.approx(0.005)
    import base64
    mime = base64.urlsafe_b64decode(r["raw"] + "==").decode()
    assert "To: Ana Ribeiro <ana@x.example>" in mime


@pytest.mark.parametrize("change,expected", [
    (lambda b: b.replace("9 million", "12 million"), "Numbers that aren't in"),
    (lambda b: b.replace("Hi Ana", "Hi Tomas"), "doesn't greet Ana"),
    (lambda b: b.replace("Would you", "This is a once-in-a-lifetime chance. Would you"), "sales email"),
])
def test_bad_drafts_fail(change, expected):
    r = check(change(GOOD))
    assert not r["passed"] and any(expected in p for p in r["problems"]), r["problems"]


def test_discovery_drops_facts_with_sources_the_search_never_returned():
    collect = {"urls": ["https://real.example/a"], "research_cost": 0.1}
    out = {"brands": [{"name": "Nova", "domain": "www.Nova.example", "industry": "fintech", "hq": "Lisbon", "facts": [
        {"signal": "funding", "text": "Raised money", "source_url": "https://real.example/a"},
        {"signal": "ipo", "text": "Going public", "source_url": "https://invented.example/x"}]},
        {"name": "SkyCo", "domain": "skyco.example", "industry": "Airline", "hq": "Dubai", "facts": []},
        {"name": "Old", "domain": "old.example", "industry": "food", "hq": "x", "facts": []}]}
    r = run_js(code_of("outreachDiscovery", "Score and verify"), [claude_reply(out, "claude-opus-5-5")],
               {"Collect research": [collect], "Build research request": [{"existing": ["old.example"]}]})[0]
    nova, sky = r["records"]
    assert nova["Website_Domain__c"] == "nova.example" and nova["Prospect_Score__c"] == 3
    assert "invented" not in nova["Prospect_Signals__c"] and "1 unsourced fact(s) dropped" in r["report"][0]
    assert "airline" in sky["Prospect_Conflict__c"] and "already on the list" in r["report"][2]


def test_contacts_keep_decision_makers_once():
    rows = [["nova.example", "Ana Ribeiro", "Chief Marketing Officer", "Ana@X.example", "Sam"],
            ["nova.example", "Joana Costa", "Marketing Manager", "joana@x.example", "Sam"],
            ["nova.example", "Ana Ribeiro", "CMO", "ana@x.example", "Priya"],
            ["nova.example", "Done", "CEO", "done@x.example", "Sam", "imported"],
            ["ghost.example", "Ghost", "CEO", "ghost@x.example", "Sam"]]
    p = run_js(code_of("outreachContacts", "Plan import"), [{"values": rows}])[0]
    assert [s["note"] for s in p["skipped"]] == ["not a decision-maker (Marketing Manager)"]
    built = run_js(code_of("outreachContacts", "Build contacts"),
                   [{"records": [{"Id": "001N", "Website_Domain__c": "nova.example", "Contacts": None}]}], {"Plan import": [p]})[0]
    assert [r["Email_Key__c"] for r in built["records"]] == ["ana@x.example"]
    assert sorted(s["status"] for s in built["statuses"]) == ["duplicate", "imported", "skipped", "skipped"]


def test_replies_detect_send_then_reply_and_ignore_drafts():
    import base64
    body = base64.urlsafe_b64encode(b"Thanks Sam, happy to talk next week.\n\nOn Mon, Sam wrote:\n> Hi Ana").decode()
    thread = {"messages": [
        {"internalDate": "1", "labelIds": ["DRAFT"]},
        {"internalDate": "2", "labelIds": ["SENT"]},
        {"internalDate": "3", "labelIds": ["INBOX", "UNREAD"], "payload": {"mimeType": "text/plain", "body": {"data": body}}}]}
    tasks = [{"Id": "00T1", "WhoId": "003A", "Who": {"Name": "Ana Ribeiro"}, "WhatId": "006A", "AccountId": "001A",
              "Outreach_Status__c": "Drafted", "Subject": "Email draft ready in your mailbox: Hello Lumio"}]
    out = run_js(code_of("outreachReplies", "Find sends and replies"), [thread], {"Open outreach": [{"records": tasks}]})
    assert out[0]["change"] == "reply" and out[0]["replyText"] == "Thanks Sam, happy to talk next week."
    sent_only = {"messages": thread["messages"][:2]}
    out = run_js(code_of("outreachReplies", "Find sends and replies"), [sent_only], {"Open outreach": [{"records": tasks}]})
    assert out[0]["change"] == "sent"
    reqs = run_js(code_of("outreachReplies", "Build reply request"), [{"change": "reply", "task": tasks[0], "replyText": "Yes"}])
    upd = run_js(code_of("outreachReplies", "Salesforce updates"),
                 [claude_reply({"outcome": "Interested", "summary": "Wants a call", "next_step": "Book it"}, "claude-opus-5-5")],
                 {"Build reply request": reqs})[0]["body"]["compositeRequest"]
    assert upd[0]["body"]["Reply_Outcome__c"] == "Interested" and upd[1]["body"]["Priority"] == "High"
    assert upd[0]["body"]["Subject"] == "Replied (Interested): Hello Lumio"
    sent = run_js(code_of("outreachReplies", "Salesforce updates"), [{"change": "sent", "task": tasks[0]}])[0]["body"]["compositeRequest"]
    assert sent[0]["body"]["Subject"] == "Sent: Hello Lumio"


def test_draft_adds_contact_role_once():
    check = {"passed": True, "oppId": "006A", "accountId": "001A", "warnings": [], "cost_usd": 0.005,
             "contact": {"Id": "003A", "Name": "Ana Ribeiro", "Title": "CMO"},
             "draft": {"subject": "Hi", "body": "b", "angle": "us_expansion"}}
    gmail = {"id": "r1", "message": {"threadId": "t1"}}
    def calls(roles):
        refs = {"Check drafts": [check], "Requested drafts": [{"records": [{"Id": "006A", "OpportunityContactRoles": roles}]}]}
        return [c["referenceId"] for c in run_js(code_of("outreachDrafts", "Record draft"), [gmail], refs)[0]["body"]["compositeRequest"]]
    assert "role" in calls(None)
    assert "role" not in calls({"records": [{"ContactId": "003A"}]})


def test_composite_failures_fail_the_run():
    js = code_of("outreachDrafts", "Check Salesforce saved it")
    ok = {"compositeResponse": [{"referenceId": "task", "httpStatusCode": 201, "body": {"id": "00T"}}]}
    assert run_js(js, [ok])
    bad = {"compositeResponse": [{"referenceId": "task", "httpStatusCode": 400, "body": [{"errorCode": "INVALID_FIELD", "message": "x"}]},
                                 {"referenceId": "opp", "httpStatusCode": 400, "body": [{"errorCode": "PROCESSING_HALTED", "message": "y"}]}]}
    with pytest.raises(AssertionError, match="rejected part of the update"):
        run_js(js, [bad])


def test_contact_rows_salesforce_rejected_are_not_marked_imported():
    built = {"statuses": [{"row": 2, "status": "imported", "note": ""}, {"row": 3, "status": "skipped", "note": "n"}]}
    out = run_js(code_of("outreachContacts", "Statuses for the sheet"), [{"success": False, "errors": [{"message": "bad"}]}],
                 {"Build contacts": [built]})[0]["body"]["data"]
    assert out[0]["values"][0][0] == "error"
