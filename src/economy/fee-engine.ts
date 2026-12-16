export type FeeModel =
  | { kind: "fixed"; fixed: number }
  | { kind: "percentage"; basisPoints: number }
  | { kind: "combined"; fixed: number; basisPoints: number }
  | {
      kind: "volume";
      tiers: Array<{ minimumVolume: number; basisPoints: number }>;
    }
  | { kind: "monthly"; monthly: number };

export interface FeeCalculation {
  amount: number;
  fee: number;
  net: number;
  model: FeeModel["kind"];
  basis: number;
}

export class FeeEngine {
  calculate(amount: number, model: FeeModel, volume = 0): FeeCalculation {
    if (!Number.isSafeInteger(amount) || amount <= 0)
      throw new Error("Fee basis must be a positive integer");
    let fee = 0;
    if (model.kind === "fixed") fee = model.fixed;
    if (model.kind === "percentage")
      fee = percentage(amount, model.basisPoints);
    if (model.kind === "combined")
      fee = model.fixed + percentage(amount, model.basisPoints);
    if (model.kind === "monthly") fee = model.monthly;
    if (model.kind === "volume") {
      const tier = [...model.tiers]
        .sort((a, b) => b.minimumVolume - a.minimumVolume)
        .find((candidate) => volume >= candidate.minimumVolume);
      fee = percentage(amount, tier?.basisPoints ?? 0);
    }
    if (!Number.isSafeInteger(fee) || fee < 0 || fee > amount)
      throw new Error("Fee is outside the valid amount range");
    return { amount, fee, net: amount - fee, model: model.kind, basis: amount };
  }
}

function percentage(amount: number, basisPoints: number): number {
  if (
    !Number.isSafeInteger(basisPoints) ||
    basisPoints < 0 ||
    basisPoints > 10000
  )
    throw new Error("Basis points must be between 0 and 10000");
  return Math.floor((amount * basisPoints) / 10000);
}
