import { performance } from "node:perf_hooks";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";

const store = new MemoryStateStore();
const records = {
  payments: Array.from({ length: 1000 }, (_, index) => ({
    paymentId: `pay_${index}`,
    merchantId: "merchant-audit",
    amount: 250,
    status: index % 20 === 0 ? "refunded" : "paid",
    idempotencyKey: `order-${index}`,
  })),
  ledger: Array.from({ length: 1000 }, (_, index) => ({
    transactionId: `ledger_${index}`,
    reference: `capture:pay_${index}`,
    amount: 250,
  })),
  securityEvents: Array.from({ length: 500 }, (_, index) => ({
    eventId: `sec_${index}`,
    category: "network_observation",
    service: "gateway",
    severity: "low",
  })),
  jobs: Array.from({ length: 250 }, (_, index) => ({
    jobId: `job_${index}`,
    ownerIdentityId: `player-${index % 100}`,
    state: index % 2 ? "completed" : "scheduled",
    results: [],
    failures: [],
  })),
};

const started = performance.now();
store.set("phase85-audit", records);
const saved = store.get("phase85-audit");
const roundTripMs = performance.now() - started;
const snapshotBytes = Buffer.byteLength(JSON.stringify(saved));

console.log(
  JSON.stringify(
    {
      mode: "local synthetic resource audit",
      collections: Object.fromEntries(
        Object.entries(records).map(([key, value]) => [key, value.length]),
      ),
      snapshotBytes,
      roundTripMs: Number(roundTripMs.toFixed(4)),
      isolationCheck: saved !== records && saved.payments !== records.payments,
      note: "Representative bounded structures; not an in-game or multiplayer measurement.",
    },
    null,
    2,
  ),
);
