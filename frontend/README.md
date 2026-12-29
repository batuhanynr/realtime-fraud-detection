# Fraud Detection Dashboard

The dashboard shows live transactions, recent alerts, risk charts, and per-user transaction history. It reads from the FastAPI service and uses Server-Sent Events for live updates.

## Develop locally

Start the backend using the [root Compose configuration](../README.md), then run the frontend from this directory.

```sh
npm ci
npm run dev
```

Vite serves the dashboard on port 5173 by default. The API defaults to `http://localhost:8000`. Set `VITE_API_URL` when using another API address. If you change the dashboard origin, set the API's `CORS_ORIGINS` to a JSON list containing that origin.

```sh
npm run lint
npm run build
```
