# Firewall and segmentation

`SecurityPolicyEngine` is the logical mod firewall. It is deterministic and
default-deny. A rule can match source zone, destination zone, source service,
destination service, port, priority and a validity window. Every change
increments the policy version and creates an audit entry.

`LogicalFirewall` adds service quarantine. A quarantined service is denied
even when a policy rule would otherwise allow it. `ServiceMesh` evaluates this
firewall before calling `Http.fetch`, so a policy denial never reaches the
transport or the financial mutation.

The native bridge uses the actual SDK functions:

- `Network.getFirewall`
- `Network.addFirewallRule`
- `Network.removeFirewallRule`
- `Network.isRequestBlocked`

The bridge is conservative. It reports `unavailable` when no native firewall
protects an address. On the public payment address it only ensures existing
HTTP/HTTPS reachability when a native firewall is already present; it does not
silently replace unknown player firewall policy. Internal segmentation is
enforced by the logical firewall and service identity until an in-game test
proves safe native source rules for server-origin traffic.

Administrative endpoints:

```text
GET  /v1/security/firewall
GET  /v1/security/policies
POST /v1/security/services/{service}/quarantine
```
