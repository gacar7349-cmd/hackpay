# HackPay security model

Phase 3 adds a security control plane around the existing payment and service
mesh. The money path remains authoritative and small; security observations,
investigations and gameplay effects are separate state.

## Layers

1. **Identity and access management** — identities, roles, permissions,
   sessions, expiry, revocation and key versions.
2. **Policy and segmentation** — deterministic default-deny rules for source
   and destination zones, services, ports and time windows.
3. **Native firewall bridge** — calls the official Network firewall API when a
   native firewall exists for an address. The result is exposed as native or
   unavailable; no fallback is presented as native.
4. **IDS/SIEM** — converts actual monitor events and mesh violations into
   bounded, correlated security evidence.
5. **Incident response** — controlled state transitions, service quarantine,
   session revocation and key rotation.
6. **Forensics** — immutable copies of event evidence with a local integrity
   digest and retention metadata.

## Trust boundaries

The offline ledger, payment state machine and backend transfer result remain
outside the simulated attack surface. A security event can quarantine a
service or payment workflow, but it cannot create money, bypass buyer
authorization or mark a payment as paid.

The IAM, logical firewall, SIEM, incident and forensic services are local mod
state until a creator-side authoritative adapter exists. This is intentional:
the Content SDK does not make a client mod an online financial authority.

## Evidence classification

- **Observed**: a native or application event was recorded.
- **Suspicious**: deterministic correlation or analyst evidence raises a
  concern.
- **Confirmed**: an explicit investigation action confirms the finding.
- **Resolved**: the event was handled and closed.

Starting Wireshark is therefore an observation, not automatically an attack.
An alert requires a high-severity event or a deterministic correlation rule.
