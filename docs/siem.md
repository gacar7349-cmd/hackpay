# SIEM and Security Operations Center

`SecurityOperationsCenter` stores bounded security events and alerts. Each
event contains an event ID, timestamp, category, service, zone, severity,
correlation ID when available, processing status and evidence references.

The correlation engine is intentionally explainable:

- high or critical events create an alert;
- three or more same-category events for one service create an alert;
- events sharing a correlation ID are grouped;
- alerts reference the event IDs that caused them;
- identical open correlations are extended instead of duplicated.

This gives the player a reconstructable chain without inventing traffic. The
administrative API returns bounded data and excludes API keys, service tokens,
buyer identifiers and ledger bodies.

The local SOC is not a central online service. A creator adapter will need to
persist and replicate the event stream before it can be trusted across an
authoritative multiplayer world.
