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
