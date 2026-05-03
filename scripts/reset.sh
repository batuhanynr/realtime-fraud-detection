#!/usr/bin/env bash
set -euo pipefail

echo "Stopping all containers and removing volumes..."
docker compose down -v

echo "Rebuilding and starting fresh..."
docker compose up -d --build

echo "Done. Run 'docker compose ps' to verify."
