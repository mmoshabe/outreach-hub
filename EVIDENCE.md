# Evidence sheet: outreach hub (proof of concept)

**Problem.** A sales team where every person runs their own AI agent, criteria, contact lists and email drafts.
Two people can approach the same executive, what works isn't shared, and nobody sees the whole pipeline. The ask
was consolidation, with people still in control of what gets sent.

**What I built, myself.**

- **The production version:** four n8n workflows (discover brands, import decision-makers, draft first emails,
  track sends and replies) on a self-hosted n8n server, with Salesforce as the single record, Gmail for drafts and
  Claude for research, drafting and reply classification. Built from code and installed through n8n's API.
- **In Salesforce:** a Claim Brand screen flow, validation rules for one rep per brand and partner conflicts,
  prospect and outreach fields, list views, and a JWT-bearer connected app so n8n signs in with no password.
- **The first prototype:** the same logic in Python with SQLite and Outlook `.eml` drafts.

**How I tested it.**

- 28 offline tests: workflow wiring, a check that no workflow can send email, and every n8n code node run under
  Node with stubbed inputs (scoring, contact filtering, draft checks, send/reply detection, Salesforce failures).
- 16 of those cover the Python prototype, including five kinds of bad draft.
- Then a live run of every workflow on 11 December 2026: real web research, fictional contacts at a real
  company, drafts into my own Gmail, and a reply sent from a second mailbox.

**Live results.**

| Step | Result | AI cost |
|---|---|---|
| Discover | 1 brand saved with two sourced signals, score 7 | $0.56 (Claude Opus 5.5 + web search) |
| Import | 2 decision-makers imported; a Marketing Manager skipped; a duplicate stored once | – |
| Claim | Deal opened; a second rep's claim refused | – |
| Draft | 2 drafts passed the checks and reached Gmail Drafts | $0.01 (Claude Sonnet 5.5) |
| Send | Task closed as Sent | – |
| Reply | Classified Interested; high-priority follow-up task created | <$0.01 |

**What went wrong, and what I did.**

1. **Too few brands.** The first discovery run confirmed one brand out of five because my search limit (6) was too
   low. Claude reported the candidates it couldn't verify instead of inventing facts. I raised the limit to 12 and
   let single-signal brands through, since the score decides the shortlist.
2. **A silent integration failure.** Salesforce's composite API returned success while rejecting one field
   (`Task.Type` isn't available in that org). The deal stayed "Requested", so the next run would have emailed the
   same people again. I switched the workflow off within minutes, recorded the two drafts by hand, fixed the field,
   and added a step after every composite call that fails the run when any part is rejected, with a test.
3. **An inference the checks couldn't catch** (prototype). A draft congratulated a CMO on joining because a fact
   said the brand had appointed a new CMO, but nothing said it was her. Code catches invented numbers and wrong
   names, not wrong inferences, which is why a person reviews every draft. I tightened the instructions.
4. **A suspicious reply.** Claude noticed the reply was signed by the sender, not the contact, and suggested
   confirming it before booking. It was my own test reply.

**Not measured.** Time saved, reply rates or revenue. Those need a real team; Salesforce records the reply outcome
and opening angle of every email, which is where they would be reported.

**Limits.** Fictional contacts; one brand in the live run; one reply. Gmail rather than Outlook (the Outlook swap is
two steps, described in the README but not run). The prototype's Graph route was never run against a live mailbox.
