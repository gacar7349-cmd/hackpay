import { performance } from "node:perf_hooks";
import { OfflineBackend } from "../dist-test/core/offline-backend.js";
import { PaymentService } from "../dist-test/core/payment-service.js";
import { FeeEngine } from "../dist-test/economy/fee-engine.js";
import { BudgetService } from "../dist-test/economy/budgets.js";
import { GameplayRewardLedger } from "../dist-test/gameplay/rewards.js";
import { EventQueryEngine } from "../dist-test/observability/event-query.js";
import { PlayerCapabilityService } from "../dist-test/player-tools/permissions.js";
import { VirtualJobManager } from "../dist-test/player-tools/job-manager.js";
import { PlayerJobHandlerRegistry } from "../dist-test/player-tools/job-handlers.js";
import { PlayerJobScheduler } from "../dist-test/player-tools/job-scheduler.js";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";

const results = [];
const concurrency = 32;
const baseTime = 1_700_000_000_000;

for (const count of [100, 1000, 10000]) {
  const started = performance.now();
  const time = () => baseTime;
  const state = new MemoryStateStore();
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: `phase8-buyer-${count}`,
    iban: `HPBUYER${count}`,
    owner: "Synthetic buyer",
    balance: count * 2,
  });
  backend.createAccount({
    accountId: `phase8-merchant-${count}`,
    iban: `HPMERCHANT${count}`,
    owner: "Synthetic merchant",
    balance: 0,
  });
  const payments = new PaymentService(backend, time);
  const merchant = payments.registerMerchant({
    name: `Phase 8 synthetic merchant ${count}`,
    settlementAccountId: `phase8-merchant-${count}`,
  });
  const capabilities = new PlayerCapabilityService();
  const feeEngine = new FeeEngine();
  const budgets = new BudgetService(time);
  const budget = budgets.ensure(
    { department: "Research", periodId: "phase8-load", allocated: count * 2 },
    `phase8-budget-${count}`,
  );
  const rewards = new GameplayRewardLedger(time);
  rewards.registerBudget({
    budgetId: `phase8-reward-budget-${count}`,
    periodId: "phase8-load",
    allocated: count * 2,
  });
  const events = Array.from({ length: Math.min(count, 1000) }, (_, index) => ({
    eventId: `phase8-event-${index}`,
    at: baseTime + index,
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

  const jobs = new VirtualJobManager(time);
  const handlers = new PlayerJobHandlerRegistry();
  handlers.registerBuiltIns();
  const scheduler = new PlayerJobScheduler(jobs, handlers);
  const jobCount = Math.min(200, count);
  for (let index = 0; index < jobCount; index += 1) {
    jobs.create({
      ownerIdentityId: `phase8-${count}-${index}`,
      permissions: [],
      kind: "once",
      firstRunAt: baseTime + 1,
      runtimeBudget: 1,
      taskType: "notification",
      taskInput: { message: `synthetic job ${index}` },
    });
  }

  const latencies = [];
  let errors = 0;
  let cursor = 0;
  let queueLength = count;
  let maxQueueLength = count;
  const workers = Array.from(
    { length: Math.min(concurrency, count) },
    async () => {
      while (true) {
        const index = cursor++;
        if (index >= count) return;
        queueLength -= 1;
        maxQueueLength = Math.max(maxQueueLength, queueLength);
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
          const payment = payments.createPayment({
            merchantId: merchant.merchantId,
            orderId: `phase8-order-${count}-${index}`,
            amount: 1,
            description: "Synthetic phase 8 payment",
            idempotencyKey: `phase8-idempotency-${count}-${index}`,
          });
          payments.confirmPayment(payment.paymentId, `phase8-buyer-${count}`);
          payments.capturePayment(payment.paymentId);
          if (index % 20 === 0) payments.refundPayment(payment.paymentId);
          feeEngine.calculate(250 + (index % 10), {
            kind: "combined",
            fixed: 2,
            basisPoints: 150,
          });
          budgets.reserve(
            budget.budgetId,
            1,
            `phase8-budget-reservation-${count}-${index}`,
          );
          rewards.claim({
            budget: `phase8-reward-budget-${count}`,
            budgetId: `phase8-reward-budget-${count}`,
            amount: 1,
            operationId: `phase8-operation-${count}-${index}`,
            playerIdentityId: identityId,
            rewardType: "analysis",
            periodId: "phase8-load",
            basis: "actual-mixed-workload",
          });
          if (index % 10 === 0)
            query.query({ pageSize: 25, service: "gateway" });
        } catch {
          errors += 1;
        }
        latencies.push(performance.now() - operationStarted);
        if (index % 50 === 0)
          await new Promise((resolve) => setImmediate(resolve));
      }
    },
  );
  await Promise.all(workers);

  const schedulerStarted = performance.now();
  const schedulerResult = scheduler.runDue(
    { getPublicStatus: () => ({ services: [] }) },
    baseTime + 1,
  );
  const schedulerMs = performance.now() - schedulerStarted;

  const snapshot = {
    identities: Array.from(
      { length: count },
      (_, index) => `phase8-${count}-${index}`,
    ),
    merchants: payments.getMerchants(),
    payments: payments.getPayments(),
    accounts: backend.getAccounts(),
    ledger: backend.getLedgerTransactions(),
    budgets: budgets.list(),
    rewards: rewards.list(),
    rewardBudgets: rewards.listBudgets(),
    jobs: jobs.exportState(),
    events,
  };
  const persistenceStarted = performance.now();
  state.set(`phase8-full-state-${count}`, snapshot);
  const restored = state.get(`phase8-full-state-${count}`);
  const persistenceMs = performance.now() - persistenceStarted;
  const snapshotBytes = Buffer.byteLength(JSON.stringify(restored));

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
    queueRemaining: queueLength,
    schedulerMs: Number(schedulerMs.toFixed(4)),
    schedulerProcessed: schedulerResult.processed,
    persistenceMs: Number(persistenceMs.toFixed(4)),
    snapshotBytes,
    restoredPayments: restored?.payments?.length ?? 0,
    restoredJobs: restored?.jobs?.data?.jobs?.length ?? 0,
    mode: `actual local domain workload; cooperative async Node process; concurrency ${concurrency}`,
  });
}

console.table(results);
console.log(
  "Synthetic only: this is not a multiplayer, authoritative-server or in-game benchmark.",
);
