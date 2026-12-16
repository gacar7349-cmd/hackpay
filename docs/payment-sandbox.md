# Payment sandbox

`PaymentSandboxService` is a safe laboratory for payment-integrity missions.
It stores virtual test payments with expected and observed recipients and
amounts. Supported deterministic anomaly types are:

- recipient mismatch;
- amount mismatch;
- duplicate message;
- delayed message;
- integrity mismatch.

An injected anomaly moves the test payment to quarantine and emits a high
severity SIEM event with a correlation ID. The sandbox can be restored and
completed after review. It never calls `PaymentService`, never writes an
offline ledger posting and never changes buyer or merchant balances.

This boundary is important for multiplayer preparation: an attacker-facing
simulation may be observable and interesting, while the authoritative payment
path remains protected from client-controlled state.
