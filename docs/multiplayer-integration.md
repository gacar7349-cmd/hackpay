# Multiplayer integration boundary

The current mod is an offline, local simulation. It is not authoritative
multiplayer code. The installed Content SDK supports the mod lifecycle and
simulated HTTP/network APIs, but it does not expose a creator-owned shared
financial ledger in this repository.

`src/online/online-backend.ts` remains the explicit adapter contract. A future
creator implementation must provide:

- authenticated, authoritative player identities;
- atomic double-entry transfers;
- persistent idempotency and replay protection;
- concurrency control and recovery after restart;
- server-side merchant authorization;
- durable event and webhook delivery;
- reconciliation between payment state and ledger state;
- shared service status and resource limits.

The offline backend must remain selectable for local testing, and its health
response must continue to say `backend: offline`. The service mesh's
`native-simulated` label describes the transport and topology only; it is not
a multiplayer claim.

The official mod-building guidance says community mods do not run in the
multiplayer environment. Therefore no code in this phase attempts to bypass
that boundary, create an external server, or write authoritative online
balances from a client mod.
