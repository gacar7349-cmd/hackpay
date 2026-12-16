# Network topology

The topology is intentionally split into security zones. The diagram shows
logical ownership and allowed callers; it is not a claim that the SDK creates
independent operating-system processes.

```text
PUBLIC_EDGE
  hackpay.test / gateway.hackpay.test
             |
             v
DMZ
  auth.hackpay.test
             |
             v
APPLICATION
  payments.hackpay.test <--> risk.hackpay.test
             |                    |
             v                    v
RESTRICTED_FINANCIAL
  ledger.hackpay.test --> settlement.hackpay.test
             |
             v
CRITICAL / INTERNAL
  backup.hackpay.test   queue.hackpay.test   logs.hackpay.test
                                      |
                                      v
                              monitor.hackpay.test
```

The gateway is the only service used as the source identity by the current
payment API. Each internal service has an explicit caller list in
`SERVICE_DEFINITIONS`. A request from a non-allowed service is rejected by
`ServiceMesh` before `Http.fetch` is called.

Dependencies describe the expected topology and are exposed by the admin
diagnostic endpoint. Caller lists are the active authorization rule. This
separation makes it possible to add worker-originated calls later without
silently granting every service access to every other service.
