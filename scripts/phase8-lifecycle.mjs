import assert from "node:assert/strict";
import { BillingPeriodService } from "../dist-test/economy/billing-periods.js";
import { BudgetService } from "../dist-test/economy/budgets.js";
import { GameplayRewardLedger } from "../dist-test/gameplay/rewards.js";
import { OperationService } from "../dist-test/gameplay/operations.js";
import { ExpertScenarioService } from "../dist-test/gameplay/expert-scenarios.js";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";

let now = 1700000000000;
const store = new MemoryStateStore();
const time = () => now;
const periods = new BillingPeriodService(time, store);
const budgets = new BudgetService(time, store);
const rewards = new GameplayRewardLedger(time, store);
const operations = new OperationService(time);
const scenarios = new ExpertScenarioService(time, store);

for (let day = 0; day < 90; day += 1) {
  const period = periods.ensureCurrent();
  const budgetId = `lifecycle-budget-${period.periodId}`;
  budgets.ensure(
    { department: "Research", periodId: period.periodId, allocated: 100 },
    budgetId,
  );
  if (!rewards.getBudget(budgetId)) {
    rewards.registerBudget({
      budgetId,
      periodId: period.periodId,
      allocated: 100,
      startsAt: period.startsAt,
      endsAt: period.endsAt,
    });
  }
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
}

assert.equal(rewards.list().length, 90);
assert.equal(periods.list().length, 4);
assert.equal(scenarios.list().length, 90);
assert.ok(store.get("billing-periods"));
console.log(
  JSON.stringify(
    {
      simulatedDays: 90,
      periods: periods.list().length,
      rewards: rewards.list().length,
      scenarios: scenarios.list().length,
      operations: operations.list().length,
      result: "controlled virtual time passed",
    },
    null,
    2,
  ),
);
