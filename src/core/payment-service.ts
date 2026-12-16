import { Random } from "./random.js";
import { roundMoney } from "./offline-backend.js";
import { ExtensionHost } from "./extensions.js";
import {
  assertPaymentTransition,
  type PaymentInternalState,
} from "./payment-state-machine.js";
import type {
  CheckoutSession,
  Merchant,
  Payment,
  PaymentBackend,
} from "./types.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";

interface PaymentServiceSnapshot {
  merchants: Merchant[];
  payments: Payment[];
  idempotency: Array<{
    key: string;
    value: { paymentId: string; fingerprint: string };
  }>;
  internalStates: Array<{ paymentId: string; state: PaymentInternalState }>;
  checkoutSessions: CheckoutSession[];
}

export class PaymentError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
    this.name = "PaymentError";
  }
}

export class PaymentService {
  private readonly merchants = new Map<string, Merchant>();
  private readonly payments = new Map<string, Payment>();
  private readonly idempotency = new Map<
    string,
    { paymentId: string; fingerprint: string }
  >();
  private readonly internalStates = new Map<string, PaymentInternalState>();
  private readonly checkoutSessions = new Map<string, CheckoutSession>();

  constructor(
    private readonly backend: PaymentBackend,
    private readonly now: () => number = () => Date.now(),
    private readonly extensions: ExtensionHost = new ExtensionHost(),
    private readonly store?: StateStore,
  ) {
    const raw = store?.get<unknown>("payment-service");
    if (raw) {
      try {
        this.restore(
          migrateState<PaymentServiceSnapshot>(
            raw,
            {
              merchants: [],
              payments: [],
              idempotency: [],
              internalStates: [],
              checkoutSessions: [],
            },
            this.now(),
          ).data,
        );
      } catch {
        store?.remove("payment-service");
      }
    }
  }

  registerMerchant(input: {
    name: string;
    settlementAccountId: string;
    webhookUrl?: string;
  }): Merchant {
    const name = input.name.trim();
    if (!name)
      throw new PaymentError("invalid_name", "Merchant name is required");
    if (!this.backend.getAccount(input.settlementAccountId)) {
      throw new PaymentError(
        "unknown_account",
        "Settlement account does not exist",
      );
    }
    if (input.webhookUrl && !/^https?:\/\//i.test(input.webhookUrl)) {
      throw new PaymentError(
        "invalid_webhook_url",
        "Webhook URL must use http or https",
      );
    }

    const merchant: Merchant = {
      merchantId: `mrc_${Random.id(10)}`,
      name,
      settlementAccountId: input.settlementAccountId,
      apiKey: `hp_test_${Random.id(24)}`,
      webhookUrl: input.webhookUrl?.trim(),
      webhookSecret: `whsec_test_${Random.id(24)}`,
      createdAt: this.now(),
    };
    this.merchants.set(merchant.merchantId, merchant);
    this.persist();
    this.extensions.emit({ name: "merchant.created", merchant });
    return { ...merchant };
  }

  getMerchant(merchantId: string): Merchant | undefined {
    const merchant = this.merchants.get(merchantId);
    return merchant ? { ...merchant } : undefined;
  }

  getMerchantByApiKey(apiKey: string): Merchant | undefined {
    for (const merchant of this.merchants.values()) {
      if (merchant.apiKey === apiKey) return { ...merchant };
    }
    return undefined;
  }

  getMerchants(): Merchant[] {
    return [...this.merchants.values()].map((merchant) => ({ ...merchant }));
  }

  rotateMerchantApiKey(merchantId: string): Merchant {
    const merchant = this.merchants.get(merchantId);
    if (!merchant) {
      throw new PaymentError("not_found", "Merchant not found", 404);
    }
    merchant.apiKey = `hp_test_${Random.id(24)}`;
    this.persist();
    return { ...merchant };
  }

