import type { SecurityZone } from "../core/scenario-engine.js";

export type PolicyZone = SecurityZone | "*";
export type PolicyAction = "allow" | "deny";

export interface SecurityPolicyRule {
  ruleId: string;
  action: PolicyAction;
  sourceZone: PolicyZone;
  destinationZone: PolicyZone;
  sourceService?: string;
  destinationService?: string;
  port?: number;
  priority: number;
  reason: string;
  enabled: boolean;
  validFrom?: number;
  expiresAt?: number;
  version: number;
}

export interface PolicyRequest {
  sourceZone: SecurityZone;
  destinationZone: SecurityZone;
  sourceService?: string;
  destinationService?: string;
  port?: number;
  at?: number;
}

export interface PolicyDecision {
  allowed: boolean;
  reason: string;
  ruleId?: string;
  policyVersion: number;
}

export interface PolicyChange {
  at: number;
  action: "created" | "updated" | "removed";
  ruleId: string;
  version: number;
  reason: string;
}

/** Deterministic default-deny policy engine for the logical security zones. */
export class SecurityPolicyEngine {
  private readonly rules = new Map<string, SecurityPolicyRule>();
  private readonly changes: PolicyChange[] = [];
  private policyVersion = 1;

  constructor(private readonly now: () => number = () => Date.now()) {}

  upsert(rule: Omit<SecurityPolicyRule, "version">): SecurityPolicyRule {
    if (!rule.ruleId.trim()) throw new Error("Policy rule id is required");
    if (!Number.isSafeInteger(rule.priority)) {
      throw new Error("Policy priority must be a safe integer");
    }
    if (
      rule.port !== undefined &&
      (!Number.isInteger(rule.port) || rule.port < 1 || rule.port > 65535)
    ) {
      throw new Error("Policy port is invalid");
    }
    const version = ++this.policyVersion;
    const next = { ...rule, version };
    const action = this.rules.has(rule.ruleId) ? "updated" : "created";
    this.rules.set(rule.ruleId, next);
    this.changes.push({
      at: this.now(),
      action,
      ruleId: rule.ruleId,
      version,
      reason: rule.reason,
    });
    this.trimChanges();
    return { ...next };
  }

  remove(ruleId: string, reason: string): void {
    if (!this.rules.delete(ruleId)) return;
    const version = ++this.policyVersion;
    this.changes.push({
      at: this.now(),
      action: "removed",
      ruleId,
      version,
      reason,
    });
    this.trimChanges();
  }

  decide(request: PolicyRequest): PolicyDecision {
    const at = request.at ?? this.now();
    const matching = [...this.rules.values()]
      .filter(
        (rule) => rule.enabled && isActive(rule, at) && matches(rule, request),
      )
      .sort(
        (left, right) =>
          right.priority - left.priority || right.version - left.version,
      );
    const rule = matching[0];
    if (!rule) {
      return {
        allowed: false,
        reason: "default_deny",
        policyVersion: this.policyVersion,
      };
    }
    return {
      allowed: rule.action === "allow",
      reason: rule.reason,
      ruleId: rule.ruleId,
      policyVersion: this.policyVersion,
    };
  }

  list(): SecurityPolicyRule[] {
    return [...this.rules.values()].map((rule) => ({ ...rule }));
  }

  getChanges(): PolicyChange[] {
    return this.changes.map((change) => ({ ...change }));
  }

  getVersion(): number {
    return this.policyVersion;
  }

  private trimChanges(): void {
    if (this.changes.length > 250)
      this.changes.splice(0, this.changes.length - 250);
  }
}

function isActive(rule: SecurityPolicyRule, at: number): boolean {
  return (
    (rule.validFrom === undefined || rule.validFrom <= at) &&
    (rule.expiresAt === undefined || rule.expiresAt > at)
  );
}

function matches(rule: SecurityPolicyRule, request: PolicyRequest): boolean {
  return (
    matchesValue(rule.sourceZone, request.sourceZone) &&
    matchesValue(rule.destinationZone, request.destinationZone) &&
    (!rule.sourceService || rule.sourceService === request.sourceService) &&
    (!rule.destinationService ||
      rule.destinationService === request.destinationService) &&
    (rule.port === undefined || rule.port === request.port)
  );
}

function matchesValue(expected: string, actual: string): boolean {
  return expected === "*" || expected === actual;
}
