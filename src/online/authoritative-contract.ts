export type IntegrationMode =
  "OFFLINE_LOCAL" | "INTEGRATION_TEST" | "CREATOR_AUTHORITATIVE";
export type IntegrationCapability =
  | "identity"
  | "payments"
  | "ledger"
  | "settlement"
  | "treasury"
  | "rewards"
  | "operations"
  | "world_state"
  | "events"
  | "security"
  | "investigation"
  | "scheduling"
  | "persistence";

export interface CapabilityDescriptor {
  capability: IntegrationCapability;
  supported: boolean;
  version: string;
  reason?: string;
}
export interface CapabilityNegotiation {
  protocolVersion: string;
  mode: IntegrationMode;
  capabilities: CapabilityDescriptor[];
  serverInstanceId?: string;
}
export interface CapabilityProvider {
  negotiate(
    protocolVersion: string,
    requested: IntegrationCapability[],
  ): Promise<CapabilityNegotiation>;
}

export class IntegrationModeController {
  private mode: IntegrationMode = "OFFLINE_LOCAL";
  private negotiation?: CapabilityNegotiation;
  getMode(): IntegrationMode {
    return this.mode;
  }
  getNegotiation(): CapabilityNegotiation | undefined {
    return this.negotiation ? clone(this.negotiation) : undefined;
  }
  useIntegrationTest(): void {
    this.mode = "INTEGRATION_TEST";
    this.negotiation = undefined;
  }
  async activateCreator(
    provider: CapabilityProvider,
    requested: IntegrationCapability[],
  ): Promise<CapabilityNegotiation> {
    const negotiation = await provider.negotiate(
      "hackpay.authoritative.v1",
      requested,
    );
    const required: IntegrationCapability[] = [
      "identity",
      "payments",
      "ledger",
      "persistence",
    ];
    if (
      negotiation.mode !== "CREATOR_AUTHORITATIVE" ||
      required.some(
        (capability) =>
          !negotiation.capabilities.find(
            (entry) => entry.capability === capability,
          )?.supported,
      )
    )
      throw new Error("Creator capability negotiation failed");
    this.negotiation = clone(negotiation);
    this.mode = "CREATOR_AUTHORITATIVE";
    return clone(negotiation);
  }
  disableCreator(): void {
    this.mode = "OFFLINE_LOCAL";
    this.negotiation = undefined;
  }
}

function clone(value: CapabilityNegotiation): CapabilityNegotiation {
  return {
    ...value,
    capabilities: value.capabilities.map((entry) => ({ ...entry })),
  };
}
