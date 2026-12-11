#!/usr/bin/env bash
# The demo scenario, start to finish. Fictional brands, people and replies.
# The two `hub draft` steps call Claude (a few cents in total); everything else runs offline.
set -euo pipefail
cd "$(dirname "$0")/.."
step() { printf '\n\033[1m== %s\033[0m\n' "$*"; }

uv run hub reset
step "1. This week's research goes to one shared list, scored on the team's criteria"
uv run hub research data/research_feed.yaml
step "2. Contacts from the enrichment tool: decision-makers only, each person once"
uv run hub contacts data/enrichment_export.csv
step "3. Sam takes Lumio Pay"
uv run hub claim "Lumio Pay" --rep Sam
step "4. Priya's research found Lumio Pay too: she's stopped before a second approach"
uv run hub claim "Lumio Pay" --rep Priya || true
step "5. Priya takes Kairo Motors instead"
uv run hub claim "Kairo Motors" --rep Priya
step "6. AI drafts; code checks; drafts land in Outlook for a person to send"
uv run hub draft "Lumio Pay" --rep Sam
uv run hub draft "Kairo Motors" --rep Priya
step "7. They send from Outlook; replies are logged for the whole team (simulated replies)"
uv run hub sent "Lumio Pay" --rep Sam
uv run hub sent "Kairo Motors" --rep Priya
uv run hub outcome ana.ribeiro@lumiopay.example interested || true
uv run hub outcome tomas.lindqvist@lumiopay.example "no reply" || true
uv run hub outcome minjun.park@kairomotors.example "not now" || true
step "8. Anyone can check before approaching a brand"
uv run hub who "Lumio Pay"
uv run hub report
uv run hub board --open
