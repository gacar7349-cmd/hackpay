import { Random } from "./random.js";
import type { Payment } from "./types.js";

export type AttackScenarioKind =
  | "replay"
  | "amount_tampering"
  | "fake_webhook"
  | "http_interception"
  | "credential_leak"
  | "database_tampering";

export type SecurityZone =
  | "PUBLIC_EDGE"
  | "DMZ"
  | "APPLICATION"
  | "INTERNAL_SERVICES"
  | "RESTRICTED_FINANCIAL"
  | "CRITICAL_INFRASTRUCTURE";

export type ScenarioStage =
  | "reconnaissance"
  | "analysis"
  | "access"
  | "impact"
  | "investigation"
  | "contained";

export type ScenarioStatus = "available" | "active" | "detected" | "contained";

export interface SecurityAsset {
  assetId: string;
  hostname: string;
  zone: SecurityZone;
  service: string;
  controls: string[];
}

export interface AttackScenario {
  scenarioId: string;
  kind: AttackScenarioKind;
  title: string;
  clue: string;
  difficulty: "low" | "medium" | "high" | "critical";
  zone: SecurityZone;
  paymentId: string;
  variation: number;
  issuedAt: number;
  status: ScenarioStatus;
  stage: ScenarioStage;
  prerequisites: string[];
  evidence: string[];
  consequences: string[];
}

interface ScenarioTemplate {
  kind: AttackScenarioKind;
  title: string;
  clue: string;
  difficulty: AttackScenario["difficulty"];
  zone: SecurityZone;
  prerequisites: string[];
  consequences: string[];
}

const SCENARIOS: ScenarioTemplate[] = [
  {
    kind: "replay",
    title: "Duplicate checkout attempt",
    clue: "An earlier payment request may be sent again with a fresh timestamp.",
    difficulty: "medium",
    zone: "PUBLIC_EDGE",
    prerequisites: ["observe_http_request", "obtain_idempotency_key"],
    consequences: [
      "duplicate_request_recorded",
      "payment_remains_single_settlement",
    ],
  },
  {
    kind: "amount_tampering",
    title: "Changed amount in transit",
    clue: "The displayed total and the signed order total may no longer match.",
    difficulty: "high",
    zone: "APPLICATION",
    prerequisites: ["observe_checkout", "compare_order_and_payment"],
    consequences: ["payment_quarantined", "merchant_review_required"],
  },
  {
    kind: "fake_webhook",
    title: "Forged merchant callback",
    clue: "A shop may receive a payment callback without a valid signature.",
    difficulty: "high",
    zone: "DMZ",
    prerequisites: ["discover_webhook_endpoint", "obtain_old_callback"],
    consequences: ["webhook_rejected", "merchant_security_alert"],
  },
  {
    kind: "http_interception",
    title: "Checkout traffic interception",
    clue: "A proxy is holding a payment request before it reaches HackPay.",
    difficulty: "medium",
    zone: "PUBLIC_EDGE",
    prerequisites: ["reach_player_proxy", "observe_http_request"],
    consequences: ["request_delayed", "integrity_check_required"],
  },
  {
    kind: "credential_leak",
    title: "Merchant credential exposure",
    clue: "A merchant key may appear in a public request or a debug log.",
    difficulty: "critical",
    zone: "INTERNAL_SERVICES",
    prerequisites: ["discover_debug_surface", "correlate_merchant_identity"],
    consequences: ["key_rotation_required", "merchant_access_review"],
  },
  {
    kind: "database_tampering",
    title: "Payment record changed",
    clue: "A stored order state no longer matches the network transaction.",
    difficulty: "critical",
    zone: "RESTRICTED_FINANCIAL",
    prerequisites: ["reach_database_segment", "obtain_write_capability"],
    consequences: ["ledger_reconciliation_required", "settlement_quarantined"],
  },
];

/**
 * Stateful security environment. It creates a changing opportunity, but never
 * declares an attack successful merely because a payment was created.
 */
