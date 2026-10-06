# BLACK SHEEP — guided production deploy (Windows PowerShell 5.1)
#
# Run it from the repo root:  .\scripts\deploy-prod.ps1
#
# It refuses to deploy until the things that silently break production are
# verified: the migrations, the signing secret, and the site URL. Nothing here
# is destructive before the final confirmation, and the deploy itself is the
# last step, behind an explicit "DEPLOY" typed by hand.
#
# What it does NOT do: log you in (that is a browser flow) and run the SQL
# migrations (those belong in the Supabase editor, by hand, one paste).

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

function Step($n, $text) { Write-Host "`n[$n] $text" -ForegroundColor Cyan }
function Ok($text)       { Write-Host "    OK  $text" -ForegroundColor Green }
function Warn($text)     { Write-Host "    !   $text" -ForegroundColor Yellow }
function Fail($text)     { Write-Host "    X   $text" -ForegroundColor Red }

# --- 1. Vercel login -------------------------------------------------------
Step 1 "Accesso a Vercel"
# Niente "2>$null" sui comandi nativi: in PowerShell 5.1 la redirezione dello
# stderr trasforma ogni riga in un ErrorRecord e, con ErrorActionPreference =
# Stop, diventa un errore terminante. La CLI di Vercel scrive il banner e il
# "Logged in as" proprio sullo stderr, quindi il controllo falliva con Lorenzo
# regolarmente autenticato. L'unico segnale affidabile e' il codice di uscita.
$who = vercel whoami | Select-Object -Last 1
if ($LASTEXITCODE -ne 0) {
  Fail "Non sei autenticato. Esegui 'vercel login', completa nel browser, poi rilancia questo script."
  exit 1
}
if ($who) { Ok "autenticato come $($who.ToString().Trim())" } else { Ok "autenticato" }

# --- 2. Migrations already applied? ---------------------------------------
Step 2 "Migrazioni sul database"
Write-Host "    Hai gia' eseguito docs/deploy/migrazioni-prod.sql nel SQL editor"
Write-Host "    di Supabase PRODUZIONE, con le verifiche A e B a posto?"
$migr = Read-Host "    Scrivi SI per confermare"
if ($migr -ne "SI") {
  Fail "Fermati qui: il codice nuovo scrive su colonne che devono gia' esistere."
  Write-Host "    Apri docs/deploy/migrazioni-prod.sql, incollalo, poi rilancia."
  exit 1
}
Ok "migrazioni confermate"

# --- 3. Environment variables ---------------------------------------------
Step 3 "Variabili d'ambiente di produzione"
# Stesso motivo di sopra: nessuna redirezione dello stderr.
$envNames = vercel env ls production | Out-String
if ($LASTEXITCODE -ne 0) { Fail "non riesco a leggere le variabili d'ambiente del progetto"; exit 1 }

if ($envNames -match "QR_SIGNING_SECRET") {
  Ok "QR_SIGNING_SECRET gia' presente (non la tocco: cambiarla invaliderebbe i pass gia' inviati)"
} else {
  Warn "QR_SIGNING_SECRET mancante: la genero e la carico ora"
  $secret = node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  $secret | vercel env add QR_SIGNING_SECRET production
  if ($LASTEXITCODE -ne 0) {
    Fail "non sono riuscito a creare QR_SIGNING_SECRET: senza, i pass di ingresso non funzionano."
    exit 1
  }
  Ok "QR_SIGNING_SECRET creata (il valore non e' mai stato stampato a schermo)"
}

if ($envNames -match "CRON_SECRET") { Ok "CRON_SECRET presente" } else { Warn "CRON_SECRET assente: il cron di sunset rispondera' 401" }

