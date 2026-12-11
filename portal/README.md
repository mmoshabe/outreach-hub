# Outreach portal

**Live demo:** https://outreach-hub-portal.vercel.app (fictional contacts; access code on request)

One screen for the sales team, built **on top of the tools already connected**: it reads and writes Salesforce
(the single record) and starts the existing n8n workflows. It has no database of its own, so there is still only
one place where prospecting data lives.

| Page | Who | What |
|---|---|---|
| **Brands** | Everyone | The shared list: score, signals with source links, contacts, owner. Filter by free to claim / mine. **Claim** applies the same rules as Salesforce's Claim Brand button: a second rep is told who has the brand and since when, and the stopped attempt is recorded |
| **Brand** | Everyone | Why this brand, why now (sourced signals), decision-makers, the deal, and every draft, send and reply with its text. **Draft now** / **Check replies** start the n8n workflows instead of waiting for the schedule |
| **My outreach** | Reps (managers see all) | Drafts waiting in the mailbox, follow-ups after replies (high priority when interested), sent and replied |
| **Team view** | Managers | Brands claimed, emails sent, replies, interested, duplicate approaches stopped; by rep; **which opening angle gets replies**; reply outcomes |
| **Import contacts** | Everyone | How enrichment exports reach Salesforce, a link to the inbox sheet, and **Import now** |

**Rules stay in Salesforce.** Claiming writes the same fields as the Salesforce flow, and Salesforce's validation
rules (one rep per brand within 60 days, no claims on partner conflicts) still apply, so the portal can't bypass
them. Nothing is ever sent from the portal: drafts wait in the rep's mailbox.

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
