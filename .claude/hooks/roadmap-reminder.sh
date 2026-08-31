#!/usr/bin/env bash
# SessionStart hook — inietta lo stato della roadmap nel contesto di ogni sessione.
# Fonte unica di verita': docs/ROADMAP.md. Se il file non c'e', esce in silenzio.
set -u

ROOT="${CLAUDE_PROJECT_DIR:-$(pwd)}"
FILE="$ROOT/docs/ROADMAP.md"
[ -f "$FILE" ] || exit 0

open_count=$(grep -c '^- \[ \]' "$FILE" 2>/dev/null || true)
done_count=$(grep -c '^- \[x\]' "$FILE" 2>/dev/null || true)
next=$(grep '^- \[ \]' "$FILE" | head -6)
updated=$(grep -m1 'Aggiornato per l' "$FILE" | sed 's/^> *//')

# Manual steps (migrations, DNS, env vars) that no git push will apply.
DEPLOY_FILE="$ROOT/docs/DEPLOY-PENDING.md"
deploy_line=""
if [ -f "$DEPLOY_FILE" ]; then
  deploy_open=$(grep -c '^- \[ \]' "$DEPLOY_FILE" 2>/dev/null || true)
  if [ "${deploy_open:-0}" -gt 0 ]; then
    deploy_line="
ATTENZIONE — ${deploy_open} azioni manuali in sospeso per la produzione (docs/DEPLOY-PENDING.md): migrazioni, DNS o env var che nessun deploy applica da solo. Quando Lorenzo dice che sta per andare in produzione, aprire quel file e guidarlo riga per riga."
  fi
fi

# Product decisions that only the Black Sheep crew can make.
TEAM_FILE="$ROOT/docs/DOMANDE-PER-IL-TEAM.md"
team_line=""
if [ -f "$TEAM_FILE" ]; then
  team_open=$(grep -c '^- \[ \]' "$TEAM_FILE" 2>/dev/null || true)
  if [ "${team_open:-0}" -gt 0 ]; then
    team_line="
${team_open} domande aperte per i soci in docs/DOMANDE-PER-IL-TEAM.md. Quando Lorenzo dice che parla con i ragazzi / il team / il locale, aprire quel file e presentargliele in italiano semplice, senza gergo tecnico."
  fi
fi

CTX="ROADMAP BLACK SHEEP — docs/ROADMAP.md (${done_count:-0} fatti / ${open_count:-0} aperti). ${updated}
Prossimi task aperti:
${next}
${deploy_line}${team_line}

Regola: leggi docs/ROADMAP.md prima di proporre lavoro nuovo. Quando chiudi un task, spunta la casella nello stesso commit del codice e aggiorna la data in cima al file. Le idee nuove vanno in 'Parcheggio', non diventano fasi senza discussione."

CTX="$CTX" python -c "
import json, os
print(json.dumps({'hookSpecificOutput': {'hookEventName': 'SessionStart', 'additionalContext': os.environ['CTX']}}))
" 2>/dev/null || printf '%s\n' "$CTX"
