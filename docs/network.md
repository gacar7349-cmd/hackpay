# HackPay network

HackPay uses the HackHub Content SDK's simulated HTTP and Network surfaces.
It is a native in-game network integration, not an external web server and
not a replacement for the game's Wireshark application.

## Registered hosts

The mod registers the following domains with HTTP handlers and maps them to
the logical addresses listed in `src/index.ts`:

| Host                      | Address      | Visibility         | Purpose                       |
| ------------------------- | ------------ | ------------------ | ----------------------------- |
| `hackpay.test`            | `10.77.0.10` | public entry point | Stable merchant API           |
| `gateway.hackpay.test`    | `10.77.0.10` | public entry point | Gateway alias                 |
| `auth.hackpay.test`       | `10.77.0.21` | logical internal   | Authentication step           |
| `payments.hackpay.test`   | `10.77.0.22` | logical internal   | Payment processing            |
| `risk.hackpay.test`       | `10.77.0.23` | logical internal   | Risk decision                 |
| `settlement.hackpay.test` | `10.77.0.24` | logical internal   | Settlement                    |
| `ledger.hackpay.test`     | `10.77.0.25` | logical internal   | Double-entry posting boundary |
| `queue.hackpay.test`      | `10.77.0.26` | logical internal   | Queue boundary                |
| `logs.hackpay.test`       | `10.77.0.27` | logical internal   | Audit boundary                |
| `backup.hackpay.test`     | `10.77.0.28` | logical internal   | Recovery boundary             |
| `monitor.hackpay.test`    | `10.77.0.29` | logical internal   | Monitoring boundary           |
| `shop-demo.test`          | `10.77.0.20` | demo merchant      | Local checkout client         |

The address values are game-network values, not real internet addresses.

## Native versus logical behavior

`Network.createSubnetNetwork` and `Network.registerDomain` create the native
simulated network entries. `Http.registerHost` and `Http.createServer` attach
the handlers. Payment processing then uses `Http.fetch` for internal service
calls, so the calls are real SDK-level in-game HTTP exchanges.

The service mesh additionally enforces `allowedCallers`, zones, status,
capacity, queues, timeouts and retries. `public: false` is therefore a
HackPay policy flag. It must not be read as proof of a native private DNS or
firewall feature; that part requires an in-game verification against the exact
game build. Internal handlers also require the target service's ephemeral
per-load token and an allowed source identity. The token is never returned by
the topology or exchange endpoints.

## Health and diagnostics

```text
GET /v1/health
GET /v1/monitor/topology
GET /v1/monitor/exchanges
```

The last two routes require `x-admin-key: hackpay-local-admin`. Exchange logs
are bounded and contain only service metadata, correlation IDs, paths, attempt
numbers and statuses. Request bodies and credentials are not copied into the
exchange log.
