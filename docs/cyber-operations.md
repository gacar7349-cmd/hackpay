# Cyber operations

`OperationService` provides an isolated, authorized-operation model for later
expert gameplay. An operation has an ID, player identity, resources,
prerequisites, evidence, state, expiry, effects and a finite resource budget.
It can be planned, started, paused, contained, completed, cancelled or
expired.

Resource consumption is explicit and deterministic. An operation cannot spend
more than its budget and cannot complete from an invalid state. Evidence is
attached by ID so a mission can require network observations, policy results or
forensic findings before allowing a gameplay effect.

The service deliberately does not ship exploit commands, credential theft,
real attack tooling or a universal success path. It is an isolated gameplay
state machine. Any future PvP effect must be checked by an authoritative
creator adapter and must use a bounded virtual risk budget, never another
player's real balance.
