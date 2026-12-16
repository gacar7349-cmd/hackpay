# Digital forensics

`ForensicsService` creates investigation cases and stores copies of SIEM
events as evidence. Evidence has a source, capture time, payload, retention
deadline and a deterministic local integrity digest. `verifyEvidence` detects
changes to the stored payload in the simulation.

The digest is explicitly not a cryptographic signature or multiplayer proof.
A creator-side implementation must replace it with an authoritative
cryptographic audit record.

Forensic cases remain separate from player-visible attack objects. A player
may investigate a service or scenario, but cannot rewrite the authoritative
event stream or financial ledger by changing a simulated log.

The current administrative surface exposes case metadata through:

```text
GET /v1/security/forensics/cases
```