export class ScenarioEngine {
  private readonly scenarios = new Map<string, AttackScenario>();
  private readonly assets = new Map<string, SecurityAsset>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly random: () => number = Math.random,
  ) {
    this.registerDefaultAssets();
  }

  issueForPayment(payment: Payment): AttackScenario {
    const existing = this.scenarios.get(payment.paymentId);
    if (existing) return cloneScenario(existing);

    const eligible = SCENARIOS.filter(
      (scenario) => this.assetsFor(scenario.zone).length,
    );
    const preferred =
      payment.amount >= 5_000
        ? eligible.filter((scenario) =>
            [
              "amount_tampering",
              "database_tampering",
              "credential_leak",
            ].includes(scenario.kind),
          )
        : eligible;
    const pool = preferred.length ? preferred : eligible;
    const template = pool[Math.floor(this.random() * pool.length)];
    const scenario: AttackScenario = {
      ...template,
      scenarioId: `scenario_${Random.id(10)}`,
      paymentId: payment.paymentId,
      variation: 1 + Math.floor(this.random() * 5),
      issuedAt: this.now(),
      status: "available",
      stage: "reconnaissance",
      evidence: [],
      prerequisites: [...template.prerequisites],
      consequences: [...template.consequences],
    };
    this.scenarios.set(payment.paymentId, scenario);
    return cloneScenario(scenario);
  }

  registerAsset(asset: SecurityAsset): void {
    this.assets.set(asset.assetId, {
      ...asset,
      controls: [...asset.controls],
    });
  }

  addEvidence(paymentId: string, evidence: string): AttackScenario {
    const scenario = this.requireScenario(paymentId);
    if (!scenario.evidence.includes(evidence)) scenario.evidence.push(evidence);
    scenario.status = "active";
    if (scenario.stage === "reconnaissance") scenario.stage = "analysis";
    else if (scenario.stage === "analysis") scenario.stage = "access";
    else if (scenario.stage === "access") scenario.stage = "impact";
    return cloneScenario(scenario);
  }

  markDetected(paymentId: string, evidence: string): AttackScenario {
    this.addEvidence(paymentId, evidence);
    const scenario = this.requireScenario(paymentId);
    scenario.status = "detected";
    scenario.stage = "investigation";
    return cloneScenario(scenario);
  }

  contain(paymentId: string): AttackScenario {
    const scenario = this.requireScenario(paymentId);
    if (scenario.status !== "detected") {
      throw new Error("A scenario must be detected before it can be contained");
    }
    scenario.status = "contained";
    scenario.stage = "contained";
    return cloneScenario(scenario);
  }

  getForPayment(paymentId: string): AttackScenario | undefined {
    const scenario = this.scenarios.get(paymentId);
    return scenario ? cloneScenario(scenario) : undefined;
  }

  getAll(): AttackScenario[] {
    return [...this.scenarios.values()].map(cloneScenario);
  }

  getAssets(): SecurityAsset[] {
    return [...this.assets.values()].map((asset) => ({
      ...asset,
      controls: [...asset.controls],
    }));
  }

  clear(): void {
    this.scenarios.clear();
  }

  private assetsFor(zone: SecurityZone): SecurityAsset[] {
    return [...this.assets.values()].filter((asset) => asset.zone === zone);
  }

  private requireScenario(paymentId: string): AttackScenario {
    const scenario = this.scenarios.get(paymentId);
    if (!scenario) throw new Error(`No security scenario for ${paymentId}`);
    return scenario;
  }

  private registerDefaultAssets(): void {
    this.registerAsset({
      assetId: "asset-public-api",
      hostname: "api.hackpay.test",
      zone: "PUBLIC_EDGE",
      service: "http",
      controls: ["rate_limit", "idempotency", "request_audit"],
    });
    this.registerAsset({
      assetId: "asset-shop-webhook",
      hostname: "shop-demo.test",
      zone: "DMZ",
      service: "http-webhook",
      controls: ["signature_verification", "replay_window"],
    });
    this.registerAsset({
      assetId: "asset-payment-app",
      hostname: "payments.hackpay.test",
      zone: "APPLICATION",
      service: "payment-api",
      controls: ["merchant_auth", "state_machine", "amount_integrity"],
    });
    this.registerAsset({
      assetId: "asset-ledger",
      hostname: "ledger.hackpay.test",
      zone: "RESTRICTED_FINANCIAL",
      service: "ledger",
      controls: ["double_entry", "reconciliation", "least_privilege"],
    });
  }
}

function cloneScenario(scenario: AttackScenario): AttackScenario {
  return {
    ...scenario,
    prerequisites: [...scenario.prerequisites],
    evidence: [...scenario.evidence],
    consequences: [...scenario.consequences],
  };
}
