# Database export

A snapshot of the AUC EV database, exported on **2026-12-16 (Cairo evening)**. It is a copy at that moment, not live: bookings or changes made afterwards are not in it. For live data use the app, the API (`docs/API.md`) or the Supabase project.

`2026-12-16/` contains:
- `schema.sql`: table definitions, keys, indexes, row-level security policies and functions (reference copy)
- `stations`, `chargers`, `listing_plans`, `ev_models`, `subscriptions`, `bookings`, `payments` as CSV files (open in Excel or Google Sheets)

Tables with personal details (user profiles, cars and plate numbers, station customers and staff with phone numbers, notifications, waitlist) are **not** in this public repository. They are in the private full export sent separately.
