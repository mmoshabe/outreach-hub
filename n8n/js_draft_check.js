// Checks every AI draft before it can reach a mailbox. Same rules as src/outreach_hub/draft.py.
const PUSHY = ["i hope this email finds you well", "i hope this finds you well", "act now", "limited time",
  "don't miss", "once-in-a-lifetime", "exclusive opportunity", "game-changer", "game changer", "synergy",
  "world-class", "unparalleled", "guarantee", "circle back", "just following up", "revolutionary"];
const PLACEHOLDER = /\[[^\]]{1,40}\]|\{[^}]{1,40}\}|<[A-Z][^>]{0,30}>|lorem ipsum/i;
const nums = t => new Set((t.match(/\b\d[\d,.]*\b/g) || []).map(n => n.replace(/[.,]+$/, '').replace(/,/g, '')).filter(Boolean));

function checkDraft(d, ctx) {
  const problems = [], warnings = [];
  const body = d.body || '', bodyL = body.toLowerCase();
  const words = body.split(/\s+/).filter(Boolean).length;
  if (words < 70 || words > 170) problems.push(`Email is ${words} words; aim for 80-150`);
  if (!d.subject || d.subject.length > 80) problems.push('Subject line is missing or too long');
  if (PLACEHOLDER.test(d.subject + ' ' + body)) problems.push('Email contains a placeholder (for example [Name])');
  const first = (ctx.firstName || '').toLowerCase();
  if (first && !body.split(/\s+/).slice(0, 6).join(' ').toLowerCase().includes(first)) problems.push(`Email doesn't greet ${ctx.firstName} by name`);
  const brandWord = (ctx.brand || '').split(/\s+/)[0].toLowerCase();
  if (brandWord && !bodyL.includes(brandWord)) problems.push("Email never names the brand: it isn't personalised");
  const pushy = PUSHY.filter(p => bodyL.includes(p));
  if (pushy.length) problems.push('Reads like a sales email: ' + pushy.join(', '));
  const ids = new Set(ctx.facts.map(f => f.id));
  const unknown = (d.facts_used || []).filter(f => !ids.has(f));
  if (unknown.length) problems.push("Email cites facts that aren't on the brand's record: " + unknown.join(', '));
  if (!(d.facts_used || []).length) problems.push("Email doesn't use any researched fact about the brand");
  if (!ctx.facts.some(f => f.signal === d.angle)) problems.push(`Lead angle '${d.angle}' isn't one of this brand's signals`);
  const allowed = nums(ctx.facts.map(f => f.text).join(' ') + ' ' + ctx.propertySummary + ' ' + ctx.ask);
  const invented = [...nums(d.subject + ' ' + body)].filter(n => !allowed.has(n)).sort();
  if (invented.length) problems.push("Numbers that aren't in the brand's facts or the property description: " + invented.join(', '));
  if (/https?:\/\//.test(body)) warnings.push('Email contains a link: check it before sending');
  if (!body.includes('?')) warnings.push('No clear question or ask');
  return { problems, warnings };
}
