# Outreach hub: one shared prospecting workflow for a sponsorship sales team

[![tests](https://github.com/mmoshabe/outreach-hub/actions/workflows/tests.yml/badge.svg)](https://github.com/mmoshabe/outreach-hub/actions/workflows/tests.yml)

**Proof of concept, built and tested by me with fictional contacts.** It shows how a sales team where every person
runs their own AI agent could work from **one shared process** instead, without changing where they work.

> **In one sentence:** reps keep working in their mailbox, a web portal (or Claude); behind it there is one shared
> list of brands and people across every client the agency represents, so nobody cold-emails someone a colleague is
> already talking to, what a brand says it wants is remembered for the next client, and everyone sees what's working.

## The problem

Each salesperson has their own agent and criteria for finding brands (just raised money, going public, entering
the US), their own contact lists from enrichment tools, and their own AI-written emails. So:

- two people can approach the same CEO without knowing it;
- what works (which opening gets replies) stays with one person;
- nobody can see the whole pipeline;
- with several clients (sports properties), what a brand said while one client was pitched ("not Spain, we want
  Turkey") is lost by the time the right client comes along.

The ask was **consolidation**: one shared process, with people still in control of what gets sent.

## The answer in three parts

| | |
|---|---|
| **Where people work** | **A web portal** (or Salesforce), **their mailbox** (drafts appear in Drafts; they edit and press Send), and optionally **Claude** through an MCP connector that can look up and propose, never act |
| **How the automation runs** | **Four n8n workflows** on a schedule, calling **Claude** for research, drafting and reading replies |
| **Where the information is stored** | **Only in Salesforce**: clients, brands, signals and sources, contacts, deals per brand and client, every email and reply outcome, and what each brand has said it wants |

```
 Claude web search ──► 1 Discover brands ──► Salesforce Accounts (score + sourced signals, one per domain)
 Enrichment export ──► Google Sheet ──► 2 Import decision-makers ──► Salesforce Contacts (C-suite only, once each)
 Rep starts outreach to a brand for a client ──► deal (brand × client) opened; a second rep on the same pair refused
     ──► 3 Draft first emails ──► person already talking to a colleague? ──► intro task instead of a cold email
                              ──► Claude draft (client pitch + what has worked) ──► checks in code ──► Gmail Drafts + task
 Rep sends ──► 4 Track sends and replies ──► reply classified ──► outcome + follow-up task
                                                             ──► what the brand wants saved to its memory
 New client added ──► "Go back to": brands that already said they want its region or sport
```

## The four workflows

| # | Workflow | Runs | What it does |
|---|---|---|---|
| 1 | **Discover brands** | By hand (or weekly) | Claude searches the web against the team's shared signals. Any fact whose source the search didn't return is dropped. Brands are scored, checked against existing partner categories, and upserted into Salesforce on their domain |
| 2 | **Import decision-makers** | Every 15 min | Reads enrichment exports pasted into a Google Sheet. Keeps only people who can approve a budget, upserts Contacts on email (never twice), and writes each row's outcome back to the sheet |
| 3 | **Draft first emails** | Every 5 min | After a rep starts outreach to a brand for a client, anyone a colleague emailed in the last 60 days (for any client) gets an intro task instead of a cold email; for the rest, Claude drafts an email to each decision-maker from the brand's sourced facts, the client's pitch, and the opening angles with the best reply and interest rates across all clients. Code checks it (invented numbers, wrong name, placeholders, pushy phrases, facts not on the record). A passing draft goes to the rep's **Gmail Drafts**, never sent, with a Salesforce task, and the person is added to the deal's contact roles; a failing one becomes a "needs fix" task instead |
| 4 | **Track sends and replies** | Every 10 min | Opens only the threads workflow 3 created. Closes the task once the rep has sent (retitled "Sent: …"); when the contact replies, Claude classifies it (Interested / Not now / Declined / Out of office / Other), the outcome is saved on the activity and the rep gets a follow-up task, high priority if interested. If the brand said what it does want (regions, sports, timing), that is saved to the brand's memory |

Workflows 2–4 only call Claude when there is a draft to write or a reply to read, so an idle hour costs nothing.

### In Salesforce

Defined as metadata in [brand-prospector/salesforce](https://github.com/mmoshabe/brand-prospector/tree/main/salesforce):

- **Clients** (`Client__c`: pitch, ask, partner categories, rep, confidential flag), **deals per brand and client**
  (`Opportunity.Client__c`, `Sales_Rep__c`), and **brand memory** (`Brand_Insight__c`: what a brand said it wants,
  who said it, while which client was pitched).
- The original single-property **Claim Brand** screen flow and its validation rules (one rep per brand within 60
  days, no partner conflicts) are still there for teams that pitch only one property.
- Prospect score, signals (with source links) and conflict fields; *Prospects free to claim* and *Claimed brands*
  list views; outreach status, reply outcome and opening angle on every activity; a unique email key on Contact.
- n8n signs in server-to-server with the **JWT bearer flow**, pre-authorised through a permission set: no
  password and no user step.

### The portal

[`portal/`](portal/) is the front end of the whole system, for people who never open Salesforce or n8n.
Reps and managers can see and **edit everything** there: clients and their "Go back to" lists, brands (add,
edit, start outreach for a client, release, mark not a fit, what the brand wants),
contacts (add, edit, delete, import a CSV with a preview of what will happen), deals (a stage board, details,
contact roles), notes and tasks, an outreach inbox (drafts, follow-ups, replies, drafts to fix), search, and
a team view by rep and by client. Managers also reassign deals, add clients and change the **targeting
criteria** (signals and weights, decision-maker titles), and the n8n workflows load those criteria on every run.
Everything is read from and written to Salesforce. The portal has no database of its own.

It also serves a **Claude connector** (`/api/mcp`): Claude can look up a brand's history, who is talking to whom,
the Go back to list and the pipeline, and can *propose* outreach or a brand insight, which a person approves in the
portal. There is no send tool. Details in [`portal/README.md`](portal/README.md#claude-connector-mcp).

### Outlook instead of Gmail

Replace the two Gmail HTTP steps with Microsoft Graph: `POST /me/messages` creates a draft, and
`GET /me/messages?$filter=conversationId eq '…'` reads a thread. Nothing else changes.

## Verified live (11 December 2026)

Run end to end on a self-hosted n8n server against a Salesforce developer org and a Gmail account, with fictional
contacts at a real company.

| Step | Result | AI cost |
|---|---|---|
| Discover | Airwallex saved with two sourced signals (Series G funding; $1bn+ US investment plan), score 7 | $0.56 |
| Import | CEO and CMO imported; the Marketing Manager skipped (no budget authority); a duplicate CMO stored once | – |
| Claim | Claim Brand opened the deal; a claim by a second rep is refused | – |
| Draft | Two drafts passed the checks and landed in Gmail Drafts, each opening with the brand's US plans | $0.01 |
| Send | Sending a draft closed its Salesforce task as **Sent** | – |
| Reply | A reply from another mailbox was classified **Interested** and gave the rep a high-priority follow-up task | <$0.01 |

**What testing caught, and what I changed:**

- **The AI said what it couldn't confirm.** Discovery confirmed only one of five brands because I'd set the search
  limit too low (6). Claude listed the candidates it couldn't verify instead of guessing. Raised to 12 searches.
- **A silent Salesforce failure.** Salesforce's composite API answered 200 while rejecting one field, so the deal
  stayed "Requested" and the next run would have drafted the same emails again. I paused the workflow, fixed the
  field, and made every composite step fail the run loudly, with a test.
- **A suspicious reply.** Claude flagged that the reply was signed by the sender rather than the contact (it was my
  test reply) and suggested confirming it before booking a call.

### Several clients (13 December 2026)

Run against the same org with two fictional clients (a football club, and a basketball team marked confidential):

| Step | Result |
|---|---|
| Coordination | Priya started outreach to Airwallex for the basketball team. Both decision-makers were already talking to Mosh (for the football club), so the drafting run wrote **no cold emails**: it gave Priya two intro tasks naming Mosh |
| Confidentiality | Mosh's pages, and Claude signed in as Mosh, show "another client (confidential)"; Priya and the manager see the name |
| Brand memory | Airwallex's CMO said "not Iberia, call me if you have something in Turkey". Adding a Turkish club as a new client listed Airwallex at the top of its **Go back to** list, with her words |
| Claude connector | Six read tools and two proposal tools. Missing or wrong tokens get 401; proposals for a hidden client, or a brand already pitched for that client, are refused; an approved proposal saved the insight and kept the audit trail |

**What testing caught:** recent outreach was first read from the brand's own activity list, which misses emails
logged on a deal, so the first coordination run would still have drafted cold emails. It now queries every task
for the brand; its two mistaken draft tasks were removed (the drafts themselves were never sent). Also: a client form saved every new client as inactive, and a
client picker showed a confidential client's name to other reps. Both fixed and re-checked.

**Not measured:** time saved, reply rates or revenue. Those need a real team.

## Run it

### The n8n version

Needs an n8n instance (I run it with Docker on a small cloud VM), a Salesforce org with the
[brand-prospector metadata](https://github.com/mmoshabe/brand-prospector/tree/main/salesforce) deployed and a
connected app for the JWT flow, a Google OAuth client, and an Anthropic API key. Settings are listed in
[`.env.example`](.env.example).

```bash
uv sync
uv run pytest                                   # offline: the workflows' wiring and code nodes, no API calls
uv run python n8n/deploy.py                     # create credentials if missing, build and install (inactive)
# in the n8n editor: open the Google credential and click Connect (once)
uv run python n8n/deploy.py --on "0: create" && uv run python n8n/deploy.py --run setup   # demo inbox sheet
uv run python n8n/deploy.py --on "3: draft"     # switch a workflow on (or use the toggle in n8n)
uv run python n8n/deploy.py --last "3: draft"   # what the latest run did, step by step
```

Workflows are generated from [`n8n/build_workflows.py`](n8n/build_workflows.py) (one place for the shared criteria,
models and schedules) and installed through n8n's public API over an SSH tunnel, so nothing is clicked together by
hand and every change is reviewable in git.

### The Python prototype

The first version, in [`src/`](src/), proves the same logic with no services: SQLite stands in for the CRM, and
drafts are written as Outlook `.eml` files marked unsent (plus an optional Microsoft Graph route).

```bash
uv run pytest tests/test_hub.py   # 16 offline tests
cp .env.example .env              # add ANTHROPIC_API_KEY to run the drafting step
scripts/demo.sh                   # the full scenario; the two draft steps cost a few cents
```

## Repository

| Path | What |
|---|---|
| `n8n/build_workflows.py` | Builds the five n8n workflows (setup + four) as JSON |
| `n8n/deploy.py` | Creates credentials, installs, switches workflows on/off, triggers runs, shows the last run |
| `n8n/js_draft_check.js` | The draft checks, shared by the workflows |
| `tests/test_n8n_workflows.py` | Wiring checks, "never sends" check, and the code nodes run under Node with stubbed inputs |
| `portal/` | The web portal (Next.js) for reps and managers, and the Claude connector (`portal/src/lib/mcp.ts`) |
| `src/outreach_hub/` | The Python prototype |
| [`EVIDENCE.md`](EVIDENCE.md) | Problem, what I built, how I tested it, results and limits |
| [`WALKTHROUGH.md`](WALKTHROUGH.md) | The 5-minute demo script |

## What I would confirm with a real team first

- The real signals and weights, agreed with the salespeople whose agents they replace.
- Where the shared list should live (the existing CRM) and who owns each record.
- Which enrichment tools are licensed, and the rules for storing executive contact details in each market
  (GDPR in the EU and UK, CAN-SPAM in the US, the Spam Act and Privacy Act in Australia, POPIA in South Africa).
- The mailbox (Outlook or Gmail) and who must approve each draft before it is sent.
