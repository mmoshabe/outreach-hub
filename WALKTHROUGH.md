# 5-minute walkthrough

Show what the sales team sees first. Open n8n only if they ask how it works.

**Before the call:** a brand nobody has claimed yet; tabs open in this order: the brand in Salesforce, the inbox
Google Sheet, n8n workflow 3, Gmail Drafts, Salesforce tasks. Do Not Disturb on. Have a recording as backup.

**Opening (one sentence, answer first):** "Your team keeps working in Salesforce and their mailbox. Behind it
there's one shared list and one set of rules, so nobody approaches a brand a colleague already owns, and everyone
sees what's working."

1. **The shared list (45 s), Salesforce.** "Claude searches for brands that match your criteria: raised money, going
   public, entering the US. Every fact has its source; if it can't find one, the fact doesn't go in." Point to the
   score and the signal links.
2. **Contacts (30 s), the Sheet.** "Reps paste the export from your contact tool here. Only people who can approve a
   budget go into Salesforce, and each person only once." Point to the status column.
3. **Claiming (45 s), Salesforce.** Click Claim Brand as Sam, then again as Priya: "Already taken." "This rule lives
   in Salesforce itself, so it holds whichever tool writes to the record."
4. **The draft (60 s), n8n then Gmail.** Click Execute workflow on workflow 3 (instead of waiting 5 minutes), then
   open Drafts. "It opens with why this brand, why now. Code checks it for invented numbers, the wrong name or a
   pushy tone; a failing draft never reaches the mailbox. The rep edits and presses Send. Nothing is sent
   automatically."
5. **Replies (45 s), Salesforce tasks.** "When the contact replies, Claude sorts it, the outcome is saved for the whole
   team, and the rep gets the next step." Show the reply task, including the flagged signature.
6. **Close (30 s).** "I built all of it myself, with fictional contacts. What I haven't measured is time saved or reply
   rates; those need your team. First I'd confirm your criteria, where the shared list should live, and your rules
   for storing contact data."

**If they ask how it works:** open n8n and use the same three parts: where people work (Salesforce and the
mailbox), how the automation runs (four scheduled workflows), where the information is stored (only Salesforce).
Outlook is a swap of the two Gmail steps.

**Don't:** lead with n8n or code, show the contacts without saying they're fictional, or send a draft to a real
address.
