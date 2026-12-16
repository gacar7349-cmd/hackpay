import { Random } from "./random.js";
import type { Payment } from "./types.js";

export type AttackScenarioKind =
  | "replay"
  | "amount_tampering"
  | "fake_webhook"
  | "http_interception"
  | "credential_leak"
  | "database_tampering";

export interface AttackScenario {
  scenarioId: string;
  kind: AttackScenarioKind;
  title: string;
  clue: string;
  difficulty: "low" | "medium" | "high" | "critical";
  paymentId: string;
  variation: number;
  issuedAt: number;
}

const SCENARIOS: Array<
  Omit<AttackScenario, "scenarioId" | "paymentId" | "variation" | "issuedAt">
> = [
  {
    kind: "replay",
    title: "Duplicate checkout attempt",
    clue: "An earlier payment request may be sent again with a fresh timestamp.",
    difficulty: "medium",
  },
  {
    kind: "amount_tampering",
    title: "Changed amount in transit",
    clue: "The displayed total and the signed order total may no longer match.",
    difficulty: "high",
  },
  {
    kind: "fake_webhook",
    title: "Forged merchant callback",
    clue: "A shop may receive a payment callback without a valid signature.",
    difficulty: "high",
  },
  {
    kind: "http_interception",
    title: "Checkout traffic interception",
    clue: "A proxy is holding a payment request before it reaches HackPay.",
    difficulty: "medium",
  },
  {
    kind: "credential_leak",
    title: "Merchant credential exposure",
    clue: "A merchant key may appear in a public request or a debug log.",
    difficulty: "critical",
  },
  {
    kind: "database_tampering",
    title: "Payment record changed",
    clue: "A stored order state no longer matches the network transaction.",
    difficulty: "critical",
  },
];

export class ScenarioEngine {
  private readonly scenarios = new Map<string, AttackScenario>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly random: () => number = Math.random,
  ) {}

  issueForPayment(payment: Payment): AttackScenario {
    const existing = this.scenarios.get(payment.paymentId);
    if (existing) return { ...existing };

    const template = SCENARIOS[Math.floor(this.random() * SCENARIOS.length)];
    const scenario: AttackScenario = {
      ...template,
      scenarioId: `scenario_${Random.id(10)}`,
      paymentId: payment.paymentId,
      variation: 1 + Math.floor(this.random() * 5),
      issuedAt: this.now(),
    };
    this.scenarios.set(payment.paymentId, scenario);
    return { ...scenario };
  }

  getForPayment(paymentId: string): AttackScenario | undefined {
    const scenario = this.scenarios.get(paymentId);
    return scenario ? { ...scenario } : undefined;
  }

  getAll(): AttackScenario[] {
    return [...this.scenarios.values()].map((scenario) => ({ ...scenario }));
  }

  clear(): void {
    this.scenarios.clear();
  }
}
