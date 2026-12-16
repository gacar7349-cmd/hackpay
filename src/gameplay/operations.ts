import { Random } from "../core/random.js";
import type { OperationStore } from "./operation-store.js";

export type OperationState =
  | "planned"
  | "research"
  | "active"
  | "monitoring"
  | "degraded"
  | "suspended"
  | "under_review"
  | "paused"
  | "contained"
  | "completed"
  | "expired"
  | "cancelled"
  | "archived";

export interface VirtualOperation {
  operationId: string;
  playerIdentityId: string;
  resourceIds: string[];
  prerequisites: string[];
  evidenceIds: string[];
  state: OperationState;
  startedAt?: number;
  lastActivityAt: number;
  expiresAt: number;
  resourceBudget: number;
  resourceConsumed: number;
  riskBudget: number;
  riskConsumed: number;
  stateVersion: number;
  observations: string[];
  jobIds: string[];
  dependencies: string[];
  progress: number;
  impacts: string[];
  completionConditions: string[];
  effects: string[];
}

export class OperationService {
  private readonly operations = new Map<string, VirtualOperation>();
  private readonly maxOperations = 250;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: OperationStore,
  ) {
    for (const operation of store?.load() ?? []) {
      this.operations.set(operation.operationId, cloneOperation(operation));
    }
  }

  create(input: {
    playerIdentityId: string;
    resourceIds: string[];
    prerequisites?: string[];
    dependencies?: string[];
    expiresAt: number;
    resourceBudget: number;
    riskBudget?: number;
    completionConditions?: string[];
  }): VirtualOperation {
    if (input.expiresAt <= this.now())
      throw new Error("Operation expiry must be in the future");
    if (
      !Number.isSafeInteger(input.resourceBudget) ||
      input.resourceBudget <= 0
    ) {
      throw new Error("Operation budget must be positive");
    }
    const operation: VirtualOperation = {
      operationId: `op_${Random.id(14)}`,
      playerIdentityId: input.playerIdentityId,
      resourceIds: [...input.resourceIds],
      prerequisites: [...(input.prerequisites ?? [])],
      evidenceIds: [],
      state: "planned",
      lastActivityAt: this.now(),
      expiresAt: input.expiresAt,
      resourceBudget: input.resourceBudget,
      resourceConsumed: 0,
      riskBudget: input.riskBudget ?? input.resourceBudget,
      riskConsumed: 0,
      stateVersion: 1,
      observations: [],
      jobIds: [],
      dependencies: [...(input.dependencies ?? [])],
      progress: 0,
      impacts: [],
      completionConditions: [...(input.completionConditions ?? [])],
      effects: [],
    };
    this.operations.set(operation.operationId, operation);
    this.trimHistory();
    this.persist();
    return cloneOperation(operation);
  }

  start(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    if (operation.state !== "planned" && operation.state !== "paused") {
      throw new Error(`Operation cannot start from ${operation.state}`);
    }
    operation.state = "active";
    operation.startedAt ??= this.now();
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  resume(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, [
      "suspended",
      "degraded",
      "under_review",
      "paused",
    ]);
    operation.state = "active";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  research(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, ["planned", "research"]);
    operation.state = "research";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  monitor(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, ["active", "monitoring"]);
    operation.state = "monitoring";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  degrade(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, ["active", "monitoring"]);
    operation.state = "degraded";
    operation.effects.push(`degraded:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  suspend(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, [
      "active",
      "monitoring",
      "degraded",
      "paused",
    ]);
    operation.state = "suspended";
    operation.effects.push(`suspended:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  review(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, ["degraded", "suspended", "contained"]);
    operation.state = "under_review";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  addEvidence(operationId: string, evidenceId: string): VirtualOperation {
    const operation = this.require(operationId);
    if (!operation.evidenceIds.includes(evidenceId))
      operation.evidenceIds.push(evidenceId);
    operation.lastActivityAt = this.now();
    return cloneOperation(operation);
  }

  consume(
    operationId: string,
    amount: number,
    effect: string,
  ): VirtualOperation {
    const operation = this.require(operationId);
    if (operation.state !== "active")
      throw new Error("Only active operations can consume resources");
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      operation.resourceConsumed + amount > operation.resourceBudget
    ) {
      throw new Error("Operation resource budget exceeded");
    }
    operation.resourceConsumed += amount;
    operation.effects.push(effect);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  consumeRisk(
    operationId: string,
    amount: number,
    reason: string,
  ): VirtualOperation {
    const operation = this.require(operationId);
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      operation.riskConsumed + amount > operation.riskBudget
    ) {
      throw new Error("Operation risk budget exceeded");
    }
    operation.riskConsumed += amount;
    operation.effects.push(`risk:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  addObservation(operationId: string, observation: string): VirtualOperation {
    const operation = this.require(operationId);
    if (!operation.observations.includes(observation))
      operation.observations.push(observation);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  attachJob(operationId: string, jobId: string): VirtualOperation {
    const operation = this.require(operationId);
    if (!operation.jobIds.includes(jobId)) operation.jobIds.push(jobId);
    this.touch(operation);
    return cloneOperation(operation);
  }

  setProgress(operationId: string, progress: number): VirtualOperation {
    const operation = this.require(operationId);
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
      throw new Error("Operation progress must be an integer from 0 to 100");
    }
    operation.progress = progress;
    this.touch(operation);
    return cloneOperation(operation);
  }

  recordImpact(operationId: string, impact: string): VirtualOperation {
    const operation = this.require(operationId);
    if (!operation.impacts.includes(impact)) operation.impacts.push(impact);
    this.touch(operation);
    return cloneOperation(operation);
  }

  pause(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    if (operation.state !== "active")
      throw new Error("Only active operations can be paused");
    operation.state = "paused";
    operation.effects.push(`paused:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  contain(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    operation.state = "contained";
    operation.effects.push(`contained:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  complete(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    if (operation.state !== "active" && operation.state !== "contained") {
      throw new Error("Only active or contained operations can complete");
    }
    operation.state = "completed";
    operation.lastActivityAt = this.now();
    operation.progress = 100;
    this.touch(operation);
    return cloneOperation(operation);
  }

  archive(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    this.requireState(operation, ["completed", "expired", "cancelled"]);
    operation.state = "archived";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  cancel(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    if (
      ["completed", "expired", "archived", "cancelled"].includes(
        operation.state,
      )
    ) {
      throw new Error(`Operation cannot be cancelled from ${operation.state}`);
    }
    operation.state = "cancelled";
    operation.effects.push(`cancelled:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }

  refresh(): VirtualOperation[] {
    const at = this.now();
    for (const operation of this.operations.values()) {
      if (
        operation.expiresAt <= at &&
        [
          "planned",
          "research",
          "active",
          "monitoring",
          "degraded",
          "suspended",
          "paused",
          "under_review",
        ].includes(operation.state)
      ) {
        operation.state = "expired";
        operation.stateVersion += 1;
      }
    }
    this.trimHistory();
    this.persist();
    return this.list();
  }

  list(): VirtualOperation[] {
    return [...this.operations.values()].map(cloneOperation);
  }

  private require(operationId: string): VirtualOperation {
    const operation = this.operations.get(operationId);
    if (!operation)
      throw new Error(`Unknown virtual operation: ${operationId}`);
    return operation;
  }

  private requireState(
    operation: VirtualOperation,
    states: OperationState[],
  ): void {
    if (!states.includes(operation.state)) {
      throw new Error(`Operation cannot transition from ${operation.state}`);
    }
  }

  private touch(operation: VirtualOperation): void {
    operation.stateVersion += 1;
    this.persist();
  }

  private persist(): void {
    this.store?.save(this.list());
  }

  private trimHistory(): void {
    if (this.operations.size <= this.maxOperations) return;
    for (const [operationId, operation] of this.operations) {
      if (this.operations.size <= this.maxOperations) break;
      if (
        ["completed", "expired", "archived", "cancelled"].includes(
          operation.state,
        )
      )
        this.operations.delete(operationId);
    }
  }
}

function cloneOperation(operation: VirtualOperation): VirtualOperation {
  return {
    ...operation,
    resourceIds: [...operation.resourceIds],
    prerequisites: [...operation.prerequisites],
    evidenceIds: [...operation.evidenceIds],
    observations: [...operation.observations],
    jobIds: [...operation.jobIds],
    dependencies: [...operation.dependencies],
    impacts: [...operation.impacts],
    completionConditions: [...operation.completionConditions],
    effects: [...operation.effects],
  };
}
