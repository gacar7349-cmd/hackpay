# Persistent operations

`OperationService` now stores a versioned operation record with:

- player identity, resources, dependencies and prerequisites;
- state version, observations, evidence and attached jobs;
- resource and risk budgets;
- progress, impacts, effects and completion conditions;
- expiry and last activity timestamps.

The state machine keeps the original offline states and adds research,
monitoring, degraded, suspended, under-review and archived transitions. Every
mutation increments `stateVersion`. Invalid transitions and budget overruns
fail closed.

`OperationStore` saves at most 250 operations through the injected
`StateStore`. In HackHub the adapter is `SaveStorage`; tests use an isolated
memory store. A schema version is stored with each snapshot, and unknown
versions are rejected rather than guessed.

Persistence stores virtual gameplay state only. It does not persist or replay a
financial transfer, and a reload cannot create a second reward or payment.
