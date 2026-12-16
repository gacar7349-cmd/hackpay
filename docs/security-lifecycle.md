# Security lifecycle

The mod registers a save-resilient `Scheduler` job named
`hackpay.security.lifecycle`. Once per in-game day it runs bounded checks for:

- complete service inventory;
- versioned security policies;
- balanced offline ledger postings;
- unresolved service quarantine.

The job uses the official SDK `Scheduler.register` and `Scheduler.schedule`
interfaces. The same schedule ID makes registration idempotent. There is no
uncontrolled interval or background loop. A failed check becomes a SIEM
configuration event and can enter incident response through normal evidence
review.

The scheduler is re-registered on every mod load and unregistered on unload;
pending jobs are left for the SDK's documented save-resilient behavior.
