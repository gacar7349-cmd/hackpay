# Player scripting

The installed Content SDK supports TypeScript/JavaScript mod code and the game
exposes terminal tools such as `curl`, `nslookup` and `nmap`. Phase 4 does not
claim that arbitrary player scripts can import private HackPay classes. The
supported player-facing contract is the HTTP surface and the documented
in-game applications.

Compatible integrations should:

1. use the public checkout or payment endpoints;
2. retain the returned payment or checkout ID;
3. use idempotency keys for retryable writes;
4. treat `503` as a failed or pending service operation, never as success;
5. verify status transitions before capture or refund;
6. keep credentials out of logs and screenshots.

Creator-authorized scripts may later receive a narrow mission API for evidence
and operation state. That API must be capability-based and server-validated;
it must not expose the offline ledger or service tokens.

Phase 5 supplies the following local endpoints for `player-demo`:

```text
GET  /v1/player/reference
GET  /v1/player/events?page=1&page_size=25
GET  /v1/player/operations
POST /v1/player/operations
GET  /v1/player/jobs
POST /v1/player/jobs
GET  /v1/player/sandbox
```

Use the `x-player-id` header. These endpoints are the documented player
contract; they are not custom RabbitOS commands. RabbitOS scripts may use HTTP,
JSON, explicit timeouts and their own retry policy. The mod does not promise
that arbitrary script runtimes support filesystem access, background threads,
process management or browser globals.

Example compatible request:

```text
curl -H "x-player-id: player-demo" \
  "http://hackpay.test/v1/player/events?source=security&page_size=10"
```

The returned events are bounded and redacted. A `403` means the capability
profile does not permit the requested view.