  createPayment(input: {
    merchantId: string;
    orderId: string;
    amount: number;
    description: string;
    idempotencyKey?: string;
  }): Payment {
    const merchant = this.merchants.get(input.merchantId);
    if (!merchant)
      throw new PaymentError("unknown_merchant", "Merchant not found", 404);

    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
      throw new PaymentError(
        "invalid_amount",
        "Amount must be a positive integer in the smallest currency unit",
      );
    }
    const amount = roundMoney(input.amount);
    if (!input.orderId?.trim()) {
      throw new PaymentError("invalid_order", "Order ID is required");
    }
    const fingerprint = JSON.stringify({
      orderId: input.orderId.trim(),
      amount,
      description: input.description?.trim() || "HackPay payment",
    });
    if (input.idempotencyKey) {
      const key = `${input.merchantId}:${input.idempotencyKey}`;
      const existing = this.idempotency.get(key);
      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          throw new PaymentError(
            "idempotency_conflict",
            "Idempotency key was already used with different payment data",
            409,
          );
        }
        return this.getPaymentOrThrow(existing.paymentId);
      }
    }

    const timestamp = this.now();
    const payment: Payment = {
      paymentId: `pay_${Random.id(12)}`,
      merchantId: merchant.merchantId,
      orderId: input.orderId.trim(),
      amount,
      description: input.description?.trim() || "HackPay payment",
      status: "pending",
      createdAt: timestamp,
      updatedAt: timestamp,
      idempotencyKey: input.idempotencyKey,
    };
    this.payments.set(payment.paymentId, payment);
    this.internalStates.set(payment.paymentId, "PENDING");
    if (input.idempotencyKey) {
      this.idempotency.set(`${input.merchantId}:${input.idempotencyKey}`, {
        paymentId: payment.paymentId,
        fingerprint,
      });
    }
    this.persist();
    this.extensions.emit({
      name: "payment.created",
      payment: { ...payment },
      merchant,
    });
    return { ...payment };
  }

  createCheckoutSession(input: {
    merchantId: string;
    orderId: string;
    amount: number;
    description: string;
    returnUrl?: string;
    idempotencyKey?: string;
  }): CheckoutSession {
    const payment = this.createPayment(input);
    const existing = [...this.checkoutSessions.values()].find(
      (session) => session.paymentId === payment.paymentId,
    );
    if (existing) return { ...existing };

    const createdAt = this.now();
    const session: CheckoutSession = {
      sessionId: `cs_${Random.id(14)}`,
      paymentId: payment.paymentId,
      merchantId: payment.merchantId,
      orderId: payment.orderId,
      amount: payment.amount,
      description: payment.description,
      checkoutToken: `chk_${Random.id(28)}`,
      returnUrl: input.returnUrl?.trim(),
      status: "open",
      createdAt,
      expiresAt: createdAt + 15 * 60 * 1000,
    };
    this.checkoutSessions.set(session.sessionId, session);
    this.persist();
    this.extensions.emit({
      name: "checkout.created",
      payment,
      merchant: this.merchants.get(payment.merchantId),
      metadata: {
        sessionId: session.sessionId,
        returnUrl: session.returnUrl,
      },
    });
    return { ...session };
  }

  getCheckoutSession(sessionId: string): CheckoutSession | undefined {
    const session = this.checkoutSessions.get(sessionId);
    if (!session) return undefined;
    if (session.status === "open" && session.expiresAt <= this.now()) {
      session.status = "expired";
      this.persist();
    }
    return { ...session };
  }

  authorizeCheckoutSession(
    sessionId: string,
    checkoutToken: string,
    buyerAccountId: string,
  ): CheckoutSession {
    const session = this.getCheckoutOrThrow(sessionId);
    this.requireCheckoutToken(session, checkoutToken);
    if (session.status !== "open") {
      throw new PaymentError(
        "invalid_state",
        `Checkout session is ${session.status}`,
      );
    }

    this.confirmPayment(session.paymentId, buyerAccountId);
    session.status = "authorized";
    session.authorizedAt = this.now();
    this.persist();
    return { ...session };
  }

  captureCheckoutSession(sessionId: string, merchantId: string): Payment {
    const session = this.getCheckoutOrThrow(sessionId);
    if (session.merchantId !== merchantId) {
      throw new PaymentError(
        "forbidden",
        "Merchant does not own this checkout session",
        403,
      );
    }
    const payment = this.capturePayment(session.paymentId);
    session.status = "completed";
    session.completedAt = this.now();
    this.persist();
    return payment;
  }

  confirmPayment(paymentId: string, buyerAccountId: string): Payment {
    const payment = this.getPaymentOrThrow(paymentId);
    if (payment.status !== "pending") {
      throw new PaymentError("invalid_state", `Payment is ${payment.status}`);
    }
    if (!this.backend.getAccount(buyerAccountId)) {
      throw new PaymentError("unknown_account", "Buyer account does not exist");
    }

    this.transition(payment.paymentId, "AUTHORIZED");
    payment.buyerAccountId = buyerAccountId;
    payment.status = "authorized";
    payment.updatedAt = this.now();
    this.persist();
    this.extensions.emit({
      name: "payment.authorized",
      payment: { ...payment },
      merchant: this.merchants.get(payment.merchantId),
    });
    return { ...payment };
  }

  capturePayment(paymentId: string): Payment {
    const payment = this.getPaymentOrThrow(paymentId);
    if (payment.status !== "authorized") {
      if (payment.status === "paid") return { ...payment };
      throw new PaymentError("invalid_state", `Payment is ${payment.status}`);
    }
    if (!payment.buyerAccountId) {
      throw new PaymentError("missing_buyer", "Payment has no buyer account");
    }

    const merchant = this.merchants.get(payment.merchantId);
    if (!merchant)
      throw new PaymentError("unknown_merchant", "Merchant not found", 404);

    const decision = this.extensions.evaluateCapture({
      payment: { ...payment },
      merchant,
      buyerAccountId: payment.buyerAccountId,
      settlementAccountId: merchant.settlementAccountId,
    });
    if (decision.allowed === false) {
      throw new PaymentError(
        "blocked_by_extension",
        decision.reason ?? "Capture blocked by an extension",
        403,
      );
    }

    this.transition(payment.paymentId, "PROCESSING");
    payment.status = "processing";
    payment.updatedAt = this.now();
    payment.settlementAccountId =
      decision.settlementAccountId ?? merchant.settlementAccountId;
    this.extensions.emit({
      name: "payment.capture.started",
      payment: { ...payment },
      merchant,
    });
    let transfer;
    try {
      this.transition(payment.paymentId, "SETTLEMENT_PENDING");
      transfer = this.backend.transfer({
        fromAccountId: payment.buyerAccountId,
        toAccountId: payment.settlementAccountId,
        amount: payment.amount,
        description: `HackPay ${payment.paymentId}: ${payment.description}`,
        idempotencyKey: `capture:${payment.paymentId}`,
      });
    } catch (error) {
      this.transition(payment.paymentId, "AUTHORIZED");
      payment.status = "authorized";
      payment.updatedAt = this.now();
      this.persist();
      throw error;
    }
    this.transition(payment.paymentId, "SETTLED");
    payment.transferId = transfer.transferId;
    payment.status = "paid";
    payment.updatedAt = this.now();
    const session = this.findSessionByPayment(payment.paymentId);
    if (session) {
      session.status = "completed";
      session.completedAt = payment.updatedAt;
    }
    this.persist();
    this.extensions.emit({
      name: "payment.paid",
      payment: { ...payment },
      merchant,
    });
    return { ...payment };
  }

  refundPayment(paymentId: string): Payment {
    const payment = this.getPaymentOrThrow(paymentId);
    if (payment.status === "refunded") return { ...payment };
    if (payment.status !== "paid" || !payment.buyerAccountId) {
      throw new PaymentError(
        "invalid_state",
        "Only paid payments can be refunded",
      );
    }

    const merchant = this.merchants.get(payment.merchantId);
    if (!merchant)
      throw new PaymentError("unknown_merchant", "Merchant not found", 404);
    const transfer = this.backend.transfer({
      fromAccountId:
        payment.settlementAccountId ?? merchant.settlementAccountId,
      toAccountId: payment.buyerAccountId,
      amount: payment.amount,
      description: `HackPay refund ${payment.paymentId}`,
      idempotencyKey: `refund:${payment.paymentId}`,
    });
    this.transition(payment.paymentId, "REFUNDED");
    payment.refundTransferId = transfer.transferId;
    payment.status = "refunded";
    payment.updatedAt = this.now();
    this.persist();
    this.extensions.emit({
      name: "payment.refunded",
      payment: { ...payment },
      merchant,
    });
    return { ...payment };
  }

  getPayment(paymentId: string): Payment | undefined {
    const payment = this.payments.get(paymentId);
    return payment ? { ...payment } : undefined;
  }

  getPayments(): Payment[] {
    return [...this.payments.values()].map((payment) => ({ ...payment }));
  }

  getCheckoutSessions(): CheckoutSession[] {
    return [...this.checkoutSessions.values()].map((session) => ({
      ...session,
    }));
  }

  exportState(): PaymentServiceSnapshot {
    return {
      merchants: this.getMerchants(),
      payments: this.getPayments(),
      idempotency: [...this.idempotency.entries()].map(([key, value]) => ({
        key,
        value: { ...value },
      })),
      internalStates: [...this.internalStates.entries()].map(
        ([paymentId, state]) => ({ paymentId, state }),
      ),
      checkoutSessions: this.getCheckoutSessions(),
    };
  }

  getInternalState(paymentId: string): PaymentInternalState | undefined {
    return this.internalStates.get(paymentId);
  }

  private findSessionByPayment(paymentId: string): CheckoutSession | undefined {
    return [...this.checkoutSessions.values()].find(
      (session) => session.paymentId === paymentId,
    );
  }

  private getCheckoutOrThrow(sessionId: string): CheckoutSession {
    const session = this.getCheckoutSession(sessionId);
    if (!session) {
      throw new PaymentError("not_found", "Checkout session not found", 404);
    }
    return this.checkoutSessions.get(sessionId)!;
  }

  private requireCheckoutToken(
    session: CheckoutSession,
    checkoutToken: string,
  ): void {
    if (!checkoutToken || checkoutToken !== session.checkoutToken) {
      throw new PaymentError(
        "invalid_checkout_token",
        "Checkout token is invalid",
        401,
      );
    }
  }

  private getPaymentOrThrow(paymentId: string): Payment {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new PaymentError("not_found", "Payment not found", 404);
    return payment;
  }

  private transition(paymentId: string, to: PaymentInternalState): void {
    const from = this.internalStates.get(paymentId);
    if (!from) throw new PaymentError("not_found", "Payment not found", 404);
    try {
      assertPaymentTransition(from, to);
    } catch (error) {
      throw new PaymentError(
        "invalid_state",
        error instanceof Error ? error.message : "Invalid payment state",
      );
    }
    this.internalStates.set(paymentId, to);
  }

  private restore(snapshot: PaymentServiceSnapshot): void {
    for (const merchant of snapshot.merchants ?? [])
      if (merchant.merchantId && merchant.apiKey)
        this.merchants.set(merchant.merchantId, { ...merchant });
    for (const payment of snapshot.payments ?? [])
      if (payment.paymentId && this.merchants.has(payment.merchantId))
        this.payments.set(payment.paymentId, { ...payment });
    for (const entry of snapshot.idempotency ?? [])
      this.idempotency.set(entry.key, { ...entry.value });
    for (const entry of snapshot.internalStates ?? [])
      if (this.payments.has(entry.paymentId))
        this.internalStates.set(entry.paymentId, entry.state);
    for (const session of snapshot.checkoutSessions ?? [])
      if (session.sessionId && this.payments.has(session.paymentId))
        this.checkoutSessions.set(session.sessionId, { ...session });
  }

  private persist(): void {
    this.store?.set("payment-service", {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.exportState(),
    });
  }
}
