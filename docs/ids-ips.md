# IDS and IPS

The IDS is the SIEM correlation layer. It consumes actual `SecurityMonitor`
events, service-mesh policy rejections, payment integrity signals and future
creator events. It does not use a random detection probability.

Examples of deterministic signals:

- an intercepted HTTP request;
- a service identity violating `allowedCallers`;
- a logical firewall denial;
- repeated events of one category for one service in a bounded window;
- a payment or ledger reconciliation error;
- a high-severity configuration or database event.

Wireshark start/stop events are recorded as network observations only. They
become relevant evidence only when correlated with another signal.

The IPS is deliberately controlled. Incident response can quarantine a
service, revoke a session or rotate an identity key. It cannot modify the
authoritative ledger. Quarantine is reversible only through a valid incident
transition into recovery.

Administrative endpoints:

```text
GET /v1/security/events
GET /v1/security/alerts
GET /v1/security/incidents
```
