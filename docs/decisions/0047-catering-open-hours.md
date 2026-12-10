# 0047 — Hosting open hours for the Regen Catering Contractor

- **Status:** Accepted by Chris, December 10, 2026
- **Spec:** SPEC §3 (Regen General Operating, roles)
- **Builds on:** decisions 0027 (roles), 0029 (counts), 0042 (Regen Catering Contractor)

## Decision

1. **R-CC01 · Regen Catering Contractor** gets the existing Regen General Operating task **Hosting open hours** on its **Leo's** budget line, listed last, after Leo's other.
2. It is **billed by the hour** at the role's rate ($20.00 prefilled). No service fee and no flat rate.
3. It shows the same count as on the other roles that have it (CHW-CE01, R-GC01): **People helped at open hours** (`people_helped_open_hours`).
4. No new task or count; the roles file's `version` goes from 7 to 8.

## Why

The catering contractor also hosts open hours at Leo's and needs to log that time.
