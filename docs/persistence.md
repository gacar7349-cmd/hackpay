# Persistence and recovery

`StateStore` is the testable storage boundary. `MemoryStateStore` is used by
automated tests; `SaveStateStore` uses the official per-save `SaveStorage` API
inside HackHub. The runtime persists enterprise registry data, tickets,
maintenance windows, virtual assets, operation snapshots, jobs and gameplay
reward receipts.

Snapshots carry `schemaVersion` and `savedAt`. Current schema is `1`. Invalid
or unknown data is rejected and the enterprise snapshot is discarded rather
than being partially applied. Collections are bounded before saving.

The offline payment backend remains a local test backend. It is not silently
turned into an authoritative save-backed multiplayer ledger. Payment state
must be recovered by the creator-owned online adapter with atomic idempotent
operations.
