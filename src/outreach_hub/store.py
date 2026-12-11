"""The shared prospect list: one place every salesperson reads before approaching a brand.

SQLite stands in for the CRM here. The tables map one-to-one onto CRM records (brand = Account, contact = Contact,
outreach = Activity), so the same rules work on Salesforce or HubSpot.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS brands (
  domain TEXT PRIMARY KEY, name TEXT NOT NULL, industry TEXT, hq TEXT,
  facts TEXT NOT NULL DEFAULT '[]', score INTEGER NOT NULL DEFAULT 0, reasons TEXT NOT NULL DEFAULT '[]',
  conflict TEXT, owner TEXT, claimed_at TEXT, last_activity TEXT, found_by TEXT);
CREATE TABLE IF NOT EXISTS contacts (
  email TEXT PRIMARY KEY, brand_domain TEXT NOT NULL REFERENCES brands(domain), name TEXT NOT NULL, title TEXT,
  source TEXT);
CREATE TABLE IF NOT EXISTS outreach (
  id INTEGER PRIMARY KEY AUTOINCREMENT, brand_domain TEXT NOT NULL, contact_email TEXT NOT NULL, rep TEXT NOT NULL,
  subject TEXT, body TEXT, angle TEXT, problems TEXT NOT NULL DEFAULT '[]', status TEXT NOT NULL,
  outcome TEXT, created_at TEXT NOT NULL, sent_at TEXT, outcome_at TEXT, cost_usd REAL NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, kind TEXT NOT NULL, rep TEXT, brand_domain TEXT,
  detail TEXT);
"""


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class Store:
    def __init__(self, path: str | Path = ":memory:"):
        if str(path) != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect(str(path))
        self.db.row_factory = sqlite3.Row
        self.db.executescript(SCHEMA)

    def q(self, sql: str, *args) -> list[sqlite3.Row]:
        return self.db.execute(sql, args).fetchall()

    def one(self, sql: str, *args) -> sqlite3.Row | None:
        rows = self.q(sql, *args)
        return rows[0] if rows else None

    def run(self, sql: str, *args) -> int:
        cur = self.db.execute(sql, args)
        self.db.commit()
        return cur.lastrowid

    def event(self, kind: str, rep: str | None = None, brand: str | None = None, **detail) -> None:
        self.run("INSERT INTO events(at, kind, rep, brand_domain, detail) VALUES (?,?,?,?,?)",
                 now(), kind, rep, brand, json.dumps(detail))

    def brand(self, key: str) -> sqlite3.Row | None:
        """Find a brand by domain or by name, ignoring case."""
        return self.one("SELECT * FROM brands WHERE domain = ? OR lower(name) = lower(?)", key, key)
