# Event query engine

`EventQueryEngine` combines existing SIEM events and ServiceMesh exchanges into
a normalized, read-only view. It distinguishes `security` and `network`
sources and retains the original event, service, correlation and operation
identifiers.

Queries support time range, type, service, resource, severity, correlation ID,
operation ID, source, sorting and pagination. The engine caps pages at 50 and
the result set at 500. It returns aggregates by type, service and severity.

Network exchanges are real mod-generated `Http.fetch` activity. Security
events are internal SIEM records. Neither is presented as raw sockets or as a
native packet capture. Sensitive fields are redacted before player-facing
export.
