"""Install or update the outreach hub workflows on the n8n server through n8n's public API, over an SSH tunnel.

No restart, so other workflows on the same n8n keep running. Credentials are created once and their ids saved to
.env; workflows are matched by name and updated in place. New workflows stay inactive until switched on.

    uv run python n8n/deploy.py                 # credentials (if missing) + build + install
    uv run python n8n/deploy.py --activate      # also switch the scheduled workflows on
    uv run python n8n/deploy.py --run setup     # trigger a workflow's webhook now (setup|discover|contacts|drafts|replies)
"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ENV = ROOT / ".env"
PRIVATE = ROOT / ".private"
def _ssh() -> list[str]:
    e = read_env()  # N8N_SSH_HOST (user@host) and N8N_SSH_KEY (path to the private key) in .env
    return ["ssh", "-i", os.path.expanduser(e["N8N_SSH_KEY"]), "-o", "ExitOnForwardFailure=yes", e["N8N_SSH_HOST"]]
LOCAL = 15678


def read_env() -> dict:
    out = {}
    for line in ENV.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            out[k.strip()] = v.strip().strip("'\"")
    return out


def set_env(key: str, value: str) -> None:
    lines = ENV.read_text().splitlines()
    lines = [l for l in lines if not l.startswith(f"{key}=")] + [f"{key}={value}"]
    ENV.write_text("\n".join(lines) + "\n")
    os.environ[key] = value


def tunnel() -> subprocess.Popen:
    SSH = _ssh()
    ip = subprocess.run(SSH + ["cd ~/n8n && sudo docker inspect $(sudo docker compose ps -q n8n) "
                               "--format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'"],
                        capture_output=True, text=True, check=True).stdout.strip()
    p = subprocess.Popen(SSH[:-1] + ["-N", "-L", f"{LOCAL}:{ip}:5678", SSH[-1]])
    for _ in range(50):
        try:
            socket.create_connection(("127.0.0.1", LOCAL), timeout=0.5).close()
            return p
        except OSError:
            time.sleep(0.2)
    p.kill()
    raise SystemExit("SSH tunnel to n8n did not open")


def ensure_credentials(api: httpx.Client, env: dict) -> None:
    if not env.get("N8N_SF_CRED_ID"):
        r = api.post("/credentials", json={"name": "Salesforce JWT (outreach hub)", "type": "salesforceJwtApi", "data": {
            "environment": "production", "clientId": (PRIVATE / "consumer_key.txt").read_text().strip(),
            "username": env["SF_USERNAME"], "privateKey": (PRIVATE / "n8n_sf.key").read_text(),
            "myDomainUrl": env["SF_INSTANCE_URL"]}})
        r.raise_for_status()
        set_env("N8N_SF_CRED_ID", r.json()["id"])
        print("created Salesforce credential")
    if not env.get("N8N_WEBHOOK_CRED_ID"):
        secret = env.get("OUTREACH_WEBHOOK_SECRET") or secrets.token_urlsafe(32)
        set_env("OUTREACH_WEBHOOK_SECRET", secret)
        r = api.post("/credentials", json={"name": "Outreach hub webhook secret", "type": "httpHeaderAuth",
                                           "data": {"name": "x-outreach-secret", "value": secret}})
        r.raise_for_status()
        set_env("N8N_WEBHOOK_CRED_ID", r.json()["id"])
        print("created webhook credential")


ALLOWED_SETTINGS = {"executionOrder", "saveDataSuccessExecution", "saveDataErrorExecution", "saveManualExecutions",
                    "executionTimeout", "timezone", "saveExecutionProgress"}


def install(api: httpx.Client, activate: bool) -> None:
    subprocess.run([sys.executable, str(HERE / "build_workflows.py")], check=True, env={**os.environ, **read_env()})
    current = {}
    cursor = None
    while True:
        r = api.get("/workflows", params={"limit": 250, **({"cursor": cursor} if cursor else {})}).json()
        current.update({w["name"]: w for w in r["data"]})
        cursor = r.get("nextCursor")
        if not cursor:
            break
    for f in sorted((HERE / "build").glob("*.json")):
        w = json.loads(f.read_text())
        body = {"name": w["name"], "nodes": w["nodes"], "connections": w["connections"],
                "settings": {k: v for k, v in w["settings"].items() if k in ALLOWED_SETTINGS}}
        if w["name"] in current:
            wid = current[w["name"]]["id"]
            r = api.put(f"/workflows/{wid}", json=body)
            verb = "updated"
        else:
            r = api.post("/workflows", json=body)
            verb = "created"
        if r.status_code >= 300:
            raise SystemExit(f"{w['name']}: {r.status_code} {r.text[:500]}")
        wid = r.json()["id"]
        line = f"{verb} {w['name']} ({wid})"
        if activate:
            a = api.post(f"/workflows/{wid}/activate")
            line += " active" if a.status_code < 300 else f" NOT activated: {a.text[:200]}"
        print(line)


def activate_one(api: httpx.Client, name_part: str, on: bool = True) -> None:
    for w in api.get("/workflows", params={"limit": 250}).json()["data"]:
        if name_part in w["name"]:
            r = api.post(f"/workflows/{w['id']}/{'activate' if on else 'deactivate'}")
            print(w["name"], "->", "active" if on else "inactive", "" if r.status_code < 300 else r.text[:300])


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--activate", action="store_true")
    ap.add_argument("--webhooks-only", action="store_true", help="activate every workflow (needed for webhook runs)")
    ap.add_argument("--deactivate", action="store_true")
    ap.add_argument("--on", help="activate workflows whose name contains this text")
    ap.add_argument("--off", help="deactivate workflows whose name contains this text")
    ap.add_argument("--last", help="show the latest run of workflows whose name contains this text")
    ap.add_argument("--run", help="trigger a workflow's webhook: setup|discover|contacts|drafts|replies")
    a = ap.parse_args()
    env = read_env()
    if not env.get("N8N_API_KEY"):
        raise SystemExit("Add N8N_API_KEY to .env first")
    if a.last:
        last_runs(a.last)
        return 0
    t = tunnel()
    try:
        api = httpx.Client(base_url=f"http://127.0.0.1:{LOCAL}/api/v1", headers={"X-N8N-API-KEY": env["N8N_API_KEY"]}, timeout=60)
        if a.run:
            r = httpx.post(f"http://127.0.0.1:{LOCAL}/webhook/outreach-hub-{a.run}",
                           headers={"x-outreach-secret": env["OUTREACH_WEBHOOK_SECRET"]}, timeout=900)
            print(r.status_code, r.text[:3000])
            return 0
        if a.on or a.off:
            activate_one(api, a.on or a.off, on=bool(a.on))
            return 0
        if a.deactivate:
            activate_one(api, "Outreach hub", on=False)
            return 0
        ensure_credentials(api, env)
        ensure_google(api, read_env(), Path(os.path.expanduser(read_env().get('GOOGLE_CLIENT_ENV', str(ROOT / '.env')))))
        install(api, a.activate)
        if a.webhooks_only:
            activate_one(api, "Outreach hub")
    finally:
        t.terminate()
    return 0



def ensure_google(api: httpx.Client, env: dict, client_env: Path) -> None:
    """A Google OAuth credential reusing the existing OAuth client (same redirect URI on this host).
    Scopes: create drafts (gmail.compose), read the outreach threads (gmail.readonly), the inbox sheet (spreadsheets).
    You then click Connect once in the n8n editor to sign in with your Google account."""
    if env.get("N8N_GOOGLE_CRED_ID"):
        return
    src = {}
    for line in client_env.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            src[k.strip()] = v.strip().strip("'\"")
    r = api.post("/credentials", json={"name": "Google (outreach hub): drafts, read replies, sheets", "type": "oAuth2Api", "data": {
        "grantType": "authorizationCode", "authUrl": "https://accounts.google.com/o/oauth2/v2/auth",
        "accessTokenUrl": "https://oauth2.googleapis.com/token", "clientId": src["GOOGLE_CLIENT_ID"],
        "clientSecret": src["GOOGLE_CLIENT_SECRET"], "authentication": "body",
        "scope": "https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/gmail.readonly "
                 "https://www.googleapis.com/auth/spreadsheets",
        "authQueryParameters": "access_type=offline&prompt=consent"}})
    if r.status_code >= 300:
        raise SystemExit(f"Google credential: {r.status_code} {r.text[:400]}")
    set_env("N8N_GOOGLE_CRED_ID", r.json()["id"])
    print("created Google credential: click Connect on it in the n8n editor")



def last_runs(name_part: str, n: int = 1) -> None:
    """Print the latest executions of a workflow: status, and per node the item count or the error."""
    env = read_env()
    t = tunnel()
    try:
        api = httpx.Client(base_url=f"http://127.0.0.1:{LOCAL}/api/v1", headers={"X-N8N-API-KEY": env["N8N_API_KEY"]}, timeout=60)
        wid = next(w["id"] for w in api.get("/workflows", params={"limit": 250}).json()["data"] if name_part in w["name"])
        for e in api.get("/executions", params={"workflowId": wid, "limit": n, "includeData": "true"}).json()["data"]:
            print(f"execution {e['id']}: {e['status']} {e.get('startedAt', '')[:19]}")
            rd = ((e.get("data") or {}).get("resultData") or {})
            for node, runs in (rd.get("runData") or {}).items():
                r = runs[-1]
                if r.get("error"):
                    print(f"  {node}: ERROR {r['error'].get('message', '')[:300]} {str(r['error'].get('description', ''))[:300]}")
                else:
                    outs = (r.get("data") or {}).get("main") or [[]]
                    print(f"  {node}: " + " | ".join(str(len(o or [])) for o in outs) + " item(s)")
            if rd.get("error"):
                print("  workflow error:", rd["error"].get("message", "")[:300])
    finally:
        t.terminate()


if __name__ == "__main__":
    sys.exit(main())
