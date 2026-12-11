"""Put the draft where salespeople already work: their Outlook Drafts folder.

Two routes:
- `write_eml`: an .eml file marked as unsent. Double-click it and Outlook (Windows or Mac) opens it as an editable
  draft, ready to send. Works with no setup, which is what the demo uses.
- `graph_create_draft`: creates the draft directly in the person's Drafts folder through Microsoft Graph
  (POST /me/messages). Needs an Entra app registration and the Mail.ReadWrite permission. Not exercised against a
  live mailbox in this proof of concept; covered by a test against a mocked Graph endpoint.
Nothing is ever sent automatically: the salesperson reviews and presses Send.
"""

from __future__ import annotations

import re
from email.message import EmailMessage
from pathlib import Path

import httpx

GRAPH = "https://graph.microsoft.com/v1.0"


def write_eml(folder: str | Path, sender: str, to_name: str, to_email: str, subject: str, body: str) -> Path:
    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = f"{to_name} <{to_email}>"
    msg["Subject"] = subject
    msg["X-Unsent"] = "1"  # tells Outlook to open it as a draft with a Send button
    msg.set_content(body)
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / (re.sub(r"[^a-z0-9]+", "-", f"{to_name} {subject}".lower()).strip("-")[:80] + ".eml")
    path.write_bytes(bytes(msg))
    return path


def graph_create_draft(token: str, to_name: str, to_email: str, subject: str, body: str,
                       transport: httpx.BaseTransport | None = None) -> str:
    """Create a draft in the signed-in user's Drafts folder; returns its message id."""
    with httpx.Client(transport=transport, timeout=30) as c:
        r = c.post(f"{GRAPH}/me/messages", headers={"Authorization": f"Bearer {token}"}, json={
            "subject": subject,
            "body": {"contentType": "Text", "content": body},
            "toRecipients": [{"emailAddress": {"address": to_email, "name": to_name}}]})
        r.raise_for_status()
        return r.json()["id"]
