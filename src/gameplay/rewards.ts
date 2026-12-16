import type { StateStore } from "../persistence/state-store.js";
import { CURRENT_STATE_SCHEMA } from "../persistence/migrations.js";

export interface GameplayReward {
  rewardId: string;
  operationId: string;
  playerIdentityId: string;
  budget: string;
  amount: number;
  claimedAt: number;
}

export class GameplayRewardLedger {
  private readonly rewards = new Map<string, GameplayReward>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "rewards",
  ) {
    for (const reward of store?.get<GameplayReward[]>(key) ?? []) {
      if (reward.rewardId && reward.operationId)
        this.rewards.set(reward.rewardId, { ...reward });
    }
  }

  claim(input: Omit<GameplayReward, "rewardId" | "claimedAt">): GameplayReward {
    const existing = [...this.rewards.values()].find(
      (reward) =>
        reward.operationId === input.operationId &&
        reward.playerIdentityId === input.playerIdentityId,
    );
    if (existing) return { ...existing };
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Reward amount is invalid");
    const reward = {
      ...input,
      rewardId: `reward_${this.rewards.size + 1}`,
      claimedAt: this.now(),
    };
    this.rewards.set(reward.rewardId, reward);
    this.persist();
    return { ...reward };
  }

  list(): GameplayReward[] {
    return [...this.rewards.values()].map((reward) => ({ ...reward }));
  }

  private persist(): void {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.list(),
    });
  }
}
