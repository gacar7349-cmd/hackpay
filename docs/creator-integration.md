# Creator integration contract

Phase 5 adds no multiplayer bypass. A creator-side adapter must replace local
player IDs, SaveStorage state and virtual reward validation with authoritative
server services before shared-world deployment.

Required contracts include:

- authenticated player and merchant identity;
- atomic payment and ledger operations;
- persistent idempotency and event ordering;
- optimistic version checks for operations and infrastructure;
- server-owned job quotas, reward budgets and incident effects;
- durable event delivery and recovery after restart;
- explicit contracts for police, Heat, crews, IDS/IPS and bug bounties.

The Content SDK currently provides typed HTTP, Network, Scheduler, Storage,
SaveStorage, Website, App and PhoneApp surfaces. It does not provide an
authoritative creator backend or typed community-mod APIs for those Online
World systems. Those remain integration requirements.
