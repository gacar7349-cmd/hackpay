# Gameplay economy

The financial economy and the security gameplay economy are separate.

The payment core uses integer currency units, double-entry postings,
idempotency and atomic offline transfers. Only a successful active backend
confirmation can produce a paid state. The gameplay layer uses finite virtual
operation budgets and sandbox test payments. Neither operations nor sandbox
anomalies can credit an account or redirect a real payment.

This separation permits meaningful rewards such as reputation, evidence,
access or a bounded mission budget without creating uncontrolled money. A
future online deployment must move authoritative balances, reward limits and
concurrency checks to the creator-owned server adapter.
