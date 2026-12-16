# Adaptive security

Phase 4 connects operational state to the existing security control plane.
Mesh status, queue depth, service quarantine and high-severity SIEM events are
mirrored into the enterprise service registry. Unclosed SOC alerts become
support tickets exactly once. A quarantined service is displayed as
`quarantined`, not silently treated as healthy.

This is state-based adaptation, not a random difficulty roll. Examples of
meaningful changes are a maintenance window becoming active, a service being
quarantined after incident response, a session expiring or a virtual operation
exhausting its budget.

The native SDK currently provides network/firewall and event surfaces, but no
typed community-mod API for heat, police, IDS/IPS, attack records, rootkits,
backdoors, crews or bug bounties. Those remain explicit creator integration
points. HackPay must not claim that a local alert changes a native police or
heat value.
