# HackPay

HackPay is an online-first payment gateway prototype for HackHub. The public API and transaction engine are designed for a future authoritative multiplayer backend, while the included `OfflineBackend` provides a local multi-account simulation for development and testing.

Release `v0.0.1` establishes the financial core: integer currency units,
balanced offline ledger postings, idempotency conflict detection and a private
payment-processing state machine behind the public API status.

## Current mode

The mod currently starts with an offline backend and exposes the simulated host `hackpay.test` through the HackHub `Http` and `Network` APIs. It does not claim to provide multiplayer support until the game creator exposes an authoritative server-side adapter.

Demo accounts:

- `player-demo`: 10,000 credits
- `merchant-demo`: 0 credits

The offline build also starts two connected demo hosts:

- `shop-demo.test`: a small merchant website that creates checkout sessions
- `hackpay.test`: the payment provider and hosted checkout API

The shop server calls HackPay over the simulated network with `Http.fetch`.
That connection is visible in the in-game proxy and Wireshark like a real
merchant-to-provider request.

Phase 2 also registers a logical provider topology: `gateway`, `auth`,
`payments`, `risk`, `settlement`, `ledger`, `queue`, `logs`, `backup` and
`monitor`. Payment operations call the relevant internal services through the
bounded `ServiceMesh`, which adds service identity, security zones,
correlation IDs, capacity limits, timeouts and one retry for transient 5xx
responses. The internal calls use the SDK's server-origin `Http.fetch`; they
are simulated in the game and do not connect to an external server.

Phase 3 adds a security control plane with IAM sessions, deterministic
default-deny policies, logical quarantine, SIEM correlation, incident
response, forensic evidence and one save-resilient daily security check. The
native firewall bridge uses the official Network firewall functions only when
the game reports a firewall for the target IP. IDS, IPS, SIEM, forensics and
incident response remain local mod simulation until the creator exposes an
authoritative security API.

Phase 4 adds an enterprise application ecosystem. Eight in-game websites, seven
desktop apps and three phone apps read the shared `EnterpriseRuntime`, which
also models synthetic employees, service operations, support tickets,
maintenance windows, bounded cyber operations and an isolated payment sandbox.
The applications are native SDK registrations; employee operations, tickets,
virtual attacks and the sandbox are mod-owned simulations.

## Local development

```bash
npm install
npm test
npm run typecheck
npm run build
```

`npm test` exercises merchant creation, idempotency, confirmation, capture, refund and authentication without launching HackHub.

Amounts are integer units of the game's currency. Decimal amounts are rejected
so that the offline ledger never relies on floating-point rounding.

Technical compatibility and architecture notes are in
[`docs/sdk-compatibility.md`](docs/sdk-compatibility.md) and
[`docs/architecture.md`](docs/architecture.md).

## Simple extensions

Extensions are deliberately small. They do not need to create their own
payment routes or change the transaction engine.

```typescript
import { defineHackPayExtension } from "./core/extensions.js";

export const fraudMonitor = defineHackPayExtension(
  "fraud-monitor",
  (hackpay) => {
    hackpay.on("payment.paid", ({ payment }) => {
      console.log(`Payment completed: ${payment?.paymentId}`);
    });

    hackpay.registerCaptureRule(({ payment }) => {
      if (payment.amount > 5_000) {
        hackpay.security.alert({
          code: "large_payment",
          message: "Manual review required",
          severity: "high",
          paymentId: payment.paymentId,
        });
      }

      // Optional gameplay rule: route a suspicious payment to escrow.
      // The account must exist in the active backend.
      if (payment.description.includes("test-redirect")) {
        return { settlementAccountId: "security-escrow" };
      }
    });
  },
);
```

An extension can:

- observe merchant and payment events,
- block suspicious captures,
- redirect a settlement to another test account,
- report security alerts,
- report detected attack scenarios,
- add fraud, logging, loyalty or quest-specific behavior.

The built-in `transaction-lab` extension demonstrates fraud monitoring without
changing the public HTTP API.

## Security monitoring

HackPay also observes the simulated payment infrastructure through the
official event system. It records HTTP requests and responses, intercepted or
edited traffic, network packets, database activity, bank transfers and
Wireshark sessions.

Admin-only monitoring endpoints:

```http
GET /v1/monitor/status
GET /v1/monitor/events
GET /v1/monitor/alerts
GET /v1/monitor/scenarios
GET /v1/monitor/topology
GET /v1/monitor/exchanges
GET /v1/security/status
GET /v1/security/events
GET /v1/security/alerts
GET /v1/security/incidents
GET /v1/security/policies
GET /v1/security/firewall
GET /v1/security/identities
GET /v1/security/forensics/cases
POST /v1/security/services/{id}/rotate-key
```

