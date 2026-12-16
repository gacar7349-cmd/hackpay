import type { Payment } from "../core/types.js";
import { Random } from "../core/random.js";
import { EnterpriseTreasury } from "./treasury.js";
import { MerchantEconomyService } from "./merchant-economy.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";

export type SettlementBatchStatus =
  "open" | "processing" | "settled" | "failed";

export interface SettlementBatch {
  batchId: string;
  periodId: string;
  merchantId: string;
  paymentIds: string[];
  gross: number;
  fees: number;
  net: number;
  status: SettlementBatchStatus;
  attempts: number;
  createdAt: number;
  settledAt?: number;
  failureReason?: string;
}

export class SettlementEngine {
  private readonly batches = new Map<string, SettlementBatch>();

  constructor(
    private readonly treasury: EnterpriseTreasury,
    private readonly merchants: MerchantEconomyService,
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "settlement-batches",
  ) {
    const raw = store?.get<unknown>(key);
    if (raw) {
      const state = migrateState<{ batches: SettlementBatch[] }>(
        raw,
        { batches: [] },
        this.now(),
      ).data;
      for (const batch of state.batches)
        this.batches.set(batch.batchId, clone(batch));
    }
  }

  createBatch(
    merchantId: string,
    periodId: string,
    payments: Payment[],
  ): SettlementBatch {
    const existing = [...this.batches.values()].find(
      (batch) => batch.merchantId === merchantId && batch.periodId === periodId,
    );
    if (existing) return clone(existing);
    const candidates = payments.filter(
      (payment) =>
        payment.merchantId === merchantId && payment.status === "paid",
    );
    const report = this.merchants.report(
      {
        merchantId,
        name: "",
        settlementAccountId: "",
        apiKey: "",
        createdAt: 0,
      },
      candidates,
      periodId,
    );
    const batch: SettlementBatch = {
      batchId: `batch_${Random.id(10)}`,
      periodId,
      merchantId,
      paymentIds: candidates.map((payment) => payment.paymentId),
      gross: report.gross,
      fees: report.fee,
      net: report.net,
      status: "open",
      attempts: 0,
      createdAt: this.now(),
    };
    this.batches.set(batch.batchId, batch);
    this.persist();
    return clone(batch);
  }

  process(batchId: string): SettlementBatch {
    const batch = this.require(batchId);
    if (batch.status === "settled") {
      // Older batches may have been marked settled before the final
      // clearing/payables entries were introduced. The treasury references
      // make this repair safe and idempotent after a reload.
      this.finalizePayout(batch);
      return clone(batch);
    }
    batch.status = "processing";
    batch.attempts += 1;
    try {
      this.treasury.post({
        reference: `settlement:${batch.batchId}`,
        description: `Settlement clearing for ${batch.merchantId}`,
        debitAccountId: "treasury.settlement_clearing",
        creditAccountId: "treasury.merchant_payables",
        amount: batch.gross,
        periodId: batch.periodId,
      });
      if (batch.fees > 0)
        this.treasury.post({
          reference: `fees:${batch.batchId}`,
          description: `HackPay fees for ${batch.merchantId}`,
          debitAccountId: "treasury.merchant_payables",
          creditAccountId: "treasury.fee_revenue",
          amount: batch.fees,
          periodId: batch.periodId,
        });
      this.finalizePayout(batch);
      batch.status = "settled";
      batch.settledAt = this.now();
      batch.failureReason = undefined;
    } catch (error) {
      batch.status = "failed";
      batch.failureReason =
        error instanceof Error ? error.message : "Settlement failed";
    }
    this.persist();
    return clone(batch);
  }

  private finalizePayout(batch: SettlementBatch): void {
    if (batch.net > 0)
      this.treasury.post({
        reference: `payout:${batch.batchId}`,
        description: `Merchant payout for ${batch.merchantId}`,
        debitAccountId: "treasury.merchant_payables",
        creditAccountId: "treasury.settlement_clearing",
        amount: batch.net,
        periodId: batch.periodId,
      });
    if (batch.fees > 0)
      this.treasury.post({
        reference: `fee-settlement:${batch.batchId}`,
        description: `Settlement fee transfer for ${batch.merchantId}`,
        debitAccountId: "treasury.operating_cash",
        creditAccountId: "treasury.settlement_clearing",
        amount: batch.fees,
        periodId: batch.periodId,
      });
  }

  reconcile(
    payments: Payment[],
  ): Array<{ batchId: string; balanced: boolean; reason?: string }> {
    return [...this.batches.values()].map((batch) => {
      const actual = batch.paymentIds
        .map((id) => payments.find((payment) => payment.paymentId === id))
        .filter(Boolean) as Payment[];
      const valid = actual.every(
        (payment) => payment.status === "paid" || payment.status === "refunded",
      );
      return {
        batchId: batch.batchId,
        balanced: valid && batch.status === "settled",
        reason: valid
          ? undefined
          : "payment status changed after batch creation",
      };
    });
  }

  list(): SettlementBatch[] {
    return [...this.batches.values()].map(clone);
  }

  private require(batchId: string): SettlementBatch {
    const batch = this.batches.get(batchId);
    if (!batch) throw new Error(`Unknown settlement batch: ${batchId}`);
    return batch;
  }

  private persist(): void {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: { batches: this.list() },
    });
  }
}

function clone(batch: SettlementBatch): SettlementBatch {
  return { ...batch, paymentIds: [...batch.paymentIds] };
}
