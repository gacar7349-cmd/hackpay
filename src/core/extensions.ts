import type { Merchant, Payment } from "./types.js";

export type HackPayEventName =
  | "merchant.created"
  | "payment.created"
  | "payment.authorized"
  | "payment.capture.started"
  | "payment.paid"
  | "payment.refunded"
  | "checkout.created"
  | "webhook.delivered"
  | "webhook.failed"
  | "security.scenario.issued"
  | "security.alert"
  | "attack.detected";

export interface SecurityAlert {
  code: string;
  message: string;
  severity: "low" | "medium" | "high" | "critical";
  paymentId?: string;
  metadata?: Record<string, unknown>;
}

export interface AttackFinding {
  scenarioId: string;
  title: string;
  description: string;
  paymentId?: string;
  metadata?: Record<string, unknown>;
}

export interface HackPayEvent {
  name: HackPayEventName;
  payment?: Payment;
  merchant?: Merchant;
  alert?: SecurityAlert;
  attack?: AttackFinding;
  metadata?: Record<string, unknown>;
}

export interface CaptureRuleContext {
  payment: Payment;
  merchant: Merchant;
  buyerAccountId: string;
  settlementAccountId: string;
}

export interface CaptureDecision {
  allowed?: boolean;
  reason?: string;
  settlementAccountId?: string;
}

export type HackPayEventHandler = (event: HackPayEvent) => void;
export type CaptureRule = (
  context: CaptureRuleContext,
) => CaptureDecision | void;

export interface HackPayExtensionContext {
  on(eventName: HackPayEventName, handler: HackPayEventHandler): () => void;
  registerCaptureRule(rule: CaptureRule): () => void;
  security: {
    alert(alert: SecurityAlert): void;
    finding(finding: AttackFinding): void;
  };
}

export interface HackPayExtension {
  id: string;
  setup(context: HackPayExtensionContext): void;
}

export function defineHackPayExtension(
  id: string,
  setup: (context: HackPayExtensionContext) => void,
): HackPayExtension {
  return { id, setup };
}

export class ExtensionHost {
  private readonly extensions = new Map<string, HackPayExtension>();
  private readonly listeners = new Map<
    HackPayEventName,
    Set<HackPayEventHandler>
  >();
  private readonly captureRules = new Map<string, CaptureRule>();

  register(extension: HackPayExtension): void {
    if (this.extensions.has(extension.id)) {
      throw new Error(`Extension already registered: ${extension.id}`);
    }

    this.extensions.set(extension.id, extension);
    extension.setup({
      on: (eventName, handler) => this.on(eventName, handler),
      registerCaptureRule: (rule) =>
        this.registerCaptureRule(extension.id, rule),
      security: {
        alert: (alert) => this.emit({ name: "security.alert", alert }),
        finding: (finding) =>
          this.emit({ name: "attack.detected", attack: finding }),
      },
    });
  }

  on(eventName: HackPayEventName, handler: HackPayEventHandler): () => void {
    let handlers = this.listeners.get(eventName);
    if (!handlers) {
      handlers = new Set<HackPayEventHandler>();
      this.listeners.set(eventName, handlers);
    }
    handlers.add(handler);
    return () => handlers?.delete(handler);
  }

  emit(event: HackPayEvent): void {
    for (const handler of this.listeners.get(event.name) ?? []) {
      handler(event);
    }
  }

  evaluateCapture(context: CaptureRuleContext): CaptureDecision {
    let decision: CaptureDecision = {
      allowed: true,
      settlementAccountId: context.settlementAccountId,
    };

    for (const rule of this.captureRules.values()) {
      const result = rule({
        ...context,
        settlementAccountId: decision.settlementAccountId!,
      });
      if (!result) continue;
      if (result.allowed === false) return { ...decision, ...result };
      decision = { ...decision, ...result };
    }

    return decision;
  }

  private registerCaptureRule(
    extensionId: string,
    rule: CaptureRule,
  ): () => void {
    const key = `${extensionId}:${this.captureRules.size}`;
    this.captureRules.set(key, rule);
    return () => this.captureRules.delete(key);
  }
}
