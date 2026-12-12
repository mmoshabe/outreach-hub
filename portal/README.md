# Outreach portal

**Live demo:** https://outreach-hub-portal.vercel.app (fictional contacts; access code on request)

The front end of the whole outreach system, built for people who never open Salesforce, n8n or a spreadsheet.
It reads and writes Salesforce (the single record) and starts the existing n8n workflows. It has no database of
its own, so prospecting data still lives in one place.

| Page | What you can do |
|---|---|
| **Home** | Your numbers, what needs you today (tasks you can tick off), latest replies, free brands to claim, your pipeline |
| **Brands** | The shared list. Search, filter by owner, signal or score, sort, and page. **Add a brand** found by hand, with its sourced signals |
| **Brand** | Overview (why this brand, why now, with sources), people, the deal and all activity. **Edit** any detail or signal. **Claim**, **Draft emails now**, **Release**, **Not a fit**. Notes and tasks. Ownership history. Managers can also **Assign** and **Delete** |
| **Contacts** | Everyone at every brand, with when they were last contacted. Add, edit or delete. Filter to decision-makers |
| **Import** | Upload or paste a CSV from any enrichment tool. The preview shows what will happen to each row (new, update, or skipped with the reason: not a decision-maker, duplicate, unknown brand), then the import saves it |
| **Deals** | A board by stage. Move a deal and edit value, tier, close date and next step. Add people with their role. Salesforce's stage rules are shown in plain words when they block a move |
| **Outreach inbox** | Follow-ups, drafts waiting in the mailbox, sent emails waiting for a reply, replies (correct the AI's outcome), and drafts that need fixing (write a new one or dismiss) |
| **Tasks** | Overdue, today, coming up. Add, edit, complete, delete |
| **Search** | Brands, people and deals from the header on every page |
| **Team view** (managers) | Who owns what, emails, replies and interest by rep, which opening angle gets replies, duplicate approaches stopped |
| **Targeting criteria** (managers; reps can read it) | Signals and their weights, the shortlist score, decision-maker titles and the property pitch. Saved in Salesforce, and the n8n workflows load them on every run. Re-scoring every brand is optional |
| **Automations** | What runs and when, the last runs, and buttons to run imports, drafts or reply checks now |

**Rules stay in Salesforce.** Claiming writes the same fields as the Salesforce flow, and its validation rules
(one rep per brand within 60 days, no claims on partner conflicts, stage requirements) still apply, so the
portal can't bypass them. A manager's reassignment clears the owner first so it passes the one-rep rule. Deletes
go to Salesforce's recycle bin. Nothing is ever sent from the portal: drafts wait in the rep's mailbox.

**Sign-in (demo).** Fictional users (Sam, Priya and Mosh as reps, plus a sales manager) and one shared access
code; the session is a signed, HttpOnly cookie. For a real team this would be the company's single sign-on, with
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

Next.js 16 (App Router, server actions), React 19, Tailwind CSS 4. Deploys to Vercel as is; set the same settings
in the project's environment variables.
