# Enterprise simulation

`EnterpriseRegistry` models the operational context around the payment
provider. It contains four synthetic employees, their departments,
responsibilities, service assignments and permissions. It also mirrors the
ten-service Phase 2 topology with version, configuration version, capacity,
queue depth, active requests and security state.

`SupportTicketService` gives security alerts and merchant problems a human
workflow: open, triaged, in progress, waiting, resolved and closed. Every
change is kept in bounded ticket history. `MaintenanceService` models scheduled
windows and derives active/completed state from the clock rather than random
events.

These are deterministic local game objects. They do not create real employees,
external email, real databases or online users. The daily scheduler refreshes
maintenance, operations and security-created tickets without an unbounded
background loop.

The enterprise layer is intentionally separated from the financial core. A
support ticket or employee state can affect availability and gameplay, but it
cannot mint funds, bypass idempotency or write a ledger posting.
