#!/bin/sh
set -e

# Eğer dışarıdan bir komut (arguments) gelmişse direkt onu çalıştır
if [ $# -gt 0 ]; then
    echo "Running custom command: $@"
    exec "$@"
fi

# Hiç komut gelmemişse normal uygulama akışını başlat
echo "Running database migrations..."
alembic upgrade head

echo "Starting API server..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
