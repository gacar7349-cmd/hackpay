# Player developer platform

Phase 5 exposes a small, versioned player-facing contract. It is designed for
RabbitOS `curl` clients and compatible TypeScript/JavaScript programs; it does
not expose private TypeScript objects, service tokens or the financial ledger.

## Endpoints

| Method | Endpoint                | Authentication | Purpose                       |
| ------ | ----------------------- | -------------- | ----------------------------- |
| `GET`  | `/v1/player/reference`  | none           | API reference and examples    |
| `GET`  | `/v1/player/events`     | `x-player-id`  | bounded event query           |
| `GET`  | `/v1/player/operations` | `x-player-id`  | own virtual operations        |
| `POST` | `/v1/player/operations` | `x-player-id`  | create a bounded operation    |
| `GET`  | `/v1/player/jobs`       | `x-player-id`  | own virtual jobs              |
| `POST` | `/v1/player/jobs`       | `x-player-id`  | schedule bounded job metadata |
| `GET`  | `/v1/player/sandbox`    | `x-player-id`  | own sandbox view              |

The local capability profile grants `player-demo` event, operation and sandbox
read access, with a page limit of 25, ten jobs and a virtual operation budget of
100 units. Unknown identities receive `403 player_capability_denied`.

Event queries support `from`, `to`, `type`, `service`, `resource_id`,
`severity`, `correlation_id`, `operation_id`, `source`, `sort`, `page` and
`page_size`. Results include a bounded page, `nextPage` and aggregates. Data
fields that look like tokens, secrets, API keys or passwords are removed.

The API is a local offline/creator-online contract. `x-player-id` is not proof
of an authoritative multiplayer identity; the creator adapter must replace it
with a server-validated identity and session.
