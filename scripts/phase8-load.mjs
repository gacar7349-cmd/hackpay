import { performance } from "node:perf_hooks";
import { FeeEngine } from "../dist-test/economy/fee-engine.js";
import { BudgetService } from "../dist-test/economy/budgets.js";
import { GameplayRewardLedger } from "../dist-test/gameplay/rewards.js";
import { EventQueryEngine } from "../dist-test/observability/event-query.js";
import { PlayerCapabilityService } from "../dist-test/player-tools/permissions.js";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";

const results = [];
const concurrency = 32;

for (const count of [100, 1000, 10000]) {
  const started = performance.now();
  const state = new MemoryStateStore();
  const capabilities = new PlayerCapabilityService();
  const feeEngine = new FeeEngine();
  const budgets = new BudgetService(() => 1700000000000);
  const budget = budgets.ensure(
    { department: "Research", periodId: "phase8-load", allocated: count * 2 },
    `phase8-budget-${count}`,
  );
  const rewards = new GameplayRewardLedger(() => 1700000000000);
  rewards.registerBudget({
    budgetId: `phase8-reward-budget-${count}`,
    periodId: "phase8-load",
    allocated: count * 2,
  });
  const events = Array.from({ length: Math.min(count, 1000) }, (_, index) => ({
    eventId: `phase8-event-${index}`,
    at: 1700000000000 + index,
    type: index % 2 ? "network_observation" : "service_state",
    severity: "low",
    service: index % 2 ? "gateway" : "payments",
    summary: "synthetic phase 8 event",
    source: "security",
  }));
  const query = new EventQueryEngine(
    () => events,
    () => [],
  );
  const latencies = [];
  let errors = 0;
  let queueLength = 0;
  let maxQueueLength = 0;
  let schedulerMs = 0;
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, count) },
    async () => {
      while (true) {
        const dispatchStarted = performance.now();
        const index = cursor++;
        schedulerMs += performance.now() - dispatchStarted;
        if (index >= count) return;
        queueLength = Math.max(0, queueLength - 1);
        const operationStarted = performance.now();
        try {
          const identityId = `phase8-${count}-${index}`;
          capabilities.register({
            identityId,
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
          budgets.reserve(
            budget.budgetId,
            1,
            `phase8-budget-reservation-${index}`,
          );
          rewards.claim({
            budget: `phase8-reward-budget-${count}`,
            budgetId: `phase8-reward-budget-${count}`,
            amount: 1,
            operationId: `phase8-operation-${index}`,
            playerIdentityId: identityId,
            rewardType: "analysis",
            periodId: "phase8-load",
            basis: "async-mixed-workload",
          });
          if (index % 10 === 0)
            query.query({ pageSize: 25, service: "gateway" });
        } catch {
          errors += 1;
        }
        latencies.push(performance.now() - operationStarted);
        await Promise.resolve();
      }
    },
  );
  queueLength = count;
  maxQueueLength = count;
  await Promise.all(workers);
  const persistenceStarted = performance.now();
  state.set(`phase8-summary-${count}`, {
    identities: count,
    rewards: rewards.list().length,
    budgets: budgets.list().length,
  });
  const persistenceMs = performance.now() - persistenceStarted;
  latencies.sort((left, right) => left - right);
  const percentile = (fraction) =>
    latencies[
      Math.min(latencies.length - 1, Math.floor(latencies.length * fraction))
    ] ?? 0;
  const elapsedMs = performance.now() - started;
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
    maxQueueLength,
    schedulerMs: Number(schedulerMs.toFixed(4)),
    persistenceMs: Number(persistenceMs.toFixed(4)),
    mode: `asynchronous local synthetic workload (concurrency ${concurrency})`,
  });
}

console.table(results);
console.log("Synthetic only: this is not a multiplayer or in-game benchmark.");
