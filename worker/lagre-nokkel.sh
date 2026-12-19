#!/bin/sh
# Lagrer en Stripe-nøkkel som Worker-hemmelighet rett fra utklippstavlen,
# uten at nøkkelen vises noe sted.
#
#   sh worker/lagre-nokkel.sh webhook   → STRIPE_WEBHOOK_SECRET (whsec_…)
#   sh worker/lagre-nokkel.sh stripe    → STRIPE_SECRET_KEY (sk_live_/rk_live_…)
#
# Venter i opptil 10 minutter på at riktig nøkkel er kopiert, så du kan starte
# skriptet først og kopiere nøkkelen i Stripe etterpå. Tømmer utklippstavlen
# når nøkkelen er lagret.
set -e
cd "$(dirname "$0")"

case "$1" in
  webhook) NAVN=STRIPE_WEBHOOK_SECRET; MONSTER='whsec_*' ;;
  stripe)  NAVN=STRIPE_SECRET_KEY;     MONSTER='[sr]k_live_*' ;;
  *) echo "Bruk: sh worker/lagre-nokkel.sh webhook|stripe"; exit 1 ;;
esac

echo "Venter på at du kopierer nøkkelen i Stripe (maks 10 minutter) …"
i=0
while [ $i -lt 600 ]; do
  K=$(pbpaste)
  case "$K" in
    $MONSTER)
      printf %s "$K" | WRANGLER_HIDE_BANNER=true npx wrangler secret put "$NAVN"
      printf '' | pbcopy
      echo "Ferdig – utklippstavlen er tømt."
      exit 0 ;;
  esac
  sleep 1
  i=$((i + 1))
done
echo "Fant ingen nøkkel i utklippstavlen på 10 minutter. Ingenting er lagret – prøv igjen."
exit 1
