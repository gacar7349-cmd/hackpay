import type { Merchant, Payment } from "../core/types.js";
import { FeeEngine, type FeeModel } from "./fee-engine.js";
import type { StateStore } from "../persistence/state-store.js";

export type MerchantBusinessStatus =
  "active" | "review" | "suspended" | "closed";

export interface MerchantContract {
  merchantId: string;
  status: MerchantBusinessStatus;
  category: string;
  feeModel: FeeModel;
  riskClass: "low" | "medium" | "high" | "critical";
  contractVersion: number;
  billingPeriodId: string;
  monthlyServiceFee: number;
}

export class MerchantEconomyService {
  private readonly contracts = new Map<string, MerchantContract>();
  private readonly fees = new FeeEngine();

  constructor(
    private readonly store?: StateStore,
    private readonly key = "merchant-contracts",
  ) {
    for (const contract of store?.get<MerchantContract[]>(key) ?? []) {
      if (contract?.merchantId)
        this.contracts.set(contract.merchantId, {
          ...contract,
          feeModel: cloneFee(contract.feeModel),
        });
    }
  }

  register(
    merchant: Merchant,
    periodId: string,
    feeModel: FeeModel = { kind: "combined", fixed: 2, basisPoints: 150 },
  ): MerchantContract {
    const existing = this.contracts.get(merchant.merchantId);
    if (existing) return { ...existing, feeModel: cloneFee(existing.feeModel) };
    const contract: MerchantContract = {
      merchantId: merchant.merchantId,
      status: "active",
      category: "general-commerce",
      feeModel: cloneFee(feeModel),
      riskClass: "medium",
      contractVersion: 1,
      billingPeriodId: periodId,
      monthlyServiceFee: 0,
    };
    this.contracts.set(merchant.merchantId, contract);
    this.persist();
    return { ...contract, feeModel: cloneFee(contract.feeModel) };
  }

  update(
    merchantId: string,
    patch: Partial<
      Pick<
        MerchantContract,
        "status" | "category" | "feeModel" | "riskClass" | "monthlyServiceFee"
      >
    >,
  ): MerchantContract {
    const contract = this.require(merchantId);
    Object.assign(contract, patch, {
      contractVersion: contract.contractVersion + 1,
    });
    this.persist();
    return { ...contract, feeModel: cloneFee(contract.feeModel) };
  }

  get(merchantId: string): MerchantContract | undefined {
    const contract = this.contracts.get(merchantId);
    return contract
      ? { ...contract, feeModel: cloneFee(contract.feeModel) }
      : undefined;
  }

  list(): MerchantContract[] {
    return [...this.contracts.values()].map((contract) => ({
      ...contract,
      feeModel: cloneFee(contract.feeModel),
    }));
  }

  report(merchant: Merchant, payments: Payment[], periodId: string) {
    const contract =
      this.contracts.get(merchant.merchantId) ??
      this.register(merchant, periodId);
    const merchantPayments = payments.filter(
      (payment) => payment.merchantId === merchant.merchantId,
    );
    const gross = merchantPayments
      .filter(
        (payment) => payment.status === "paid" || payment.status === "refunded",
      )
      .reduce((sum, payment) => sum + payment.amount, 0);
    const refunded = merchantPayments
      .filter((payment) => payment.status === "refunded")
      .reduce((sum, payment) => sum + payment.amount, 0);
    const fee = merchantPayments
      .filter((payment) => payment.status === "paid")
      .reduce(
        (sum, payment) =>
          sum +
          this.fees.calculate(payment.amount, contract.feeModel, gross).fee,
        0,
      );
    return {
      merchantId: merchant.merchantId,
      periodId,
      gross,
      refunded,
      fee,
      net: gross - refunded - fee,
      transactionCount: merchantPayments.length,
      contractVersion: contract.contractVersion,
    };
  }

  private require(merchantId: string): MerchantContract {
    const contract = this.contracts.get(merchantId);
    if (!contract) throw new Error(`Unknown merchant contract: ${merchantId}`);
    return contract;
  }

  private persist(): void {
    this.store?.set(this.key, this.list());
  }
}

function cloneFee(fee: FeeModel): FeeModel {
  return fee.kind === "volume"
    ? { ...fee, tiers: fee.tiers.map((tier) => ({ ...tier })) }
    : { ...fee };
}