Use the local admin header:

```http
x-admin-key: hackpay-local-admin
```

An intercepted request creates a security alert. A Wireshark start is recorded
as an observation and is not automatically an attack. These events are local
gameplay telemetry and are kept in bounded in-memory logs so the simulation
stays fast.

Every new payment receives a variable attack opportunity. It can involve
replay, amount tampering, a forged webhook, HTTP interception, credential
exposure or database tampering. The selected scenario and its variation are
different per payment and never bypass the transaction state machine.

The topology and exchange endpoints are admin-only diagnostics. They show the
logical service state and the calls made by the mod, including correlation IDs,
attempts and response status. They do not expose API keys, buyer data or
ledger payloads.

## Planned special gameplay features

The extension layer is prepared for the planned HackHub scenarios:

- transaction interception and rerouting,
- amount or merchant-ID tampering detection,
- replay and duplicate-payment detection,
- access-control and session findings,
- suspicious payment monitoring,
- database and HTTP attack quests,
- security alerts through the in-game UI, mail and terminal.

These are simulated HackHub gameplay mechanics. They do not perform attacks
against real external systems.

## Phase 8 status

Phase 8 adds five stateful expert scenarios, semantic reward-claim idempotency,
strict reward-budget validation, a professional structured application
renderer, an Identity Manager desktop application, and reproducible controlled
time and asynchronous local load scripts. Scenario evidence is synthetic and
isolated; it never authorizes access to real systems or changes an authoritative
online ledger.

The supported local commands are:

```bash
npm test
npm run typecheck
npm run build
npm run lifecycle:phase8
npm run loadtest:phase8
```

The load scripts measure local code only. They are not an in-game test and not
proof of multiplayer scalability. Native validation remains a manual test in
the installed HackHub version; see [`docs/ingame-testing.md`](docs/ingame-testing.md).

Release, installation, player and developer documentation is collected in
[`INSTALLATION.md`](INSTALLATION.md), [`PLAYER-GUIDE.md`](PLAYER-GUIDE.md),
[`DEVELOPER-GUIDE.md`](DEVELOPER-GUIDE.md) and [`KNOWN-ISSUES.md`](KNOWN-ISSUES.md).

## API examples

Create a merchant checkout session:

```http
POST /v1/checkout/sessions
x-api-key: hp_test_...
Idempotency-Key: order-1001
Content-Type: application/json

{"order_id":"order-1001","amount":250,"description":"Network scanner","return_url":"https://shop-demo.test/order/complete"}
```

The response contains a short-lived checkout token. The player confirms it
through the provider domain:

```http
POST /v1/checkout/sessions/cs_.../confirm
x-checkout-token: chk_...
Content-Type: application/json

{"buyer_account_id":"player-demo"}
```

The merchant then captures the authorized session through
`POST /v1/checkout/sessions/cs_.../capture`. HackPay sends a signed
`payment.paid` webhook to the merchant's configured URL. Local webhook
signatures use HMAC-SHA256 when Web Crypto is available; the online adapter
remains the authoritative source for production signing and verification.

Create a merchant with the local admin key:

```http
POST /v1/merchants
x-admin-key: hackpay-local-admin
Content-Type: application/json

{"name":"Demo Shop","settlement_account_id":"merchant-demo"}
```

Create and process a payment:

```http
POST /v1/payments
x-api-key: hp_test_...
Idempotency-Key: order-1001
Content-Type: application/json

{"order_id":"order-1001","amount":250,"description":"Network scanner"}
```

```http
POST /v1/payments/pay_.../confirm
x-api-key: hp_test_...
Content-Type: application/json

{"buyer_account_id":"player-demo"}
```

```http
POST /v1/payments/pay_.../capture
x-api-key: hp_test_...
```

## Creator integration boundary

`src/online/online-backend.ts` defines the adapter the creator can connect to an authoritative multiplayer ledger. The public API and transaction state machine do not need to change when the backend changes.

The online implementation must provide authenticated player IDs, atomic transfers, idempotency, persistence, replay protection, server-side authorization and replication. The current offline account IDs are only test fixtures.

More network details and manual game checks are documented in
[`docs/network.md`](docs/network.md),
[`docs/network-topology.md`](docs/network-topology.md),
[`docs/service-communication.md`](docs/service-communication.md),
[`docs/security-zones.md`](docs/security-zones.md),
[`docs/ingame-testing.md`](docs/ingame-testing.md) and
[`docs/multiplayer-integration.md`](docs/multiplayer-integration.md).

