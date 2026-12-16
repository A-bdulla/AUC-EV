# AUC EV

EV-charger booking marketplace for Egypt (AUC MICT course project).

- **Drivers** find nearby chargers on a map, book a slot with a 50 EGP deposit, and pay the rest in the app or at the station.
- **Station owners** list their stations, get bookings and cancellations in real time, register walk-in customers and staff, and see analytics.
- **Platform admin** sees every station, subscription, booking and user, and the platform revenue (10% commission plus listing fees).

Stack: Next.js 16, Supabase (Postgres, Auth, Realtime, RLS), react-leaflet + OpenStreetMap, deployed on Vercel. All data is sample data.

## Demo logins
Password for all three: `AucEv2026!`

| Role | Email |
|---|---|
| EV driver | driver@aucev.demo |
| Station owner | owner@aucev.demo |
| Platform admin | admin@aucev.demo |

## API
Full reference: [docs/API.md](docs/API.md). Postman collection: [docs/AUC-EV.postman_collection.json](docs/AUC-EV.postman_collection.json).

## Run locally
```bash
pnpm install
pnpm dev
```
Optional env vars (defaults point to the demo Supabase project): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
