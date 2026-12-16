export interface PlayerCapability {
  identityId: string;
  capabilities: string[];
  maxPageSize: number;
  maxJobs: number;
  maxOperationBudget: number;
}

export class PlayerCapabilityError extends Error {
  readonly code = "player_capability_denied";
  readonly status = 403;

  constructor(capability: string) {
    super(`Player capability denied: ${capability}`);
    this.name = "PlayerCapabilityError";
  }
}

export class PlayerCapabilityService {
  private readonly capabilities = new Map<string, PlayerCapability>();

  register(capability: PlayerCapability): void {
    this.capabilities.set(capability.identityId, {
      ...capability,
      capabilities: [...new Set(capability.capabilities)],
    });
  }

  can(identityId: string, capability: string): boolean {
    const record = this.capabilities.get(identityId);
    return Boolean(
      record &&
      (record.capabilities.includes(capability) ||
        record.capabilities.includes("*")),
    );
  }

  require(identityId: string, capability: string): PlayerCapability {
    const record = this.capabilities.get(identityId);
    if (!record || !this.can(identityId, capability)) {
      throw new PlayerCapabilityError(capability);
    }
    return { ...record, capabilities: [...record.capabilities] };
  }

  get(identityId: string): PlayerCapability | undefined {
    const record = this.capabilities.get(identityId);
    return record
      ? { ...record, capabilities: [...record.capabilities] }
      : undefined;
  }
}
