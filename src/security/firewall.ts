import type { SecurityZone } from "../core/scenario-engine.js";
import {
  SecurityPolicyEngine,
  type PolicyDecision,
  type PolicyRequest,
  type SecurityPolicyRule,
} from "./security-policy.js";

export interface NativeFirewallRule {
  allowed: boolean;
  port: number;
  source?: string;
  destination?: string;
  locked?: boolean;
}

export interface NativeFirewallAdapter {
  inspect(ip: string): {
    available: boolean;
    rules: NativeFirewallRule[];
    error?: string;
  };
  addRule(ip: string, rule: NativeFirewallRule): void;
  removeRule(ip: string, port: number): void;
  isBlocked(ip: string, port: number): boolean;
}

export interface FirewallRequest extends PolicyRequest {
  serviceId: string;
}

export class LogicalFirewall {
  private readonly quarantined = new Set<string>();

  constructor(
    private readonly policies: SecurityPolicyEngine,
    private readonly native?: NativeFirewallAdapter,
  ) {}

  evaluate(request: FirewallRequest): PolicyDecision {
    if (this.quarantined.has(request.serviceId)) {
      return {
        allowed: false,
        reason: "service_quarantined",
        policyVersion: this.policies.getVersion(),
      };
    }
    return this.policies.decide(request);
  }

  quarantine(serviceId: string): void {
    this.quarantined.add(serviceId);
  }

  release(serviceId: string): void {
    this.quarantined.delete(serviceId);
  }

  isQuarantined(serviceId: string): boolean {
    return this.quarantined.has(serviceId);
  }

  listQuarantined(): string[] {
    return [...this.quarantined];
  }

  syncNativeRule(
    ip: string,
    rule: NativeFirewallRule,
  ): {
    applied: boolean;
    error?: string;
  } {
    if (!this.native)
      return { applied: false, error: "native_adapter_unconfigured" };
    const status = this.native.inspect(ip);
    if (!status.available)
      return {
        applied: false,
        error: status.error ?? "native_firewall_unavailable",
      };
    try {
      this.native.addRule(ip, rule);
      return { applied: true };
    } catch (error) {
      return {
        applied: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  inspectNative(ip: string) {
    return (
      this.native?.inspect(ip) ?? {
        available: false,
        rules: [],
        error: "native_adapter_unconfigured",
      }
    );
  }

  getStatus(): {
    quarantined: string[];
    policyVersion: number;
    native: "available" | "unavailable" | "unconfigured";
  } {
    const nativeStatus = this.native?.inspect("10.77.0.10");
    return {
      quarantined: this.listQuarantined(),
      policyVersion: this.policies.getVersion(),
      native: !this.native
        ? "unconfigured"
        : nativeStatus?.available
          ? "available"
          : "unavailable",
    };
  }

  installDefaultPolicies(): void {
    const base = {
      enabled: true,
      priority: 100,
      version: 0,
    };
    const rules: Array<Omit<SecurityPolicyRule, "version">> = [
      {
        ...base,
        ruleId: "gateway-to-auth",
        action: "allow",
        sourceZone: "PUBLIC_EDGE",
        destinationZone: "DMZ",
        sourceService: "gateway",
        destinationService: "auth",
        port: 443,
        reason: "Gateway authentication flow",
      },
      {
        ...base,
        ruleId: "gateway-to-application",
        action: "allow",
        sourceZone: "PUBLIC_EDGE",
        destinationZone: "APPLICATION",
        sourceService: "gateway",
        port: 443,
        reason: "Gateway application flow",
      },
      {
        ...base,
        ruleId: "gateway-to-financial",
        action: "allow",
        sourceZone: "PUBLIC_EDGE",
        destinationZone: "RESTRICTED_FINANCIAL",
        sourceService: "gateway",
        port: 443,
        reason: "Gateway financial processing flow",
      },
      {
        ...base,
        ruleId: "default-internal-deny",
        action: "deny",
        sourceZone: "*",
        destinationZone: "*",
        priority: -1000,
        reason: "Default deny between service zones",
      },
    ];
    for (const rule of rules) this.policies.upsert(rule);
  }
}
