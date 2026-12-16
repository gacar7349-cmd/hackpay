# HackPay architecture

HackPay is split into four boundaries:

1. The payment domain, which must remain financially correct.
2. The simulated network and HTTP integration, which makes the provider
   discoverable and observable in HackHub.
3. The security/gameplay layer, which creates investigation and defense
   opportunities without changing the authoritative money rules.
4. The service-mesh layer, which models the distributed provider topology and
   routes internal calls through the SDK HTTP client when the mod is running.

## Runtime flow

```text
shop-demo.test
    │  POST /api/checkout
    │  server-origin HttpContext.fetch
    ▼
hackpay.test
    │  checkout session → player authorization → merchant capture
    ▼
OfflineBackend / future CreatorOnlineBackend
    │  double-entry transfer
    ▼
merchant settlement account
    │
    └── signed payment.paid webhook → shop-demo.test
```

The public API deliberately exposes a small, stable surface. Internal state,
ledger postings, security scenarios and future settlement details remain
separate so that a creator-side online backend can replace the offline backend
without changing merchant integrations.

## Financial invariants

- Amounts are integer units of the game's currency.
- Every transfer creates balanced debit and credit postings.
- A transfer is recorded only after the backend accepts it.
- Capture and refund transfers use idempotency keys.
- A conflicting reuse of an idempotency key is rejected.
- A payment cannot become `paid` unless `PaymentBackend.transfer` returns a
  receipt.
- The internal state machine is more detailed than the public payment status.
- Refunds always draw from the recorded settlement account.

## Security/gameplay boundary

The scenario engine issues a changing, inspectable security situation for a
payment. It does not randomly alter balances, bypass authorization or create a
successful attack. Future gameplay integrations can attach real prerequisites,
evidence, investigation records and containment actions to those situations.

The current security monitor records actual SDK events such as HTTP exchanges,
network packet transfers, database updates, bank transfers and Wireshark
sessions. It does not synthesize packet rows to make Wireshark look busy.

## Phase 2 service mesh

`src/core/service-mesh.ts` is the boundary between the payment API and the
logical provider services. It adds service identity, zones, allowed callers,
capacity, bounded queues, timeouts, retries and correlation IDs. A payment API
request therefore performs the relevant internal calls before the financial
service mutates the ledger.

The mesh uses `Http.fetch` with `origin: "server"`. The calls are native
simulated HTTP requests, but they are not external internet traffic. The
service definitions, access lists and capacity counters are mod-owned state;
they do not claim to be authoritative multiplayer infrastructure.

Internal hosts are registered so the game can resolve and observe the topology.
The current SDK surface does not provide a proven private-DNS or per-host
server-origin ACL that can safely be applied here, so `public: false` is a
logical mesh boundary rather than a claim that every native tool hides the
hostname. The mesh remains the enforcement point for service-to-service
access.

## Security control plane

Phase 3 adds `src/security/` for identity management, policy enforcement,
logical firewall/quarantine, SIEM correlation, digital forensics, incident
response and scheduled lifecycle checks. `src/adapters/native-security.ts`
contains the only native firewall bridge; its unavailable result is preserved
instead of being replaced with a fake success.

The security control plane is administrative and bounded. It can stop a
service flow or rotate a simulated identity, but it cannot alter the
double-entry ledger except by preventing a payment operation from reaching it.

## Phase 4 enterprise and applications

`src/enterprise/runtime.ts` composes the existing payment, mesh and security
systems into one read/write boundary for the application ecosystem. Websites,
desktop apps and phone apps are thin SDK registration classes; synthetic
employees, support tickets and maintenance windows are held in bounded local
registries. `src/gameplay/operations.ts` and
`src/gameplay/payment-sandbox.ts` provide isolated virtual operations and
payment-integrity exercises without touching the ledger.

The application layer may expose service health, support and security state,
but it cannot bypass API authentication, payment state transitions,
idempotency or financial posting rules.

## Phase 5 player tooling and persistence

`src/player-tools/` exposes capability-limited developer APIs, bounded event
queries and virtual job metadata. `src/persistence/` separates the memory test
store from the official per-save `SaveStorage` adapter. Operations, jobs,
virtual assets, tickets and gameplay reward receipts can therefore survive a
save/reload without persisting an authoritative money transfer.

`src/observability/event-query.ts` joins SIEM events and ServiceMesh exchanges
with pagination and redaction. Its network rows are internal application
observations; only the underlying SDK HTTP/network activity can be checked in
Wireshark or Borp Proxy.

## Online boundary

`src/online/online-backend.ts` contains the creator integration contract. A
production implementation must provide authenticated player identity, atomic
transfers, persistent idempotency, replay protection, server-side
authorization, reconciliation and replication. Until that adapter exists,
the mod remains an offline simulation suitable for local testing.
