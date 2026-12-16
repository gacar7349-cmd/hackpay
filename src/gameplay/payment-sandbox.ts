import { Random } from "../core/random.js";
import type { SecurityOperationsCenter } from "../security/siem.js";

export type SandboxPaymentState =
  | "created"
  | "authorized"
  | "processing"
  | "settled"
  | "quarantined"
  | "restored"
  | "completed"
  | "expired";
export type SandboxAnomaly =
  | "recipient_mismatch"
  | "amount_mismatch"
  | "duplicate_message"
  | "delayed_message"
  | "integrity_mismatch";

export interface VirtualTestPayment {
  sandboxPaymentId: string;
  playerIdentityId: string;
  expectedRecipient: string;
  observedRecipient: string;
  expectedAmount: number;
  observedAmount: number;
  state: SandboxPaymentState;
  anomalies: SandboxAnomaly[];
  createdAt: number;
  updatedAt: number;
  queuePosition: number;
  authorizationId?: string;
  settlementId?: string;
}

export class PaymentSandboxService {
  private readonly payments = new Map<string, VirtualTestPayment>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly soc?: SecurityOperationsCenter,
  ) {}

  create(input: {
    playerIdentityId: string;
    recipient: string;
    amount: number;
  }): VirtualTestPayment {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Sandbox amount is invalid");
    const payment: VirtualTestPayment = {
      sandboxPaymentId: `sandbox_${Random.id(12)}`,
      playerIdentityId: input.playerIdentityId,
      expectedRecipient: input.recipient,
      observedRecipient: input.recipient,
      expectedAmount: input.amount,
      observedAmount: input.amount,
      state: "created",
      anomalies: [],
      createdAt: this.now(),
      updatedAt: this.now(),
      queuePosition: this.payments.size + 1,
    };
    this.payments.set(payment.sandboxPaymentId, payment);
    return clonePayment(payment);
  }

  injectAnomaly(
    paymentId: string,
    anomaly: SandboxAnomaly,
    value?: string | number,
  ): VirtualTestPayment {
    const payment = this.require(paymentId);
    if (!payment.anomalies.includes(anomaly)) payment.anomalies.push(anomaly);
    if (anomaly === "recipient_mismatch" && typeof value === "string")
      payment.observedRecipient = value;
    if (anomaly === "amount_mismatch" && typeof value === "number")
      payment.observedAmount = value;
    payment.state = "quarantined";
    payment.updatedAt = this.now();
    this.soc?.ingest({
      category: "payment_integrity",
      severity: "high",
      service: "payments",
      zone: "APPLICATION",
      summary: `Sandbox payment anomaly: ${anomaly}`,
      correlationId: payment.sandboxPaymentId,
      evidence: [anomaly],
      data: { sandboxPaymentId: payment.sandboxPaymentId },
    });
    return clonePayment(payment);
  }

  restore(paymentId: string): VirtualTestPayment {
    const payment = this.require(paymentId);
    if (payment.state !== "quarantined")
      throw new Error("Only quarantined sandbox payments can be restored");
    payment.state = "restored";
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }

  authorize(paymentId: string): VirtualTestPayment {
    const payment = this.require(paymentId);
    if (payment.state !== "created" && payment.state !== "restored") {
      throw new Error("Sandbox payment is not ready for authorization");
    }
    payment.state = "authorized";
    payment.authorizationId ??= `sandbox_auth_${Random.id(10)}`;
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }

  process(paymentId: string): VirtualTestPayment {
    const payment = this.require(paymentId);
    if (payment.state !== "authorized")
      throw new Error("Sandbox payment is not authorized");
    payment.state = "processing";
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }

  settle(paymentId: string): VirtualTestPayment {
    const payment = this.require(paymentId);
    if (payment.state !== "processing")
      throw new Error("Sandbox payment is not processing");
    payment.state = "settled";
    payment.settlementId ??= `sandbox_settle_${Random.id(10)}`;
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }

  reconcile(paymentId: string): { balanced: boolean; reasons: string[] } {
    const payment = this.require(paymentId);
    const reasons: string[] = [];
    if (payment.expectedRecipient !== payment.observedRecipient)
      reasons.push("recipient_mismatch");
    if (payment.expectedAmount !== payment.observedAmount)
      reasons.push("amount_mismatch");
    if (payment.anomalies.length) reasons.push(...payment.anomalies);
    return { balanced: reasons.length === 0, reasons: [...new Set(reasons)] };
  }

  complete(paymentId: string): VirtualTestPayment {
    const payment = this.require(paymentId);
    if (
      payment.state !== "created" &&
      payment.state !== "restored" &&
      payment.state !== "settled"
    ) {
      throw new Error("Sandbox payment is not ready to complete");
    }
    payment.state = "completed";
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }

  list(): VirtualTestPayment[] {
    return [...this.payments.values()].map(clonePayment);
  }

  private require(paymentId: string): VirtualTestPayment {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error(`Unknown sandbox payment: ${paymentId}`);
    return payment;
  }
}

function clonePayment(payment: VirtualTestPayment): VirtualTestPayment {
  return { ...payment, anomalies: [...payment.anomalies] };
}