The Phase 3 security model is documented in
[`docs/security.md`](docs/security.md),
[`docs/identity-management.md`](docs/identity-management.md),
[`docs/firewall.md`](docs/firewall.md),
[`docs/ids-ips.md`](docs/ids-ips.md),
[`docs/siem.md`](docs/siem.md),
[`docs/forensics.md`](docs/forensics.md),
[`docs/incident-response.md`](docs/incident-response.md),
[`docs/security-lifecycle.md`](docs/security-lifecycle.md),
[`docs/native-game-integration.md`](docs/native-game-integration.md),
[`docs/advanced-gameplay.md`](docs/advanced-gameplay.md) and
[`docs/performance.md`](docs/performance.md).

The Phase 4 application and gameplay model is documented in
[`docs/application-architecture.md`](docs/application-architecture.md),
[`docs/website-development.md`](docs/website-development.md),
[`docs/desktop-applications.md`](docs/desktop-applications.md),
[`docs/mobile-applications.md`](docs/mobile-applications.md),
[`docs/enterprise-simulation.md`](docs/enterprise-simulation.md),
[`docs/cyber-operations.md`](docs/cyber-operations.md),
[`docs/payment-sandbox.md`](docs/payment-sandbox.md),
[`docs/player-scripting.md`](docs/player-scripting.md),
[`docs/adaptive-security.md`](docs/adaptive-security.md),
[`docs/gameplay-economy.md`](docs/gameplay-economy.md) and
[`docs/multiplayer-architecture.md`](docs/multiplayer-architecture.md).

Phase 5 adds a bounded player developer platform, persistent virtual
operations, save-backed jobs, event queries, versioned virtual infrastructure
and idempotent gameplay reward receipts. Details are in
[`docs/player-developer-platform.md`](docs/player-developer-platform.md),
[`docs/persistent-operations.md`](docs/persistent-operations.md),
[`docs/job-management.md`](docs/job-management.md),
[`docs/event-query.md`](docs/event-query.md),
[`docs/virtual-infrastructure.md`](docs/virtual-infrastructure.md),
[`docs/observability.md`](docs/observability.md),
[`docs/persistence.md`](docs/persistence.md) and
[`docs/creator-integration.md`](docs/creator-integration.md).

Phase 6 adds the connected enterprise economy: Treasury and double-entry
records, departmental budgets, merchant fee contracts, settlement batches,
liquidity forecasts, bounded security costs, periodic rewards, virtual
bug-bounties, safe allowlisted job handlers and a structured application
renderer. See [`docs/enterprise-economy.md`](docs/enterprise-economy.md),
[`docs/treasury.md`](docs/treasury.md),
[`docs/budget-management.md`](docs/budget-management.md),
[`docs/merchant-economy.md`](docs/merchant-economy.md),
[`docs/settlement.md`](docs/settlement.md),
[`docs/reward-engine.md`](docs/reward-engine.md),
[`docs/bounty-platform.md`](docs/bounty-platform.md) and
[`docs/gameplay-balancing.md`](docs/gameplay-balancing.md).

Run the retained Phase 5 benchmark with `npm run loadtest` and the mixed
Phase 6 synthetic benchmark with `npm run loadtest:phase6`. Neither benchmark
proves native multiplayer capacity.

Phase 7 adds strict reward-budget validation, a stateful finance integration
mock, asynchronous creator transport contracts, capability negotiation,
authoritative identity/world-state/event contracts and scheduler ownership.
The Creator Integration Package is in [`docs/creator/`](docs/creator/).
The local mod remains `OFFLINE_LOCAL` by default; official creator-side
multiplayer support is still required for shared authoritative state.

Phase 8.5 focuses on lean runtime behavior, bounded retention, compact
application projections and privacy preparation. Run the local measurements
with `npm run audit:phase85`, `npm run lifecycle:phase8` and
`npm run loadtest:phase8`. The results are synthetic local Node measurements,
not native HackHub or multiplayer capacity tests. See
[`docs/resource-audit.md`](docs/resource-audit.md),
[`docs/storage-architecture.md`](docs/storage-architecture.md),
[`docs/resource-management.md`](docs/resource-management.md),
[`docs/data-inventory.md`](docs/data-inventory.md),
[`docs/data-retention.md`](docs/data-retention.md) and
[`docs/privacy-by-design.md`](docs/privacy-by-design.md).
