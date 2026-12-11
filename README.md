# Outreach hub: one shared prospecting workflow for a sponsorship sales team

**Proof of concept with fictional data.** Built to show how a sales team where everyone runs their own AI agent
could work from one shared process instead, without changing where they work.

## The problem

Each salesperson has their own agent and criteria to find brands (just raised money, going public, entering the
US), their own contact lists from enrichment tools, and their own AI-written emails in Outlook. So:

- two people can approach the same CEO without knowing it;
- what works (which opening gets replies) stays with one person;
- nobody can see the whole pipeline.

## Where people work

**Salespeople keep working in Outlook.** The AI's draft appears in their Drafts folder; they edit it and press
Send themselves. Behind it is **one shared prospect list**: before drafting, anyone can see whether a colleague
already owns the brand. The list is a SQLite file in this demo; in a real team it is the CRM (the records map to
Account, Contact and Activity).

## How it works

```
research (each person's, now to one place) ──► scored on the team's shared criteria (playbook.yaml)
enrichment-tool export ──► decision-makers only (C-suite), each person once
salesperson claims a brand ──► a second person is stopped: "Sam has been working Lumio Pay since 9 Dec…"
Claude drafts from the brand's recorded facts ──► checks in code ──► Outlook draft ──► a person sends
replies logged ──► team board: owners, outreach, outcomes, which opening angles get replies
```

| Step | What I built | How it's checked |
|---|---|---|
| Shared criteria | `data/playbook.yaml`: weighted signals (US expansion, IPO, funding, growth, marketing push), threshold, partner-category conflicts | Tests: scores, conflicts, shortlist |
| Contacts | Import of an enrichment-tool CSV, keeping only people who can approve a budget, de-duplicated by email | Tests: a Marketing Manager is skipped; a contact exported by two people is stored once |
| One owner per brand | Claim with who/when/last-contact message; claims expire after 60 days without activity | Tests: second claim stopped and logged; stale claim released |
| AI drafts | Claude (structured output) writes from the brand's facts only | Checks: invented numbers, wrong first name, placeholders, pushy phrases, brand not named, facts not on the record |
| Outlook | `.eml` marked unsent (opens in Outlook as a draft with a Send button); optional Microsoft Graph route (`POST /me/messages`) into the Drafts folder | Tests: the file opens as an unsent draft; Graph request shape against a mocked endpoint (not run against a live mailbox) |
| Team board | One page: shortlist, owners, outreach, outcomes, positive replies by opening angle, duplicate approaches stopped | Test: renders owners, conflicts, outcomes and blocks |

Nothing is sent automatically. A draft that fails a check doesn't reach Outlook.

## Run it

```bash
uv sync
uv run pytest            # 16 offline tests, no API key needed
cp .env.example .env     # add ANTHROPIC_API_KEY to run the drafting step
scripts/demo.sh          # the full scenario; the two draft steps cost a few cents
```

## What I would confirm with a real team first

- Where the shared list should live (the existing CRM, if there is one) and who owns each record.
- The real signals and weights, agreed with the salespeople whose agents they replace.
- Which enrichment tools are licensed, and the rules for storing executive contact details in each market.
- How replies are logged: by hand at first, then automatically from Outlook once the process is agreed.
