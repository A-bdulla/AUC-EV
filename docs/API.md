# AUC EV API reference

AUC EV has no hand-written API server. The backend is **Supabase** (Postgres), which exposes the database as a REST API, plus Auth, Realtime and database functions. The only other outside service is **OpenStreetMap** for map tiles.

| | |
|---|---|
| Base URL | `https://gzaxvfvqvztqlevsytzr.supabase.co` |
| Publishable key (safe to share) | `sb_publishable_E0VOaFW_-vUr6Q62uuRSrA_8dOlyZon` |
| Demo logins | `driver@aucev.demo`, `owner@aucev.demo`, `admin@aucev.demo`, password `AucEv2026!` |
| Postman | import [`AUC-EV.postman_collection.json`](AUC-EV.postman_collection.json), run **Sign in**, then any request |
| Live app | https://auc-ev.vercel.app |

Every request needs the header `apikey: <publishable key>`. Requests after sign-in also send `Authorization: Bearer <access_token>`. **Row-level security** decides what each role sees: a driver sees their own bookings, an owner sees their stations' bookings, the admin sees everything.

## Viewing the database (for the course instructor)
Supabase access is by invitation, and we created one for **okandeel@aucegypt.edu**. If you would like to use a different email, let us know and we will add it.

1. **Sign up** with that email: https://supabase.com/dashboard/sign-up
2. **Open the project:** https://supabase.com/dashboard/project/gzaxvfvqvztqlevsytzr (if the project is not listed, accept the pending invitation at https://supabase.com/dashboard/organizations first)

**Downloaded copy:** a snapshot of the database is also saved in this repository under [`data-export/`](../data-export) (CSV files and `schema.sql`, exported 2026-12-16). It is a copy at that moment, so anything added later appears only in the live app, the API and the Supabase project above. Tables with personal details are left out of the public copy.

From there the Table Editor shows the tables and data, Authentication shows the users, and Database shows the policies and functions. The role is Developer (the lowest role on the free plan), so please look and do not edit.

## 1. Auth (Supabase Auth)
| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/v1/token?grant_type=password` | Sign in with `{email, password}`; returns `access_token` |
| POST | `/auth/v1/signup` | Create an account (`role` driver or owner in user metadata) |
| POST | `/auth/v1/logout` | Sign out |

## 2. Tables (REST, `/rest/v1/<table>`)
GET with `?select=*&column=eq.value&limit=N`; POST inserts; PATCH updates; DELETE removes. Access is limited by RLS.

| Table | Content | Who can read |
|---|---|---|
| `stations` | Stations, location, status | everyone |
| `chargers` | Connector type, kW, price per kWh | everyone |
| `bookings` | Reservations, status, slot, energy | driver (own), owner (own stations), admin |
| `payments` | Deposit, balance, subscription payments, 10% platform fee | payer, owner (own stations), admin |
| `subscriptions` | Station listing plans and status | owner (own), admin |
| `vehicles` | Driver cars (plate required) | the car's owner, and station owners |
| `ev_models` | Catalog of 100 EV models sold in Egypt | everyone |
| `waitlist_entries` | Waitlist for full slots | driver, owner |
| `notifications` | In-app notifications | recipient |
| `station_customers`, `station_staff` | Walk-in customers and staff | owner of the station |
| `profiles` | Name, role | any signed-in user |
| `listing_plans` | Station listing plans (basic, premium) | everyone; only admin edits |

## 3. Database functions (RPC, POST `/rest/v1/rpc/<name>`)
| Function | Arguments | Purpose |
|---|---|---|
| `booked_slots` | `p_station`, `p_date` | Taken slots for one station and day |
| `network_booked_slots` | `p_date` | Taken slots for all stations in one call |
| `release_no_show` | `p_booking` | Owner/admin releases a no-show |
| `release_expired_reservations` | none | Releases reservations 15 min past start; also runs every minute (pg_cron) |
| `featured_station_ids` | none | Ids of stations on an active Premium plan; they get a Featured badge and are listed first |
| `pay_booking_balance` | `p_booking`, `p_method` | Mock payment of the remaining balance, marks Completed |

## 4. Realtime
Supabase Realtime (websocket) pushes changes on `bookings`, `payments` and `notifications` so dashboards update live.

## 5. External: OpenStreetMap
Map tiles for the chargers map: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`. No key or account. Usage policy: https://operations.osmfoundation.org/policies/tiles/. Google Maps can replace it later with an API key.

## Business rules
50 EGP deposit per booking, balance paid later in the app or at the station, 10% platform commission, a slot cannot be double-booked (unique index), payments are **mock** (decline test card `4000 0000 0000 0002`).
