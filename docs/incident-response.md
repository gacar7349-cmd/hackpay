# Incident response

Incidents follow a validated lifecycle:

```text
DETECTED -> TRIAGED -> INVESTIGATING -> CONFIRMED -> CONTAINED
                                                    |
                                                    v
                                           REMEDIATING -> RECOVERING
                                                            |
                                                            v
                                                       RESOLVED -> CLOSED
```

Every transition is checked. Containment quarantines the affected service
through the logical firewall. Recovery releases it. Session revocation and
key rotation are separate explicit actions so an analyst cannot accidentally
invalidate every identity while triaging one event.

Administrative endpoints:

```text
GET  /v1/security/incidents
POST /v1/security/incidents/{id}/transition
POST /v1/security/sessions/{id}/revoke
POST /v1/security/identities/{id}/rotate-key
```

Example transition body:

```json
{ "state": "TRIAGED", "action": "Analyst reviewed correlated evidence" }
```

An incident action changes virtual infrastructure state only. It never writes
to the native multiplayer world or creates a payment transfer.
