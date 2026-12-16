import assert from "node:assert/strict";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";
import { BillingPeriodService } from "../dist-test/economy/billing-periods.js";
import { BudgetService } from "../dist-test/economy/budgets.js";
import { GameplayRewardLedger } from "../dist-test/gameplay/rewards.js";
import { OperationService } from "../dist-test/gameplay/operations.js";
import { OperationStore } from "../dist-test/gameplay/operation-store.js";
import { ExpertScenarioService } from "../dist-test/gameplay/expert-scenarios.js";

const days = Number(process.env.PHASE85_DAYS ?? 90);
assert(Number.isInteger(days) && days > 0, "PHASE85_DAYS must be positive");

let now = 1_700_000_000_000;
const store = new MemoryStateStore();
const time = () => now;
const periods = new BillingPeriodService(time, store);
const budgets = new BudgetService(time, store);
const rewards = new GameplayRewardLedger(time, store);
const operations = new OperationService(
  time,
  new OperationStore(store, "operations", time),
);
const scenarios = new ExpertScenarioService(time, store);
let peakHeapUsedMb = 0;
let peakSnapshotBytes = 0;

for (let day = 0; day < days; day += 1) {
  const period = periods.ensureCurrent();
  const budgetId = `lifecycle-budget-${period.periodId}`;
  budgets.ensure(
    { department: "Research", periodId: period.periodId, allocated: days + 10 },
    budgetId,
  );
  if (!rewards.getBudget(budgetId)) {
    rewards.registerBudget({
      budgetId,
      periodId: period.periodId,
      allocated: days + 10,
      startsAt: period.startsAt,
      endsAt: period.endsAt,
    });
  }
  for (const instance of scenarios
    .list()
    .filter((entry) => entry.state === "active"))
    scenarios.abandon(instance.instanceId);
  const operation = operations.create({
    playerIdentityId: "lifecycle-player",
    resourceIds: ["virtual-monitor"],
    expiresAt: now + 10 * 24 * 60 * 60 * 1000,
    resourceBudget: 10,
    completionConditions: ["daily-observation"],
  });
  rewards.claim({
    budget: budgetId,
    budgetId,
    amount: 1,
    operationId: operation.operationId,
    playerIdentityId: "lifecycle-player",
    rewardType: "periodic",
    periodId: period.periodId,
    basis: "controlled-lifecycle-check",
  });
  const scenario = scenarios.start({
    scenarioId: "long-term-monitoring",
    playerIdentityId: "lifecycle-player",
    operationId: operation.operationId,
  });
  scenarios.observe(scenario.instanceId, "baseline-snapshot");
  now += 24 * 60 * 60 * 1000;
  operations.refresh();
  if (day % 30 === 29) periods.close(period.periodId);
  peakHeapUsedMb = Math.max(
    peakHeapUsedMb,
    process.memoryUsage().heapUsed / 1024 / 1024,
  );
  peakSnapshotBytes = Math.max(
    peakSnapshotBytes,
    Buffer.byteLength(
      JSON.stringify({
        periods: store.get("billing-periods"),
        budgets: store.get("budgets"),
        rewards: store.get("rewards"),
        operations: store.get("operations"),
        scenarios: store.get("expert-scenarios"),
      }),
    ),
  );
}

const savedCounts = {
  periods: periods.list().length,
  rewards: rewards.list().length,
  operations: operations.list().length,
  scenarios: scenarios.list().length,
};
const reloadedPeriods = new BillingPeriodService(time, store);
const reloadedBudgets = new BudgetService(time, store);
const reloadedRewards = new GameplayRewardLedger(time, store);
const reloadedOperations = new OperationService(
  time,
  new OperationStore(store, "operations", time),
);
const reloadedScenarios = new ExpertScenarioService(time, store);
const restoredCounts = {
  periods: reloadedPeriods.list().length,
  budgets: reloadedBudgets.list().length,
  rewards: reloadedRewards.list().length,
  operations: reloadedOperations.list().length,
  scenarios: reloadedScenarios.list().length,
};
assert.equal(restoredCounts.periods, savedCounts.periods);
assert.equal(restoredCounts.rewards, savedCounts.rewards);
assert.equal(restoredCounts.operations, savedCounts.operations);
assert.equal(restoredCounts.scenarios, savedCounts.scenarios);

const finalHeapUsedMb = process.memoryUsage().heapUsed / 1024 / 1024;
console.log(
  JSON.stringify(
    {
      simulatedDays: days,
      savedCounts,
      restoredCounts,
      peakHeapUsedMb: Number(peakHeapUsedMb.toFixed(2)),
      finalHeapUsedMb: Number(finalHeapUsedMb.toFixed(2)),
      peakSnapshotBytes,
      result: "controlled virtual time and full state reload passed",
    },
    null,
    2,
  ),
);
