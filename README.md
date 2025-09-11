# NovaStay PMS (Vite + React + Tailwind)

A modern, mobile‑responsive hotel PMS demo inspired by eZee Absolute.

## Features
- Dashboard with KPI cards (Arrivals, Departures, In-house, Reserved) — clicking cards routes to relevant screens
- Stay View chart (14-day grid) with room rows and reservation bars
- Reservations list
- Insert Transaction form to add a reservation (persists in `localStorage`)
- Collapsible sidebar, mobile responsive layout
- Placeholder modules: Guests, Housekeeping, Cashiering, Night Audit

## Run locally
```bash
npm i
npm run dev
```
Open the URL that Vite prints in your terminal.

## Notes
- Data is stored in browser `localStorage` (no backend). Replace `src/data/mock.js` with real APIs later.
- This is a demo scaffold designed for fast iteration.
