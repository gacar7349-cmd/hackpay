# Phase 9 Native Acceptance Matrix

Status values are `PASS`, `FAIL`, `BLOCKED` or `NOT RUN`. Automated Node
tests must never be copied into the native-result column.

## Repository and installation

| ID     | Check                                          | Expected              | Current           |
| ------ | ---------------------------------------------- | --------------------- | ----------------- |
| P9-001 | `git rev-parse HEAD` equals pushed `main`      | current pushed commit | PASS at Phase 9.0 |
| P9-002 | `npm test`                                     | all tests pass        | PASS: 44/44       |
| P9-003 | `npm run typecheck`                            | exit code 0           | PASS              |
| P9-004 | source/install `mod.js` SHA-256                | identical hashes      | PASS at Phase 9.0 |
| P9-005 | HackHub loads installed mod after full restart | no load error         | NOT RUN           |

## RabbitOS and HTTP

Run in the in-game RabbitOS terminal:

```text
curl http://hackpay.test/v1/health
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/monitor/topology
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/security/status
curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/admin/economy
```

Expected: JSON responses, `status: online`, `backend: offline`,
`network: native-simulated`, and no unauthorized internal data in public
responses. Native result: `NOT RUN` because the Windows Computer-Use helper
could not start (`os error 267`).

## Websites

Test each address in the in-game browser:

```text
status.hackpay.test
developer.hackpay.test
merchant.hackpay.test
checkout.hackpay.test
support.hackpay.test
identity.hackpay.test
intranet.hackpay.test
admin.hackpay.test
```

For every site record DNS, HTTP status, rendered title, navigation, one read
workflow, one authorized action where available, and one denied or invalid
input workflow. Registration alone is not a PASS. Current native status:
`NOT RUN`; earlier manual observation confirmed `shop-demo.test`, but did not
confirm the eight portal hosts.

## Desktop and phone applications

Open and record a result for each:

- HackPay Sentinel
- HackPay Network Manager
- HackPay Financial Operations
- HackPay Forensics
- HackPay Identity Manager
- HackPay Enterprise Control
- HackPay Service Desk
- HackPay Wallet
- HackPay Authenticator
- HackPay Security Mobile

Check start/close, visible data, refresh, authorized action, denied action and
error state. Native status: `NOT RUN`.

## Payment end-to-end

Use a fresh synthetic order. Record returned IDs rather than reusing an old
refunded payment.

1. Register a test merchant with the local admin key.
2. Create a payment with a unique idempotency key.
3. Confirm with `buyer_account_id: player-demo`.
4. Capture the payment.
5. Query the payment and admin economy.
6. List settlements and process the open batch once.
7. Process the same batch a second time; `attempts` must not increase.
8. Query reconciliation; it must remain balanced.
9. Refund the payment and verify the refund transfer is reused on repeat.
10. Save, reload, and repeat read-only checks.

Native status: `NOT RUN`. Local automated status: payment, idempotency,
settlement and financial invariants are covered by the 44-test suite.

## Network and Wireshark

Start the native trace monitor, leave source and target at `*`, run the health
request and one payment request, then stop the trace. Record source, target,
protocol, timestamp, request/response visibility and correlation information.

Do not count Mod-internal arrays as native packets. Native Wireshark, Borp
Proxy, DNS and server-originated service-to-service visibility are `NOT RUN`.

## SaveStorage and scheduler

Create one periodic job and one event job. Trigger the corresponding supported
payment event, save, reload, and verify that the event job runs once, excess
jobs are deferred instead of dropped, deferred jobs resume, and payment,
settlement and reward states are not duplicated.

Local scheduler and reload tests: `PASS`. Native SaveStorage result: `NOT RUN`.

## Privacy checks

Inspect visible diagnostics and application outputs for API keys, secrets,
authorization headers, full request bodies and unnecessary player data. Native
UI result: `NOT RUN`; source-level redaction and bounded-data tests remain
automated/local.
