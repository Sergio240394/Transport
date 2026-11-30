#!/usr/bin/env bash
# Pushes one telemetry sample as the IoT gateway (handy to demo ingestion without the simulator).
# Usage: scripts/send-telemetry.sh [deviceId] [fuelPercent]
set -euo pipefail
API="${API:-http://localhost:8080}"
DEVICE="${1:-DEV-TEST-0001}"
FUEL="${2:-42.5}"

TOKEN=$(curl -s -X POST "$API/api/auth/login" -H 'Content-Type: application/json' \
  -d '{"username":"gateway","password":"gateway123"}' | sed -E 's/.*"accessToken":"([^"]+)".*/\1/')

curl -s -X POST "$API/api/telemetry" \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d "{\"deviceId\":\"$DEVICE\",\"latitude\":4.65,\"longitude\":-74.08,\"speedKmh\":38.2,\"fuelPercent\":$FUEL,\"temperatureC\":91.5}"
echo
