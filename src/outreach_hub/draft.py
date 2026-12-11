"""AI drafts the first email; code checks it; a person edits and sends it from Outlook.

Claude writes from the brand's facts on the shared list only. The checks in `check()` catch the problems that
embarrass a team in front of a CMO: invented numbers, a wrong name, placeholders, a pushy sales tone.
"""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field

from pydantic import BaseModel, Field

MODEL = os.environ.get("CLAUDE_MODEL", "claude-sonnet-5-5")
PRICES = {"claude-opus-5-5": (4.0, 20.0), "claude-sonnet-5-5": (2.0, 10.0), "claude-haiku-5-5": (0.10, 0.50)}

PUSHY = ["i hope this email finds you well", "i hope this finds you well", "act now", "limited time",
         "don't miss", "once-in-a-lifetime", "exclusive opportunity", "game-changer", "game changer", "synergy",
         "world-class", "unparalleled", "guarantee", "circle back", "just following up", "revolutionary"]
PLACEHOLDER = re.compile(r"\[[^\]]{1,40}\]|\{[^}]{1,40}\}|<[A-Z][^>]{0,30}>|lorem ipsum", re.I)
NUMBER = re.compile(r"\b\d[\d,.]*\b")


class Draft(BaseModel):
    subject: str = Field(description="Under 70 characters, specific to the brand")
    body: str = Field(description="Plain-text email body including greeting and sign-off")
    angle: str = Field(description="The signal key the email leads with, e.g. us_expansion")
    facts_used: list[str] = Field(description="Ids of the facts the email mentions")


PROMPT = """You write a first outreach email from a sponsorship sales team to a senior executive.

<property>
{property}
</property>

<brand name="{brand}" industry="{industry}" hq="{hq}">
{facts}
</brand>

<recipient name="{contact_name}" title="{contact_title}" />
<sender name="{rep}" team="Partnerships, {property_name}" />

Write the email so it reads like a thoughtful note, not a sales email:
- Open with why this brand, why now: lead with one fact from the list above, in your own words.
- Connect it to one thing the property offers that suits this brand. One clear, low-pressure ask: {ask}.
- Address the recipient by first name. 80-150 words. Sign off with the sender's name and team.
- Use only the facts listed. No numbers that are not in the facts, the property description or the ask, no superlatives,
  no placeholders like [Name], no links.
- Don't assume anything about the recipient personally (for example that they are the newly appointed executive a
  fact mentions) unless the fact names them. Say nothing about the property beyond its description.
- angle is the signal key of the fact you lead with; facts_used lists the ids of every fact you mention."""


@dataclass
class DraftResult:
    draft: Draft | None
    problems: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    cost_usd: float = 0.0


def _client():
    import anthropic

    return anthropic.Anthropic()


def write(brand, contact, rep: str, playbook: dict, client=None, model: str = MODEL) -> DraftResult:
    facts = json.loads(brand["facts"])
    prop = playbook["property"]
    client = client or _client()
    resp = client.messages.parse(
        model=model, max_tokens=4000, output_config={"effort": "low"}, output_format=Draft,
        messages=[{"role": "user", "content": PROMPT.format(
            property=prop["summary"].strip(), property_name=prop["name"], ask=prop["ask"], brand=brand["name"],
            industry=brand["industry"], hq=brand["hq"], rep=rep, contact_name=contact["name"],
            contact_title=contact["title"],
            facts="\n".join(f"- [{f['id']}] ({f['signal']}) {f['text']}" for f in facts))}])
    i, o = PRICES.get(model, PRICES["claude-sonnet-5-5"])
    cost = round(resp.usage.input_tokens / 1e6 * i + resp.usage.output_tokens / 1e6 * o, 5)
    if resp.stop_reason == "refusal" or resp.parsed_output is None:
        return DraftResult(None, [f"no draft ({resp.stop_reason})"], cost_usd=cost)
    problems, warnings = check(resp.parsed_output, brand, contact, playbook)
    return DraftResult(resp.parsed_output, problems, warnings, cost)


def check(d: Draft, brand, contact, playbook: dict) -> tuple[list[str], list[str]]:
    problems, warnings = [], []
    facts = {f["id"]: f for f in json.loads(brand["facts"])}
    body_l = d.body.lower()
    words = len(d.body.split())
    if not 70 <= words <= 170:
        problems.append(f"Email is {words} words; aim for 80-150")
    if not d.subject.strip() or len(d.subject) > 80:
        problems.append("Subject line is missing or too long")
    if PLACEHOLDER.search(d.subject + " " + d.body):
        problems.append("Email contains a placeholder (for example [Name])")
    first = contact["name"].split()[0]
    if first.lower() not in " ".join(d.body.split()[:6]).lower():
        problems.append(f"Email doesn't greet {first} by name")
    if brand["name"].split()[0].lower() not in body_l:
        problems.append("Email never names the brand: it isn't personalised")
    pushy = [p for p in PUSHY if p in body_l]
    if pushy:
        problems.append("Reads like a sales email: " + ", ".join(pushy))
    unknown = [f for f in d.facts_used if f not in facts]
    if unknown:
        problems.append("Email cites facts that aren't on the brand's record: " + ", ".join(unknown))
    if not d.facts_used:
        problems.append("Email doesn't use any researched fact about the brand")
    if d.angle not in {f["signal"] for f in facts.values()}:
        problems.append(f"Lead angle '{d.angle}' isn't one of this brand's signals")
    num = lambda t: {n.strip(".,").replace(",", "") for n in NUMBER.findall(t)} - {""}
    allowed = num(" ".join(f["text"] for f in facts.values()) + " " + playbook["property"]["summary"] + " " + playbook["property"]["ask"])
    invented = sorted(num(d.subject + " " + d.body) - allowed)
    if invented:
        problems.append("Numbers that aren't in the brand's facts or the property description: " + ", ".join(invented))
    if re.search(r"https?://", d.body):
        warnings.append("Email contains a link: check it before sending")
    if "?" not in d.body:
        warnings.append("No clear question or ask")
    return problems, warnings
