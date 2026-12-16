import type { StateStore } from "../persistence/state-store.js";
import { CURRENT_STATE_SCHEMA } from "../persistence/migrations.js";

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
}

export class GameplayRewardLedger {
  private readonly rewards = new Map<string, GameplayReward>();
  private readonly budgets = new Map<string, RewardBudget>();
  private readonly claimKeys = new Map<string, string>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "rewards",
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
    }
    for (const budget of embeddedBudgets)
      if (budget.budgetId && Number.isSafeInteger(budget.allocated))
        this.budgets.set(budget.budgetId, { ...budget });
    for (const budget of budgetRaw ?? [])
      if (budget.budgetId && Number.isSafeInteger(budget.allocated))
        this.budgets.set(budget.budgetId, { ...budget });
  }

  registerBudget(
    input: Omit<RewardBudget, "reserved" | "claimed">,
  ): RewardBudget {
    if (!Number.isSafeInteger(input.allocated) || input.allocated <= 0)
      throw new Error("Reward budget must be positive");
    const existing = this.budgets.get(input.budgetId);
    if (existing) return { ...existing };
    const budget = { ...input, reserved: 0, claimed: 0 };
    this.budgets.set(input.budgetId, budget);
    this.persist();
    return { ...budget };
  }

  claim(input: Omit<GameplayReward, "rewardId" | "claimedAt">): GameplayReward {
    const rewardType = input.rewardType ?? "one_time";
    const periodId = input.periodId ?? "lifetime";
    const claimKey = `${input.playerIdentityId}:${input.operationId}:${rewardType}:${periodId}`;
    const existingId = this.claimKeys.get(claimKey);
    const existing = existingId ? this.rewards.get(existingId) : undefined;
    if (existing) return { ...existing };
    const budgetId = input.budgetId ?? input.budget;
    if (!this.budgets.has(budgetId))
      this.registerBudget({ budgetId, periodId, allocated: 1_000_000 });
    const budget = this.budgets.get(budgetId)!;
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
      idempotencyKey: `${input.playerIdentityId}:${input.operationId}:${rewardType}:${periodId}`,
    });
    budget.claimed += input.amount;
    this.rewards.set(reward.rewardId, reward);
    this.claimKeys.set(claimKey, reward.rewardId);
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
    return `${reward.playerIdentityId}:${reward.operationId}:${reward.rewardType ?? "one_time"}:${reward.periodId ?? "lifetime"}`;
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
