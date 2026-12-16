import type { StateStore } from "../persistence/state-store.js";
import { CURRENT_STATE_SCHEMA } from "../persistence/migrations.js";
import type { EnterpriseTreasury } from "../economy/treasury.js";

export interface GameplayReward {
  rewardId: string;
  operationId: string;
  playerIdentityId: string;
  budget: string;
  amount: number;
  claimedAt: number;
  rewardType?:
    | "one_time"
    | "periodic"
    | "milestone"
    | "research"
    | "analysis"
    | "bug_bounty"
    | "operation";
  budgetId?: string;
  periodId?: string;
  basis?: string;
  validationStatus?: "validated";
  bookingReference?: string;
  idempotencyKey?: string;
}

export interface RewardBudget {
  budgetId: string;
  periodId: string;
  allocated: number;
  reserved: number;
  claimed: number;
  startsAt?: number;
  endsAt?: number;
  status?: "open" | "closed";
}

export class GameplayRewardLedger {
  private readonly rewards = new Map<string, GameplayReward>();
  private readonly budgets = new Map<string, RewardBudget>();
  private readonly claimKeys = new Map<string, string>();
  private readonly economicClaims = new Map<string, string>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "rewards",
    private readonly treasury?: EnterpriseTreasury,
  ) {
    const raw = store?.get<unknown>(key);
    const budgetRaw = store?.get<RewardBudget[]>(`${key}-budgets`);
    const saved = Array.isArray(raw)
      ? { rewards: raw as GameplayReward[], budgets: [] as RewardBudget[] }
      : (
          raw as
            | {
                data?:
                  | GameplayReward[]
                  | { rewards?: GameplayReward[]; budgets?: RewardBudget[] };
              }
            | undefined
        )?.data;
    const rewardList = Array.isArray(saved) ? saved : (saved?.rewards ?? []);
    const embeddedBudgets = Array.isArray(saved) ? [] : (saved?.budgets ?? []);
    for (const reward of rewardList) {
      if (reward.rewardId && reward.operationId)
        this.rewards.set(reward.rewardId, { ...reward });
      if (reward.rewardId && reward.operationId)
        this.claimKeys.set(this.claimKey(reward), reward.rewardId);
      if (reward.rewardId && reward.operationId)
        this.economicClaims.set(this.economicKey(reward), reward.rewardId);
    }
    for (const budget of embeddedBudgets)
      if (budget.budgetId && Number.isSafeInteger(budget.allocated))
        this.budgets.set(budget.budgetId, normalizeBudget(budget, this.now()));
    for (const budget of budgetRaw ?? [])
      if (budget.budgetId && Number.isSafeInteger(budget.allocated))
        this.budgets.set(budget.budgetId, normalizeBudget(budget, this.now()));
  }

  registerBudget(
    input: Omit<RewardBudget, "reserved" | "claimed" | "status">,
  ): RewardBudget {
    if (!Number.isSafeInteger(input.allocated) || input.allocated <= 0)
      throw new Error("Reward budget must be positive");
    const existing = this.budgets.get(input.budgetId);
    if (existing) return { ...existing };
    if (!input.periodId)
      throw new Error("Reward budget requires a billing period");
    const startsAt = input.startsAt ?? this.now();
    const endsAt = input.endsAt ?? startsAt + 30 * 24 * 60 * 60 * 1000;
    if (
      !Number.isSafeInteger(startsAt) ||
      !Number.isSafeInteger(endsAt) ||
      endsAt <= startsAt
    )
      throw new Error("Reward budget period is invalid");
    const budget = {
      ...input,
      startsAt,
      endsAt,
      status: "open" as const,
      reserved: 0,
      claimed: 0,
    };
    this.budgets.set(input.budgetId, budget);
    this.persist();
    return { ...budget };
  }

  claim(input: Omit<GameplayReward, "rewardId" | "claimedAt">): GameplayReward {
    const rewardType = input.rewardType ?? "one_time";
    const periodId = input.periodId;
    if (!periodId) throw new Error("Reward claim requires a billing period");
    const claimKey =
      input.idempotencyKey ??
      `${input.playerIdentityId}:${input.operationId}:${rewardType}:${periodId}`;
    const existingId = this.claimKeys.get(claimKey);
    const existing = existingId ? this.rewards.get(existingId) : undefined;
    const economicKey = `${input.playerIdentityId}:${input.operationId}:${rewardType}:${periodId}:${input.budgetId ?? input.budget}`;
    const semanticId = this.economicClaims.get(economicKey);
    const semanticExisting = semanticId
      ? this.rewards.get(semanticId)
      : undefined;
    if (semanticExisting && !existing)
      throw new Error("Reward economic claim already settled");
    if (existing) {
      const requestedBudgetId = input.budgetId ?? input.budget;
      if (
        existing.amount !== input.amount ||
        existing.budgetId !== requestedBudgetId ||
        existing.basis !== input.basis
      )
        throw new Error("Reward idempotency conflict");
      return { ...existing };
    }
    const budgetId = input.budgetId ?? input.budget;
    const budget = this.budgets.get(budgetId);
    if (!budget) throw new Error(`Unknown reward budget: ${budgetId}`);
    if (budget.periodId !== periodId)
      throw new Error("Reward budget period mismatch");
    if (
      budget.status === "closed" ||
      (budget.endsAt !== undefined && this.now() >= budget.endsAt)
    )
      throw new Error("Reward budget has expired");
    if (budget.startsAt !== undefined && this.now() < budget.startsAt)
      throw new Error("Reward budget is not active");
    if (
      !Number.isSafeInteger(input.amount) ||
      input.amount <= 0 ||
      budget.claimed + input.amount > budget.allocated
    )
      throw new Error("Reward budget exceeded");
    const reward = this.createReward({
      ...input,
      rewardType,
      periodId,
      budgetId,
      validationStatus: "validated",
      bookingReference: `reward:${input.operationId}:${rewardType}:${periodId}`,
      idempotencyKey: claimKey,
    });
    if (this.treasury) {
      const treasuryReference = `reward:${claimKey}`;
      this.treasury.reserve(
        "treasury.operating_cash",
        input.amount,
        treasuryReference,
      );
      try {
        this.treasury.post({
          reference: treasuryReference,
          description: "Gameplay reward funding",
          debitAccountId: "treasury.gameplay_reward_reserves",
          creditAccountId: "treasury.operating_cash",
          amount: input.amount,
          periodId,
          sourceEventId: reward.bookingReference,
        });
      } finally {
        this.treasury.release(treasuryReference);
      }
    }
    budget.claimed += input.amount;
    this.rewards.set(reward.rewardId, reward);
    this.claimKeys.set(claimKey, reward.rewardId);
    this.economicClaims.set(economicKey, reward.rewardId);
    this.persist();
    return { ...reward };
  }

  claimValidated(input: {
    rewardType: GameplayReward["rewardType"];
    operationId: string;
    playerIdentityId: string;
    budgetId: string;
    periodId: string;
    basis: string;
    amount: number;
  }): GameplayReward {
    return this.claim({
      ...input,
      budget: input.budgetId,
    });
  }

  listBudgets(): RewardBudget[] {
    return [...this.budgets.values()].map((budget) => ({ ...budget }));
  }

  getBudget(budgetId: string): RewardBudget | undefined {
    const budget = this.budgets.get(budgetId);
    return budget ? { ...budget } : undefined;
  }

  list(): GameplayReward[] {
    return [...this.rewards.values()].map((reward) => ({ ...reward }));
  }

  private createReward(
    input: Omit<GameplayReward, "rewardId" | "claimedAt">,
  ): GameplayReward {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Reward amount is invalid");
    return {
      ...input,
      rewardId: `reward_${this.rewards.size + 1}`,
      claimedAt: this.now(),
    };
  }

  private claimKey(reward: GameplayReward): string {
    return (
      reward.idempotencyKey ??
      `${reward.playerIdentityId}:${reward.operationId}:${reward.rewardType ?? "one_time"}:${reward.periodId ?? "lifetime"}`
    );
  }

  private economicKey(reward: GameplayReward): string {
    return `${reward.playerIdentityId}:${reward.operationId}:${reward.rewardType ?? "one_time"}:${reward.periodId ?? ""}:${reward.budgetId ?? reward.budget}`;
  }

  private persist(): void {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.list(),
    });
    this.store?.set(`${this.key}-budgets`, this.listBudgets());
  }
}

function normalizeBudget(budget: RewardBudget, now: number): RewardBudget {
  const startsAt = budget.startsAt ?? now;
  return {
    ...budget,
    startsAt,
    endsAt: budget.endsAt ?? startsAt + 30 * 24 * 60 * 60 * 1000,
    status: budget.status ?? "open",
  };
}
