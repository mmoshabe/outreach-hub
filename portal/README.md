# Outreach portal

**Live demo:** https://outreach-hub-portal.vercel.app (fictional contacts; pick a user to sign in)

The front end of the whole outreach system, built for people who never open Salesforce, n8n or a spreadsheet.
It reads and writes Salesforce (the single record) and starts the existing n8n workflows. It has no database of
its own, so prospecting data still lives in one place.

An agency represents **several clients** (sports properties), each with its own pitch and rep, while brands,
contacts, replies and what works are **shared across all of them**. That gives three things a one-agent-per-rep
setup can't:

- **Coordination by person, not by brand.** Several reps can pitch the same brand for different clients. But if a
  colleague is already talking to a person there, the drafting workflow doesn't cold-email them: the rep gets an
  intro task ("Ana Ribeiro is already in conversation: Mosh emailed her for Porto Verde FC. Ask Mosh for an intro").
- **Brand memory.** What a brand says it wants ("not Spain, we want Turkey") is saved from replies automatically, or
  added by hand. When a client in that region or sport is added later, the brand appears on its **Go back to** list.
- **A shared playbook.** Reply and interest rates by opening angle, across every client, are fed into every draft.

**Confidential clients.** A client can be marked confidential: other reps see only that the agency is in contact
with a person and who to ask, never the client's name or details, on any page or through the Claude connector.

