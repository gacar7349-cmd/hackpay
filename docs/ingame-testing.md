# In-game testing checklist

The automated suite validates the financial domain and security control plane
without launching HackHub. The following checks require the installed game and
must be recorded separately from `npm test`.

## 1. Install and health

Build the mod and copy every file from `dist/` to the folder whose name equals
the manifest ID: `mods/hackpay/`. Start the game with the documented mod-dev
option when debugging.

In RabbitOS:

```text
curl http://hackpay.test/v1/health
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/monitor/topology
```

Expected local result: `backend: offline`, `network: native-simulated`, and ten
provider services in the topology. This is a manual check; the repository does
not claim it passed automatically.

## 2. DNS and ports

```text
nslookup hackpay.test
nslookup gateway.hackpay.test
nslookup auth.hackpay.test
nmap 10.77.0.10
nmap 10.77.0.21
```

Expected topology: `hackpay.test` and `gateway.hackpay.test` resolve to
`10.77.0.10`; internal domains resolve to their documented addresses; HTTP
and HTTPS are the intended application ports. Record the actual result because
saved networks can outlive a mod build.

## 3. Security control plane

```text
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/status
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/policies
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/firewall
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/identities
```

The response must distinguish native firewall availability from logical policy
state. API keys, runtime service tokens and ledger bodies must not appear.

## 4. Payment and correlation

Use the existing merchant/payment curl flow from the README. Preserve the
returned payment ID before confirm, capture and refund. Then run:

```text
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/monitor/exchanges
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/events
```

Confirm that the service exchanges carry a shared correlation ID across the
flow, that retries have distinct attempt numbers, and that no API key or full
financial payload is copied into the audit output. Stop the risk service in the
test harness and verify that the payment endpoint returns `503` without
creating or capturing a payment.

## 5. Wireshark and Borp Proxy

1. Clear the native Wireshark capture and start recording.
2. Create a checkout through `shop-demo.test` and complete one payment.
3. Stop recording and inspect source, destination, method, timestamp,
   protocol, headers and correlation information.
4. Repeat through Borp Proxy. Record which exchanges are player-visible and
   which remain server-origin. Test interception, forwarding and dropping only
   on a disposable payment.

The official HTTP API distinguishes server-origin requests from requests a
player can hold in an interception queue. The repository therefore records
SDK events but does not claim a particular Wireshark/Borp row layout until this
manual check is performed in the target game build.

## 6. Incident and recovery

```text
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/alerts
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/incidents
```

For an existing deterministic incident, transition it with:

```text
curl -X POST http://hackpay.test/v1/security/incidents/INCIDENT_ID/transition \
  -H "x-admin-key: hackpay-local-admin" \
  -H "Content-Type: application/json" \
  -d "{\"state\":\"TRIAGED\",\"action\":\"Analyst reviewed evidence\"}"
```

Continue through `INVESTIGATING`, `CONFIRMED`, `CONTAINED`, `REMEDIATING`,
`RECOVERING`, `RESOLVED` and `CLOSED` only when each prerequisite is met.
Verify that containment blocks the service in the logical mesh and recovery
releases it. Do not claim that a native IDS, police case or Heat value changed;
those require creator APIs and are not implemented here.

## 7. Phase 4 applications

Open each of these hosts in the in-game browser after the mod loads:

```text
merchant.hackpay.test
developer.hackpay.test
intranet.hackpay.test
identity.hackpay.test
support.hackpay.test
status.hackpay.test
admin.hackpay.test
checkout.hackpay.test
```

Confirm that the page title and purpose match the application architecture.
The merchant page must show a masked API key. Create one support ticket and
verify that it appears in the Service Desk app and support website.

Open the six desktop apps and three phone apps from their native menus. Verify
that Sentinel and Forensics show the same SIEM data as the admin endpoint, and
that Financial Operations shows the same payment list as the merchant portal.
These are required manual game checks; they are not counted as automated tests.

## 8. Phase 4 gameplay safety

Create a virtual sandbox payment and inject an anomaly through a local test
harness or approved debug path. Verify quarantine and the SIEM event, then
check that no buyer or merchant balance changed. Create a virtual operation,
consume part of its budget, exceed the budget and let it expire. Record the
observed state transitions. Do not use a real payment for this check.

## 9. Phase 5 player developer API

With HackPay loaded, use the local player identity header:

```text
curl -H "x-player-id: player-demo" http://hackpay.test/v1/player/reference
curl -H "x-player-id: player-demo" "http://hackpay.test/v1/player/events?page=1&page_size=10"
curl -H "x-player-id: player-demo" http://hackpay.test/v1/player/operations
curl -H "x-player-id: player-demo" http://hackpay.test/v1/player/jobs
```

Expected results are bounded JSON responses. Try `x-player-id: unknown-player`
and verify `403 player_capability_denied`. Create an operation only with a
future `expires_at`, a positive `resource_budget` and disposable virtual
resource IDs. Verify that a real payment balance and ledger remain unchanged.

## 10. Save/reload

Create a support ticket, a virtual operation and a sandbox asset. Save the game,
exit HackHub completely, reload the same save and open the admin/Service Desk
views. Verify that the ticket, operation and asset remain, that no operation is
rewarded twice, and that the payment ledger has not been reconstructed from a
client snapshot. This is an outstanding manual test until performed in-game.
