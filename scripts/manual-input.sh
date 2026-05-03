#!/usr/bin/env bash
set -euo pipefail

API_URL="${API_URL:-http://localhost:8000}"

usage() {
    echo "Usage: $0 <user_id> <amount> <location>"
    echo ""
    echo "Arguments:"
    echo "  user_id   User identifier (e.g. user_001)"
    echo "  amount    Transaction amount (e.g. 250.00)"
    echo "  location  Transaction location (e.g. Istanbul)"
    echo ""
    echo "Environment:"
    echo "  API_URL   API base URL (default: http://localhost:8000)"
    echo ""
    echo "Examples:"
    echo "  $0 user_001 250.00 Istanbul"
    echo "  $0 user_042 9999.99 Ankara"
    exit 1
}

if [[ $# -lt 3 ]]; then
    usage
fi

USER_ID="$1"
AMOUNT="$2"
LOCATION="$3"

if ! [[ "$AMOUNT" =~ ^[0-9]+(\.[0-9]+)?$ ]]; then
    echo "Error: amount must be a number (got: $AMOUNT)"
    exit 1
fi

echo "Sending transaction..."
echo "  user_id  : $USER_ID"
echo "  amount   : $AMOUNT"
echo "  location : $LOCATION"
echo "  api      : $API_URL"
echo ""

RESPONSE=$(curl -s -w "\n%{http_code}" \
    -X POST "$API_URL/transactions" \
    -H "Content-Type: application/json" \
    -d "{\"user_id\": \"$USER_ID\", \"amount\": $AMOUNT, \"location\": \"$LOCATION\"}")

HTTP_CODE=$(echo "$RESPONSE" | tail -1)
BODY=$(echo "$RESPONSE" | sed '$d')

echo "HTTP $HTTP_CODE"
echo "$BODY" | python3 -m json.tool 2>/dev/null || echo "$BODY"

if [[ "$HTTP_CODE" -ge 200 && "$HTTP_CODE" -lt 300 ]]; then
    STATUS=$(echo "$BODY" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('status','?'))" 2>/dev/null || echo "?")
    echo ""
    if [[ "$STATUS" == "suspicious" ]]; then
        echo "WARNING: Transaction marked SUSPICIOUS"
    else
        echo "OK: Transaction approved"
    fi
    exit 0
else
    echo ""
    echo "Error: Request failed"
    exit 1
fi
