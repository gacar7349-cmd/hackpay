import { performance } from "node:perf_hooks";
import { EventQueryEngine } from "../dist-test/observability/event-query.js";
import { PlayerCapabilityService } from "../dist-test/player-tools/permissions.js";

const results = [];
for (const count of [100, 1000, 10000]) {
  const capabilities = new PlayerCapabilityService();
  const started = performance.now();
  for (let index = 0; index < count; index += 1) {
    capabilities.register({
      identityId: `synthetic-${index}`,
      capabilities: ["events:read"],
      maxPageSize: 25,
      maxJobs: 10,
      maxOperationBudget: 100,
    });
  }
  const registrationMs = performance.now() - started;
  const events = Array.from({ length: count }, (_, index) => ({
    eventId: `event-${index}`,
    at: 1_700_000_000_000 + index,
    type: "network_observation",
    severity: "low",
    service: index % 2 ? "gateway" : "auth",
    summary: "synthetic load event",
    source: "security",
  }));
  const query = new EventQueryEngine(
    () => events,
    () => [],
  );
  const queryStarted = performance.now();
  const page = query.query({ pageSize: 25, service: "gateway" });
  const queryMs = performance.now() - queryStarted;
  results.push({
    count,
    registrationMs: Number(registrationMs.toFixed(3)),
    queryMs: Number(queryMs.toFixed(3)),
    returned: page.events.length,
    total: page.total,
  });
}
console.table(results);
console.log("Synthetic only: this is not a multiplayer or in-game benchmark.");
