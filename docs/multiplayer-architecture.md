# Multiplayer architecture

The current build is offline and local. `CreatorOnlineBackend` remains an
integration contract, not a working multiplayer implementation. The installed
Content SDK does not provide an authoritative shared ledger or a community-mod
server runtime.

A creator-side deployment would need to own:

- authenticated player and merchant identities;
- authoritative payment state and double-entry ledger;
- persistent idempotency and replay protection;
- atomic concurrency control;
- durable events, webhooks and recovery;
- shared service health, operation budgets and incident state;
- server-side validation of every gameplay effect.

The local `EnterpriseRuntime` is useful as a deterministic reference model and
offline test harness. It must not be synchronized from a client or treated as
proof of thousands of concurrent players. No code in Phase 4 bypasses the
official mod/multiplayer boundary.
