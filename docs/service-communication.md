# Service communication

Each public payment operation is processed through a small, observable flow.
The financial mutation still happens only inside `PaymentService` after the
active backend confirms the transfer.

| Operation                  | Internal calls before the domain mutation         |
| -------------------------- | ------------------------------------------------- |
| Create checkout or payment | `gateway -> auth`, then `gateway -> risk`         |
| Confirm / authorize        | `gateway -> auth`                                 |
| Capture                    | `gateway -> ledger`, then `gateway -> settlement` |
| Refund                     | `gateway -> ledger`, then `gateway -> settlement` |

The request carries these headers between services:

```text
x-hackpay-correlation-id
x-hackpay-operation-id
x-hackpay-attempt
x-hackpay-source
x-hackpay-target
```

The body sent to internal demo handlers contains the operation and only the
minimal routing identifiers needed for the simulation. It does not contain
API keys or the full buyer identity. `ServiceMesh` records the target, path,
attempt, status and timestamp in a bounded exchange list.

Retries keep the same operation and correlation ID but increment the attempt
header. An authoritative service can therefore make its internal side effects
idempotent without treating a retry as a second payment.

## Failure behavior

- `online`: request is attempted.
- `degraded`: request is attempted; a real service may still return an error.
- `maintenance` or `offline`: the request fails before transport.
- A full capacity and queue returns a bounded `capacity` failure.
- A timeout becomes `service_unavailable`; the payment operation does not
  continue to the financial mutation.
- A 5xx response is retried up to the target's configured retry limit.
- A failed internal flow leaves the payment domain unchanged.

This is deliberately fail-closed. A backend or internal service failure can
never be converted into a successful `paid` state.

## Native visibility

The transport is `Http.fetch` with `origin: "server"`. The official SDK
distinguishes server-origin requests from a player's proxy request, so the
internal calls should be tested in the game's native HTTP event and Wireshark
views rather than assumed to appear in every player-facing capture.
