# Security zones

The zones are a policy model used by the service mesh and scenario engine.
They provide a stable extension point for future authorized gameplay without
making a compromised simulated service equal to a compromised ledger.

| Zone                      | Services             | Intended role                          |
| ------------------------- | -------------------- | -------------------------------------- |
| `PUBLIC_EDGE`             | gateway              | Merchant-facing entry point            |
| `DMZ`                     | auth                 | Identity and request admission         |
| `APPLICATION`             | payments, risk       | Business processing and risk decisions |
| `INTERNAL_SERVICES`       | queue, logs, monitor | Supporting infrastructure              |
| `RESTRICTED_FINANCIAL`    | ledger, settlement   | Financial posting and settlement       |
| `CRITICAL_INFRASTRUCTURE` | backup               | Recovery and protected state           |

The security scenario engine uses the same conceptual zones for evidence and
consequences. It can record an observation, detection or containment action,
but it cannot post money, skip buyer authorization or turn an offline backend
into an online one.

Native SDK events are observed by `SecurityMonitor`: HTTP requests and
responses, intercepted traffic, network packet transfers, bank transfers,
database events and Wireshark lifecycle events. No fake packet rows are
created for the player UI.

The current Content SDK does not provide a verified private-host ACL that can
be safely applied to all server-origin calls. Consequently, the zone boundary
is currently enforced by `ServiceMesh` and documented as logical. A creator
adapter can later map these zones to authoritative server permissions.
