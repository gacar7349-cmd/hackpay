# Desktop applications

HackPay provides seven SDK `App` registrations:

- HackPay Sentinel: security events, alerts and incidents.
- HackPay Network Manager: service topology, exchanges and firewall state.
- HackPay Financial Operations: payments, checkout sessions and ledger view.
- HackPay Forensics: cases, evidence events and incident history.
- HackPay Administration: service, employee, maintenance and security status.
- HackPay Service Desk: support tickets and employee assignment.
- HackPay Identity Manager: authorized identities, sessions and policies.

All apps use the SDK `App` base class and a shared HTML WebView. They read the
same `EnterpriseRuntime` as the websites. The app classes are presentation
adapters, not independent services.

The desktop API is an officially typed SDK surface (`App`, `RegisterApp`,
`DefaultSize`, `Store`/`Unlocked`). The current implementation does not add
desktop widgets because widgets are useful for compact status indicators but
are not needed for the Phase 4 workflow.

The apps can be opened locally after the mod loads. Their data is bounded and
contains masked credentials; it must not be interpreted as a native SOC,
forensics console or authoritative bank terminal.
