import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";
import type { VirtualOperation } from "./operations.js";

export class OperationStore {
  private readonly key: string;
  private readonly maxOperations = 250;

  constructor(
    private readonly store: StateStore,
    key = "operations",
    private readonly now: () => number = () => Date.now(),
  ) {
    this.key = key;
  }

  load(): VirtualOperation[] {
    const raw = this.store.get<unknown>(this.key);
    if (!raw) return [];
    const envelope = migrateState<unknown[]>(raw, [], this.now());
    if (!Array.isArray(envelope.data)) return [];
    return envelope.data
      .filter(isOperation)
      .slice(-this.maxOperations)
      .map(normalizeOperation);
  }

  save(operations: VirtualOperation[]): void {
    this.store.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: operations.slice(-this.maxOperations),
    });
  }
}

function normalizeOperation(operation: VirtualOperation): VirtualOperation {
  return {
    ...operation,
    riskBudget: operation.riskBudget ?? operation.resourceBudget,
    riskConsumed: operation.riskConsumed ?? 0,
    stateVersion: operation.stateVersion ?? 1,
    observations: operation.observations ?? [],
    jobIds: operation.jobIds ?? [],
    dependencies: operation.dependencies ?? [],
    progress: operation.progress ?? 0,
    impacts: operation.impacts ?? [],
    completionConditions: operation.completionConditions ?? [],
    effects: operation.effects ?? [],
    evidenceIds: operation.evidenceIds ?? [],
    prerequisites: operation.prerequisites ?? [],
  };
}

function isOperation(value: unknown): value is VirtualOperation {
  if (!value || typeof value !== "object") return false;
  const operation = value as Partial<VirtualOperation>;
  return (
    typeof operation.operationId === "string" &&
    typeof operation.playerIdentityId === "string" &&
    typeof operation.state === "string" &&
    typeof operation.expiresAt === "number" &&
    typeof operation.resourceBudget === "number" &&
    typeof operation.resourceConsumed === "number"
  );
}
