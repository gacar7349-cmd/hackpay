import { performance } from "node:perf_hooks";
import { FeeEngine } from "../dist-test/economy/fee-engine.js";
import { BudgetService } from "../dist-test/economy/budgets.js";
import { GameplayRewardLedger } from "../dist-test/gameplay/rewards.js";
import { EventQueryEngine } from "../dist-test/observability/event-query.js";
import { PlayerCapabilityService } from "../dist-test/player-tools/permissions.js";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";

const results = [];
const feeEngine = new FeeEngine();
for (const count of [100, 1000, 10000]) {
  const state = new MemoryStateStore();
  const started = performance.now();
  const capabilities = new PlayerCapabilityService();
  // Keep the hot path in memory. SaveStorage is a synchronous JSON snapshot
  // API; persisting every event would measure serialization amplification.
  const budgets = new BudgetService(() => 1700000000000);
  const budget = budgets.ensure(
    { department: "Research", periodId: "load-period", allocated: count * 2 },
    `load-budget-${count}`,
  );
  const rewards = new GameplayRewardLedger(() => 1700000000000);
  rewards.registerBudget({
    budgetId: `load-reward-budget-${count}`,
    periodId: "load-period",
    allocated: count * 2,
  });
  const events = Array.from({ length: Math.min(count, 1000) }, (_, index) => ({
    eventId: `event-${index}`,
    at: 1_700_000_000_000 + index,
    type: index % 2 ? "network_observation" : "service_state",
    severity: "low",
    service: index % 2 ? "gateway" : "payments",
    summary: "synthetic mixed workload event",
    source: "security",
  }));
  const query = new EventQueryEngine(
    () => events,
    () => [],
  );
  let errors = 0;
  const latencies = [];
  for (let index = 0; index < count; index += 1) {
    const operationStarted = performance.now();
    try {
      capabilities.register({
        identityId: `synthetic-${count}-${index}`,
        capabilities: ["events:read"],
        maxPageSize: 25,
        maxJobs: 10,
        maxOperationBudget: 100,
      });
      feeEngine.calculate(250 + (index % 10), {
        kind: "combined",
        fixed: 2,
        basisPoints: 150,
      });
      budgets.reserve(budget.budgetId, 1, `load-budget-reservation-${index}`);
      rewards.claim({
        budget: `load-reward-budget-${count}`,
        budgetId: `load-reward-budget-${count}`,
        amount: 1,
        operationId: `load-op-${index}`,
        playerIdentityId: `synthetic-${count}-${index}`,
        rewardType: "analysis",
        periodId: "load-period",
        basis: "mixed-load",
      });
      if (index % 10 === 0)
        query.query({
          pageSize: 25,
          service: index % 20 ? "gateway" : "payments",
        });
    } catch {
      errors += 1;
    }
    latencies.push(performance.now() - operationStarted);
  }
  latencies.sort((a, b) => a - b);
  const elapsedMs = performance.now() - started;
  const persistStarted = performance.now();
  state.set(`load-summary-${count}`, {
    identities: count,
    rewards: rewards.list().length,
    budgets: budgets.list().length,
  });
  const persistenceMs = performance.now() - persistStarted;
  const percentile = (fraction) =>
    latencies[
      Math.min(latencies.length - 1, Math.floor(latencies.length * fraction))
    ] ?? 0;
  results.push({
    identities: count,
    elapsedMs: Number(elapsedMs.toFixed(3)),
    throughputPerSecond: Number((count / (elapsedMs / 1000)).toFixed(2)),
    averageMs: Number(
      (
        latencies.reduce((sum, value) => sum + value, 0) / latencies.length
      ).toFixed(4),
    ),
    medianMs: Number(percentile(0.5).toFixed(4)),
    p95Ms: Number(percentile(0.95).toFixed(4)),
    p99Ms: Number(percentile(0.99).toFixed(4)),
    errorRate: Number((errors / count).toFixed(6)),
    heapUsedMb: Number(
      (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2),
    ),
    queueLength: "N/A (no queue exercised)",
    schedulerMs: "N/A (no scheduler exercised)",
    persistenceMs: Number(persistenceMs.toFixed(4)),
    mode: "sequential synthetic mixed workload",
  });
}
console.table(results);
console.log("Synthetic only: this is not a multiplayer or in-game benchmark.");
