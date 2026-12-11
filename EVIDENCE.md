# Evidence sheet: outreach hub (proof of concept)

**Problem.** A sales team where every person runs their own AI agent, contact lists and email drafts. Risk of two
people approaching the same executive; no shared view of what works.

**What I built, myself.** The whole proof of concept: shared scoring criteria, contact import that keeps only
decision-makers, one-owner-per-brand check, Claude drafting with checks in code, Outlook drafts (.eml, plus a
Microsoft Graph route), and the team board.

**How I tested it.** 16 automated tests that run without the AI (a fake returns chosen drafts), covering scoring,
conflicts, duplicate contacts, blocked second approaches, stale claims, five kinds of bad draft, the Outlook file
and the Graph request. Then the full scenario with real Claude drafts on fictional data.

**Live run (11 Dec 2026, Claude Sonnet 5.5, fictional data).** 3 drafts, all passed the checks first time; $0.015 in
total ($0.005 per draft). A second claim on the same brand was stopped. Reading the drafts myself, I found one the
checks couldn't catch: the email to Kairo's CMO congratulated her on joining, because a fact said Kairo had
appointed a new CMO, but nothing said it was her. Code checks catch invented numbers and wrong names, not a wrong
inference; that is why a person reviews every draft. I tightened the instructions so the model doesn't assume facts
about the recipient. Opening the draft in Outlook wasn't verified on my machine (no Outlook installed); the file
carries the standard unsent-draft marker and a test confirms it.

**Result.** A working end-to-end flow on fictional data: a second approach to the same brand is stopped with who
and when; drafts that fail a check never reach Outlook; the board shows owners, outcomes and which opening angles
get replies. **Not measured:** time saved, reply rates or revenue. Those need a real team; the board is where they
would be tracked.

**What I'd validate first with a real team.** Where the shared list lives (CRM), the real criteria, enrichment-tool
licences and contact-data rules, and how replies are captured.

**Limits.** Fictional data and simulated replies. Graph route not run against a live mailbox; Outlook draft opening not verified here. Replies are logged by hand.
