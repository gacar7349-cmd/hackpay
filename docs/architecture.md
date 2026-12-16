# HackPay architecture

HackPay is split into three boundaries:

1. The payment domain, which must remain financially correct.
2. The simulated network and HTTP integration, which makes the provider
   discoverable and observable in HackHub.
3. The security/gameplay layer, which creates investigation and defense
   opportunities without changing the authoritative money rules.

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

## Online boundary

`src/online/online-backend.ts` contains the creator integration contract. A
production implementation must provide authenticated player identity, atomic
transfers, persistent idempotency, replay protection, server-side
authorization, reconciliation and replication. Until that adapter exists,
the mod remains an offline simulation suitable for local testing.
