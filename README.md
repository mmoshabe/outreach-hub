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

## The production version: n8n + Salesforce + Gmail + Claude

The Python code above proves the logic. [`n8n/`](n8n/) runs it on the tools a sales team already has, with **one
automation platform** (n8n) and **one system of record** (Salesforce) instead of a private agent per salesperson.

| # | Workflow | Runs | What it does |
|---|---|---|---|
| 1 | Discover brands | By hand (or weekly) | Claude searches the web for brands matching the team's shared signals; any fact whose source the search didn't return is dropped; brands are scored and upserted into Salesforce on their domain |
| 2 | Import decision-makers | Every 15 min | Reads enrichment exports pasted into a Google Sheet inbox; keeps only people who can approve a budget; upserts Contacts on email (never twice); writes each row's outcome back |
| 3 | Draft first emails | Every 5 min | When a rep clicks **Claim Brand** in Salesforce, Claude drafts an email to each decision-maker from the brand's sourced facts; code checks it; a passing draft lands in the rep's **Gmail Drafts** (never sent) with a Salesforce task |
| 4 | Track sends and replies | Every 10 min | Opens only the threads workflow 3 created: closes the task when the rep has sent; when the contact replies, Claude classifies it, the outcome is saved for the whole team and the rep gets a follow-up task |

**In Salesforce** ([brand-prospector/salesforce](https://github.com/mmoshabe/brand-prospector/tree/main/salesforce)):
a **Claim Brand** button (screen flow) that tells a second rep who has the brand and since when, backed by a
validation rule so no import or integration can take a brand another rep worked in the last 60 days; prospect score,
signals and conflict fields; list views *Prospects free to claim* and *Claimed brands*; outreach status and reply
outcome on each activity. n8n signs in server-to-server (JWT bearer flow, pre-authorised through a permission set).

**Outlook instead of Gmail:** replace the two Gmail HTTP steps with Microsoft Graph (`POST /me/messages` creates a
draft; `GET /me/messages?$filter=conversationId eq '…'` reads a thread). Everything else is unchanged.

**Verified live (11 Dec 2026):** discovery found and saved Airwallex with two sourced signals ($0.56); the first run
confirmed only one brand because a 6-search limit was too low, and Claude said so instead of guessing (now 12
searches). Contacts imported with the non-decision-maker and a duplicate skipped; Claim Brand opened the deal; two
drafts reached Gmail Drafts and passed the checks ($0.01). The first run also surfaced a silent failure: Salesforce's
composite API returned 200 while rejecting a field, so the deal stayed "Requested" and would have been drafted again.
Every composite step now fails the run loudly, with a test. Sending a draft closed its Salesforce task as Sent; a reply from another mailbox was classified Interested, recorded on the activity, and gave the rep a high-priority follow-up task. Claude also flagged that the reply was signed by the sender, not the contact (it was a test reply), and suggested checking it before booking. `uv run pytest` covers the workflows' code offline.

```bash
uv run python n8n/deploy.py            # create credentials if missing, build and install (inactive)
uv run python n8n/deploy.py --on "3: draft"     # switch a workflow on
uv run python n8n/deploy.py --last "3: draft"   # what the latest run did, step by step
```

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
