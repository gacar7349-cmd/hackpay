import { Random } from "../core/random.js";

export type OperationState =
  | "planned"
  | "active"
  | "paused"
  | "contained"
  | "completed"
  | "expired"
  | "cancelled";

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
  effects: string[];
}

export class OperationService {
  private readonly operations = new Map<string, VirtualOperation>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  create(input: {
    playerIdentityId: string;
    resourceIds: string[];
    prerequisites?: string[];
    expiresAt: number;
    resourceBudget: number;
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
      effects: [],
    };
    this.operations.set(operation.operationId, operation);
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
    return cloneOperation(operation);
  }

  pause(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    if (operation.state !== "active")
      throw new Error("Only active operations can be paused");
    operation.state = "paused";
    operation.effects.push(`paused:${reason}`);
    operation.lastActivityAt = this.now();
    return cloneOperation(operation);
  }

  contain(operationId: string, reason: string): VirtualOperation {
    const operation = this.require(operationId);
    operation.state = "contained";
    operation.effects.push(`contained:${reason}`);
    operation.lastActivityAt = this.now();
    return cloneOperation(operation);
  }

  complete(operationId: string): VirtualOperation {
    const operation = this.require(operationId);
    if (operation.state !== "active" && operation.state !== "contained") {
      throw new Error("Only active or contained operations can complete");
    }
    operation.state = "completed";
    operation.lastActivityAt = this.now();
    return cloneOperation(operation);
  }

  refresh(): VirtualOperation[] {
    const at = this.now();
    for (const operation of this.operations.values()) {
      if (
        operation.expiresAt <= at &&
        ["planned", "active", "paused"].includes(operation.state)
      ) {
        operation.state = "expired";
      }
    }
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
}

function cloneOperation(operation: VirtualOperation): VirtualOperation {
  return {
    ...operation,
    resourceIds: [...operation.resourceIds],
    prerequisites: [...operation.prerequisites],
    evidenceIds: [...operation.evidenceIds],
    effects: [...operation.effects],
  };
}
