# Local performance measurement

This is a Node.js service-mesh harness measurement, not an in-game or
multiplayer capacity claim.

On 2026-12-16, 1,000 concurrent mock service calls were sent through a mesh
with capacity `16`, queue limit `1024`, no retry and an immediate `200` mock
response:

```json
{
  "requests": 1000,
  "exchanges": 250,
  "elapsedMs": 15.96,
  "status": "ok"
}
```

The exchange count is `250` because the audit log is intentionally bounded.
The measurement excludes HackHub rendering, SDK network simulation, disk
storage and multiplayer transport. It must not be extrapolated to a player or
server concurrency limit.

## Phase 5 synthetic tooling load

`npm run loadtest` registers synthetic capability records and queries synthetic
events for 100, 1,000 and 10,000 identities. The run on 2026-12-16 produced:

```text
count   registrationMs   queryMs   returned   total
100     0.226             0.414     25         50
1000    0.573             0.604     25         500
10000   10.422            1.031     25         500
```

The query total is capped at 500 by design. These are Node.js synthetic
measurements, not proof of in-game or multiplayer capacity.