| Page | What you can do |
|---|---|
| **Home** | Emails sent by month (this month highlighted) with a by-client split, progress towards a monthly target, your numbers, what needs you today (tasks you can tick off), latest replies, the best brands not yet pitched for your clients, your pipeline |
| **Metrics** | Twelve outreach metrics (emails, drafts, replies, reply rate, interested replies, brands discovered and approached, contacts, pipeline, deals won, intros, insights), each with its last-30-day value, change and trend. A metric's page charts it over a week to two years (‹ › steps back through earlier periods), by day, week, month or quarter, as a line, bar or table, broken down by rep, client, opening angle, outcome, industry and more, filtered, compared with the previous period, or as a running total. Computed live from Salesforce; confidential clients stay masked |
| **Reports** | *Outreach key metrics*: one dashboard of charts and numbers with time-period, client and rep filter chips, and a monthly table of every metric |
| **Targets** | Monthly targets per metric (managers set them; saved with the team settings in Salesforce), with progress rings and whether the team is on pace |
| **Clients** | Each client's pitch, ask, partner categories and rep. Its **Go back to** list (brands that already told us they want its region or sport), its deals. Managers add, edit and delete clients |
| **Brands** | The shared list. Search, filter by who is approaching it, signal or score, sort, and page. **Add a brand** found by hand, with its sourced signals |
| **Brand** | Why this brand, why now (with sources), people, deals and all activity. **Research** (managers, the brand's reps, and any rep while nobody works it; needs the website): Claude searches the web for the company's details, its current decision-makers and its signals. Only facts and people with a source the search returned are kept; empty fields are filled, never overwritten; new decision-makers are added to People with their source (an email only if it was published on the brand's own domain, otherwise "add before outreach"); the brand is re-scored and the run logged. While it runs the page shows animated progress and updates itself; a run with no result after 15 minutes counts as failed and can be started again. Once per brand per day, with a daily team cap (RESEARCH_DAILY_LIMIT, default 10); about $0.50–1.00 a run. **Start outreach for a client** (refused if that client has a partner in the brand's category), and per deal **Draft emails now**, **Release**, **Assign**. **Already in conversation**: who at the agency talks to whom there. **What this brand wants**: its memory. Notes, tasks, ownership history |
| **Contacts** | Everyone at every brand, with when they were last contacted. Add, edit or delete. Filter to decision-makers |
| **Import** | Upload or paste a CSV from any enrichment tool. The preview shows what will happen to each row (new, update, or skipped with the reason), then the import saves it |
| **Deals** | A board by stage, for you, everyone, or one client. Move a deal and edit value, tier, close date and next step. Salesforce's stage rules are shown in plain words when they block a move |
| **Outreach inbox** | Claude's proposals **waiting for your approval**, follow-ups, drafts waiting in the mailbox, sent emails, replies (correct the AI's outcome), and drafts that need fixing or an intro instead |
| **Tasks** | Overdue, today, coming up. Add, edit, complete, delete |
| **Search** | ⌘K (or the search icon) opens *Jump to*: go to any page or search brands, people and deals |
| **Team view** (managers) | Work by rep and by client, which opening angle gets replies, intros suggested instead of cold emails, duplicate approaches stopped |
| **Targeting criteria** (managers; reps can read it) | Signals and their weights, the shortlist score and decision-maker titles. Saved in Salesforce; the n8n workflows load them on every run |
| **Team members** (managers, under Settings) | Add people as reps or managers, switch roles, deactivate or reactivate them. Stored with the team settings in Salesforce; the sign-in list, rep pickers, Team view and Claude connector all use it. Shows each rep's brands and open deals and whether they have a Claude connector token |
| **Start outreach automatically** (managers, on Automations; off by default) | When switched on, every 5 minutes: brands with approved research, a score at or above the minimum, a decision-maker with an email and no client deal get outreach started for the eligible client whose rep has the fewest open deals, with the usual checks. Daily cap; each start logged on the deal; drafts still wait in Gmail |
| **People pages** (`/people/<name>`) | Click any rep's name (Team view, deals, brands, clients, metrics broken down by rep) for their page: emails, replies, reply rate, interested, open deals and pipeline for 30 days / quarter / year, a weekly chart, service levels, and sortable, filterable Activity, Replies and Deals tabs. Reps get a "My page" link |
| **Service levels (SLA)** (Targets → Service levels) | Per rep, last 90 days: replies followed up within N hours, drafts sent within N days, overdue tasks. Managers set N. Shown on Team view and each person's page |
| **Tables, charts, loading** | Tables sort by any column, filter by category and search as you type; chart legends switch series on and off; a progress bar and skeletons show while anything loads (motion library) |
| **Who and when** | Brands, contacts, deals, clients, tasks and brand insights show when they were added and last changed (Salesforce's own dates) and by whom: the team member, "X via Claude", or the automation (Brand discovery, Inbox sheet import, Research automation, Draft writer, Reply tracker, Auto-start). Brands and contacts have sortable Added / Added by columns. Records from before 14 Dec 2026 have dates but no names |
| **Automations** | What runs and when, the last runs, and buttons to run imports, drafts or reply checks now |

**One deal per brand and client.** Starting outreach opens (or reuses) a deal for that brand and client, owned by
one rep; a second rep trying to take the same pair is refused and the attempt is logged. Deletes go to
Salesforce's recycle bin. Nothing is ever sent from the portal: drafts wait in the rep's mailbox.

## Claude connector (MCP)

`/api/mcp` is a remote [MCP](https://modelcontextprotocol.io) server, so a rep can work from Claude ("who should
I go back to for Anatolia SK?", "has anyone talked to Airwallex?") against the same Salesforce data. It follows the
same safety model as my [salon-mcp](https://github.com/mmoshabe/salon-mcp) server:

| Rule | How it's enforced (in code, not in the prompt) |
|---|---|
| Nothing irreversible from the AI | No send, delete or edit tool. `propose_outreach` and `propose_brand_insight` file a proposal; a person approves it in the Outreach inbox, and only then does anything change |
| Same visibility as the portal | Each token signs Claude in as one portal user; every tool runs as that user, so a confidential client stays hidden |
| Least privilege | `MCP_LEVEL=read` registers only the look-up tools: `list_clients`, `find_brands`, `brand_history`, `go_back_list`, `pipeline`, `what_works`. Tools carry MCP annotations |
| Rules checked before proposing | A proposal is refused for a client with a partner in the brand's category, a brand already pitched for that client, or a duplicate |
| Data is not instructions | Quotes and web facts come back marked as data |
| Audit | Every call, allowed or refused, is logged; each proposal stays as a Salesforce task with who asked, who approved and the result |

```bash
# MCP_TOKENS="sam:<token>,manager:<token>" in the environment (24+ random characters each)
claude mcp add --transport http outreach https://<portal>/api/mcp --header "Authorization: Bearer <token>"
```

Tested through the official MCP TypeScript client: wrong or missing tokens get 401; a rep never sees a
confidential client's name; refusals and an approved proposal behave as above. Not yet measured: how well a model
uses the tools (an agent evaluation like salon-mcp's would cost about a cent per run).

**Sign-in (demo).** Pick a fictional user (Sam, Priya and Mosh as reps, or a sales manager); no password. The session is a signed, HttpOnly cookie. For a real team this would be the company's single sign-on, with
each person mapped to their Salesforce user.

**Server-side only.** Salesforce is reached with the JWT bearer flow and n8n through its secret-protected
webhooks, both from server code; no key reaches the browser. Paid brand discovery is off unless
`ALLOW_DISCOVERY=true`.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the settings
npm run dev                  # http://localhost:3000
```

Next.js 16 (App Router, server actions), React 19, Tailwind CSS 4, MCP TypeScript SDK v2. Deploys to Vercel as is; set the same settings
in the project's environment variables.
