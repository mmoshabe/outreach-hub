"""Offline tests: no API key, no network. The AI is replaced by a fake that returns a chosen draft."""

import email
import json
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest

from outreach_hub import board, claims, discover, draft, outlook
from outreach_hub.store import Store

DATA = Path(__file__).resolve().parents[1] / "data"


@pytest.fixture
def pb():
    return discover.load_playbook(DATA / "playbook.yaml")


@pytest.fixture
def s(pb):
    s = Store()
    discover.ingest_research(s, DATA / "research_feed.yaml", pb)
    discover.import_contacts(s, DATA / "enrichment_export.csv", pb)
    return s


GOOD = ("Hi Ana,\n\nLumio Pay's plan to launch its consumer app in the US in 2027 caught our attention. Porto Verde FC "
        "is broadcast in 120 countries, including the US, and a digital partnership could introduce Lumio Pay to a "
        "large, loyal audience there before launch, alongside the 9 million users you already have across Europe and "
        "Latin America. We work with partners on the details of how that exposure is measured, so the case is clear "
        "from the start. Would you be open to a 20-minute call in the next few weeks to explore whether there is a "
        "fit?\n\nBest regards,\nSam\nPartnerships, Porto Verde FC")


class FakeClient:
    def __init__(self, d):
        self.messages = SimpleNamespace(parse=lambda **kw: SimpleNamespace(
            parsed_output=d, stop_reason="end_turn", usage=SimpleNamespace(input_tokens=1000, output_tokens=300)))


def test_scoring_uses_shared_criteria_and_flags_conflicts(s, pb):
    lumio = s.brand("Lumio Pay")
    assert lumio["score"] == 4 + 3 + 2  # US expansion, funding, global growth
    assert s.brand("skyarc.example")["conflict"] == "Clashes with the property's existing airline partner"
    names = [b["name"] for b in discover.shortlist(s, pb)]
    assert "Granite Cola" not in names and "SkyArc Airways" not in names and names[0] == "Lumio Pay"


def test_reingesting_research_updates_instead_of_duplicating(s, pb):
    discover.ingest_research(s, DATA / "research_feed.yaml", pb)
    assert s.one("SELECT COUNT(*) n FROM brands")["n"] == 6


def test_contacts_keep_decision_makers_once(s):
    emails = [r["email"] for r in s.q("SELECT email FROM contacts")]
    assert emails.count("ana.ribeiro@lumiopay.example") == 1           # exported by two people, stored once
    assert "joana.costa@lumiopay.example" not in emails                # Marketing Manager can't approve the budget
    assert "hana.seo@kairomotors.example" not in emails
    assert "sofie.devries@verdantfoods.example" in emails              # "Founder & CEO"


def test_second_person_is_stopped_with_who_and_when(s):
    assert claims.claim(s, "Lumio Pay", "Sam").ok
    r = claims.claim(s, "lumiopay.example", "Priya")
    assert not r.ok and "Sam has been working Lumio Pay" in r.message
    assert s.one("SELECT COUNT(*) n FROM events WHERE kind = 'duplicate_blocked'")["n"] == 1


def test_conflicted_brand_cannot_be_claimed(s):
    assert not claims.claim(s, "SkyArc Airways", "Sam").ok


def test_stale_claim_is_released(s):
    claims.claim(s, "Kairo Motors", "Sam")
    s.run("UPDATE brands SET last_activity = '2020-01-01T00:00:00+00:00', claimed_at = '2020-01-01T00:00:00+00:00' WHERE domain = 'kairomotors.example'")
    r = claims.claim(s, "Kairo Motors", "Priya", expires_days=60)
    assert r.ok and "released from Sam" in r.message


def ctx(s, who="ana.ribeiro@lumiopay.example"):
    return s.brand("Lumio Pay"), s.one("SELECT * FROM contacts WHERE email = ?", who)


def test_good_draft_passes(s, pb):
    d = draft.Draft(subject="Lumio Pay's US launch and Porto Verde FC", body=GOOD, angle="us_expansion", facts_used=["lp2", "lp3"])
    r = draft.write(*ctx(s), "Sam", pb, client=FakeClient(d), model="claude-sonnet-5-5")
    assert r.problems == [] and r.cost_usd == pytest.approx(0.005)


@pytest.mark.parametrize("change,expected", [
    (lambda b: b.replace("9 million", "12 million"), "Numbers that aren't in"),
    (lambda b: b.replace("Hi Ana", "Hi Tomas"), "doesn't greet Ana"),
    (lambda b: b.replace("Hi Ana,", "Hi [First Name],"), "placeholder"),
    (lambda b: b.replace("Would you", "This is a once-in-a-lifetime chance. Would you"), "sales email"),
    (lambda b: b.replace("Lumio Pay", "your company"), "never names the brand"),
])
def test_checks_catch_embarrassing_drafts(s, pb, change, expected):
    d = draft.Draft(subject="A partnership idea", body=change(GOOD), angle="us_expansion", facts_used=["lp2"])
    problems, _ = draft.check(d, *ctx(s), pb)
    assert any(expected in p for p in problems), problems


def test_fact_ids_and_angle_must_match_the_record(s, pb):
    d = draft.Draft(subject="Idea", body=GOOD, angle="ipo", facts_used=["zz9"])
    problems, _ = draft.check(d, *ctx(s), pb)
    assert any("aren't on the brand's record" in p for p in problems)
    assert any("isn't one of this brand's signals" in p for p in problems)


def test_eml_opens_as_unsent_outlook_draft(tmp_path):
    p = outlook.write_eml(tmp_path, "Sam <sam@portoverde.example>", "Ana Ribeiro", "ana.ribeiro@lumiopay.example", "Subject", GOOD)
    m = email.message_from_bytes(p.read_bytes())
    assert m["X-Unsent"] == "1" and "ana.ribeiro@lumiopay.example" in m["To"]
    assert "Hi Ana" in m.get_payload()


def test_graph_draft_request_shape():
    seen = {}

    def handler(req):
        seen.update(url=str(req.url), auth=req.headers["authorization"], body=json.loads(req.content))
        return httpx.Response(201, json={"id": "AAMkAD-draft-1"})

    mid = outlook.graph_create_draft("tkn", "Ana Ribeiro", "ana@x.example", "Hello", "Body", transport=httpx.MockTransport(handler))
    assert mid == "AAMkAD-draft-1" and seen["url"].endswith("/v1.0/me/messages") and seen["auth"] == "Bearer tkn"
    assert seen["body"]["toRecipients"][0]["emailAddress"]["address"] == "ana@x.example"


def test_board_renders_owners_outcomes_and_blocks(s, pb, tmp_path):
    claims.claim(s, "Lumio Pay", "Sam")
    claims.claim(s, "Lumio Pay", "Priya")
    s.run("""INSERT INTO outreach(brand_domain, contact_email, rep, subject, body, angle, status, outcome, created_at)
             VALUES ('lumiopay.example','ana.ribeiro@lumiopay.example','Sam','S','B','us_expansion','sent','interested','2026-12-10T09:00:00+00:00')""")
    html = board.render(s, pb, tmp_path / "b.html").read_text()
    assert "Free to claim" in html and "Conflict:" in html and "interested" in html and "already owned by Sam" in html
    assert "100%" in html