# NEXT_PUBLIC_SITE_URL must already include the /newsletter base path, or the
# pass links and the confirm links land on a URL that does not exist.
Step 4 "Controllo di NEXT_PUBLIC_SITE_URL"
$tmp = Join-Path $env:TEMP "bs-env-check.txt"
vercel env pull $tmp --environment=production --yes | Out-Null
$siteUrl = (Select-String -Path $tmp -Pattern '^NEXT_PUBLIC_SITE_URL=' | Select-Object -First 1).Line
Remove-Item $tmp -Force -ErrorAction SilentlyContinue

if (-not $siteUrl) {
  Fail "NEXT_PUBLIC_SITE_URL non e' impostata in produzione."
  exit 1
}
$siteUrlValue = ($siteUrl -replace '^NEXT_PUBLIC_SITE_URL=', '').Trim('"').Trim()
Write-Host "    valore: $siteUrlValue"
if ($siteUrlValue -notmatch '/newsletter/?$') {
  Fail "Deve finire con /newsletter, altrimenti i link del pass e delle email puntano altrove."
  Write-Host "    Correggila su Vercel, poi rilancia:  vercel env rm NEXT_PUBLIC_SITE_URL production"
  exit 1
}
Ok "il percorso /newsletter c'e'"

# Verified on 2026-09-19: production answers on
# newsletter.blacksheep-community.com/newsletter, while
# blacksheep-community.com/newsletter redirects to www and 404s. A wrong host
# here means every confirm, unsubscribe and pass link in the emails is dead.
$probe = "$($siteUrlValue.TrimEnd('/'))/privacy"
try {
  $code = (Invoke-WebRequest -Uri $probe -Method Head -MaximumRedirection 3 -TimeoutSec 20 -ErrorAction Stop).StatusCode
} catch {
  $code = 0
}
if ($code -eq 200) {
  Ok "l'indirizzo risponde davvero ($probe)"
} else {
  Fail "$probe risponde $code : i link nelle email finirebbero su una pagina che non esiste."
  Write-Host "    In produzione l'app sta su https://newsletter.blacksheep-community.com/newsletter"
  exit 1
}

# --- 5. Local checks -------------------------------------------------------
Step 5 "Controlli locali (build, tipi, lint)"
npm run build
if ($LASTEXITCODE -ne 0) { Fail "build fallita"; exit 1 }
npx tsc --noEmit
if ($LASTEXITCODE -ne 0) { Fail "typecheck fallito"; exit 1 }
npm run lint
if ($LASTEXITCODE -ne 0) { Fail "lint fallito"; exit 1 }
Ok "tutto verde"

# --- 6. Deploy -------------------------------------------------------------
Step 6 "Deploy in produzione"
Write-Host "    Da qui in poi il sito pubblico cambia." -ForegroundColor Yellow
$confirm = Read-Host "    Scrivi DEPLOY per procedere"
if ($confirm -ne "DEPLOY") { Warn "annullato, non ho toccato niente"; exit 0 }

# --regions dub1: il database e' in Irlanda (eu-west-1). Verificato il 2026-10-06 che
# "regions" in apps/newsletter/vercel.json da solo NON basta su questo progetto (le funzioni
# restavano a iad1, Washington): col flag girano a dub1. Senza, ogni query attraversa l'Atlantico.
vercel deploy --prod --regions dub1
if ($LASTEXITCODE -ne 0) { Fail "deploy fallito: leggi l'errore sopra prima di riprovare"; exit 1 }

Write-Host "`nFatto. Ora le verifiche della sezione 5 di docs/DEPLOY-PENDING.md:" -ForegroundColor Green
Write-Host "  1. iscrizione senza telefono -> arriva l'email di conferma"
Write-Host "  2. iscrizione con telefono -> il numero e' salvato come +39..."
Write-Host "  3. registrazione a un evento -> l'email contiene 'Scarica il pass' e il PDF si apre"
Write-Host "  4. scanner su /admin/events/<id>/scan da telefono -> ENTRA, poi GIA' ENTRATO"
Write-Host "  5. prova offline: modalita' aereo, due scansioni, poi rete -> coda a zero"
