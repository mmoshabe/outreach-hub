# Evidence sheet: outreach hub (proof of concept)

**Problem.** A sales team where every person runs their own AI agent, contact lists and email drafts. Risk of two
people approaching the same executive; no shared view of what works.

**What I built, myself.** The whole proof of concept: shared scoring criteria, contact import that keeps only
decision-makers, one-owner-per-brand check, Claude drafting with checks in code, Outlook drafts (.eml, plus a
Microsoft Graph route), and the team board.

**How I tested it.** 16 automated tests that run without the AI (a fake returns chosen drafts), covering scoring,
conflicts, duplicate contacts, blocked second approaches, stale claims, five kinds of bad draft, the Outlook file
and the Graph request. Then the full scenario with real Claude drafts on fictional data.

**Result.** A working end-to-end flow on fictional data: a second approach to the same brand is stopped with who
and when; drafts that fail a check never reach Outlook; the board shows owners, outcomes and which opening angles
get replies. **Not measured:** time saved, reply rates or revenue. Those need a real team; the board is where they
would be tracked.

**What I'd validate first with a real team.** Where the shared list lives (CRM), the real criteria, enrichment-tool
licences and contact-data rules, and how replies are captured.

**Limits.** Fictional data. Graph route not run against a live mailbox. Replies are logged by hand.
