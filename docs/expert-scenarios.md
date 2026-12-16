# Expert scenarios

Phase 8 provides five persistent, synthetic scenarios through
`ExpertScenarioService`. Each instance has an owner, operation, versioned
state, observed evidence, accepted findings and consequences. The service
rejects unknown evidence, incomplete findings and invalid terminal-state
changes.

The scenario engine does not model real attacks. It supplies controlled
research and incident-response gameplay over virtual services. Its economic
consequences are descriptive state changes; any reward still has to pass the
server-owned reward budget and idempotency checks.

The local automated coverage starts a reconciliation scenario, verifies the
evidence gate, completes all findings, reloads the snapshot and verifies that
the completed state survives. Native application playthroughs are still
`NOT RUN`; follow `docs/ingame-testing.md`.
