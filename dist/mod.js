"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __decorateClass = (decorators, target, key, kind) => {
  var result = kind > 1 ? void 0 : kind ? __getOwnPropDesc(target, key) : target;
  for (var i = decorators.length - 1, decorator; i >= 0; i--)
    if (decorator = decorators[i])
      result = (kind ? decorator(target, key, result) : decorator(result)) || result;
  if (kind && result) __defProp(target, key, result);
  return result;
};
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/index.ts
var index_exports = {};
__export(index_exports, {
  default: () => HackPayMod
});
module.exports = __toCommonJS(index_exports);
var import_hackhub_content_sdk = require("@hotbunny/hackhub-content-sdk");

// src/core/extensions.ts
function defineHackPayExtension(id, setup) {
  return { id, setup };
}
var ExtensionHost = class {
  constructor() {
    __publicField(this, "extensions", /* @__PURE__ */ new Map());
    __publicField(this, "listeners", /* @__PURE__ */ new Map());
    __publicField(this, "captureRules", /* @__PURE__ */ new Map());
  }
  register(extension) {
    if (this.extensions.has(extension.id)) {
      throw new Error(`Extension already registered: ${extension.id}`);
    }
    this.extensions.set(extension.id, extension);
    extension.setup({
      on: (eventName, handler) => this.on(eventName, handler),
      registerCaptureRule: (rule) => this.registerCaptureRule(extension.id, rule),
      security: {
        alert: (alert) => this.emit({ name: "security.alert", alert }),
        finding: (finding) => this.emit({ name: "attack.detected", attack: finding })
      }
    });
  }
  on(eventName, handler) {
    let handlers = this.listeners.get(eventName);
    if (!handlers) {
      handlers = /* @__PURE__ */ new Set();
      this.listeners.set(eventName, handlers);
    }
    handlers.add(handler);
    return () => handlers?.delete(handler);
  }
  emit(event) {
    for (const handler of this.listeners.get(event.name) ?? []) {
      handler(event);
    }
  }
  evaluateCapture(context) {
    let decision = {
      allowed: true,
      settlementAccountId: context.settlementAccountId
    };
    for (const rule of this.captureRules.values()) {
      const result = rule({
        ...context,
        settlementAccountId: decision.settlementAccountId
      });
      if (!result) continue;
      if (result.allowed === false) return { ...decision, ...result };
      decision = { ...decision, ...result };
    }
    return decision;
  }
  registerCaptureRule(extensionId, rule) {
    const key = `${extensionId}:${this.captureRules.size}`;
    this.captureRules.set(key, rule);
    return () => this.captureRules.delete(key);
  }
};

// src/core/random.ts
var alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
var Random = {
  id(length = 10) {
    let result = "";
    for (let index = 0; index < length; index += 1) {
      result += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return result;
  }
};

// src/core/ledger.ts
var DoubleEntryLedger = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "transactions", []);
  }
  post(input) {
    if (!input.reference.trim())
      throw new Error("Ledger reference is required");
    if (input.postings.length < 2) {
      throw new Error("A ledger transaction needs at least two postings");
    }
    let debits = 0;
    let credits = 0;
    for (const posting of input.postings) {
      if (!posting.accountId.trim() || !Number.isSafeInteger(posting.amount)) {
        throw new Error("Ledger postings require integer amounts and accounts");
      }
      if (posting.amount <= 0) {
        throw new Error("Ledger posting amount must be greater than zero");
      }
      if (posting.direction === "debit") debits += posting.amount;
      else credits += posting.amount;
    }
    if (debits !== credits) {
      throw new Error("Ledger transaction is not balanced");
    }
    const transaction = {
      transactionId: `ledger_${Random.id(14)}`,
      reference: input.reference,
      description: input.description,
      postings: input.postings.map((posting) => ({ ...posting })),
      createdAt: this.now()
    };
    this.transactions.push(transaction);
    return cloneTransaction(transaction);
  }
  getTransactions() {
    return this.transactions.map(cloneTransaction);
  }
  getTransactionByReference(reference) {
    const transaction = this.transactions.find(
      (candidate) => candidate.reference === reference
    );
    return transaction ? cloneTransaction(transaction) : void 0;
  }
};
function cloneTransaction(transaction) {
  return {
    ...transaction,
    postings: transaction.postings.map((posting) => ({ ...posting }))
  };
}

// src/core/offline-backend.ts
var OfflineBackend = class {
  constructor() {
    __publicField(this, "accounts", /* @__PURE__ */ new Map());
    __publicField(this, "transfers", /* @__PURE__ */ new Map());
    __publicField(this, "ledger", new DoubleEntryLedger());
  }
  createAccount(account) {
    if (this.accounts.has(account.accountId)) {
      throw new Error(`Account already exists: ${account.accountId}`);
    }
    if (!Number.isSafeInteger(account.balance) || account.balance < 0) {
      throw new Error(
        "Account balance must be a non-negative integer in the smallest currency unit"
      );
    }
    this.accounts.set(account.accountId, { ...account });
  }
  getAccount(accountId) {
    const account = this.accounts.get(accountId);
    return account ? { ...account } : void 0;
  }
  transfer(input) {
    if (input.idempotencyKey) {
      const existing = this.transfers.get(input.idempotencyKey);
      if (existing) return { ...existing };
    }
    const amount = roundMoney(input.amount);
    if (amount <= 0)
      throw new Error("Transfer amount must be greater than zero");
    if (input.fromAccountId === input.toAccountId) {
      throw new Error("Source and destination accounts must differ");
    }
    const from = this.accounts.get(input.fromAccountId);
    const to = this.accounts.get(input.toAccountId);
    if (!from || !to) throw new Error("Unknown source or destination account");
    if (from.balance < amount) throw new Error("Insufficient funds");
    this.ledger.post({
      reference: input.idempotencyKey ?? `transfer:${receiptId(input)}`,
      description: input.description,
      postings: [
        { accountId: from.accountId, direction: "debit", amount },
        { accountId: to.accountId, direction: "credit", amount }
      ]
    });
    from.balance = roundMoney(from.balance - amount);
    to.balance = roundMoney(to.balance + amount);
    const receipt = {
      transferId: `tr_${Random.id(12)}`,
      fromAccountId: from.accountId,
      toAccountId: to.accountId,
      amount,
      description: input.description,
      createdAt: Date.now()
    };
    if (input.idempotencyKey) this.transfers.set(input.idempotencyKey, receipt);
    return { ...receipt };
  }
  getLedgerTransactions() {
    return this.ledger.getTransactions();
  }
};
function roundMoney(value) {
  if (!Number.isSafeInteger(value)) {
    throw new Error("Money must be an integer in the smallest currency unit");
  }
  return value;
}
function receiptId(input) {
  return `${input.fromAccountId}:${input.toAccountId}:${input.amount}`;
}

// src/core/payment-state-machine.ts
var transitions = {
  CREATED: ["PENDING", "CANCELLED"],
  PENDING: ["REQUIRES_AUTHORIZATION", "AUTHORIZED", "EXPIRED", "CANCELLED"],
  REQUIRES_AUTHORIZATION: ["AUTHORIZED", "FAILED", "EXPIRED", "CANCELLED"],
  AUTHORIZED: ["PROCESSING", "EXPIRED", "CANCELLED", "QUARANTINED"],
  PROCESSING: ["SETTLEMENT_PENDING", "AUTHORIZED", "FAILED", "QUARANTINED"],
  SETTLEMENT_PENDING: ["SETTLED", "AUTHORIZED", "FAILED", "QUARANTINED"],
  SETTLED: ["PARTIALLY_REFUNDED", "REFUNDED", "DISPUTED", "CHARGEBACK"],
  PARTIALLY_REFUNDED: [
    "PARTIALLY_REFUNDED",
    "REFUNDED",
    "DISPUTED",
    "CHARGEBACK"
  ],
  REFUNDED: ["DISPUTED", "CHARGEBACK"],
  DISPUTED: ["CHARGEBACK", "SETTLED", "REFUNDED"],
  CHARGEBACK: [],
  EXPIRED: [],
  CANCELLED: [],
  FAILED: ["PENDING", "REQUIRES_AUTHORIZATION", "CANCELLED"],
  QUARANTINED: ["AUTHORIZED", "PROCESSING", "CANCELLED", "FAILED"]
};
function assertPaymentTransition(from, to) {
  if (!transitions[from].includes(to)) {
    throw new Error(`Invalid payment state transition: ${from} -> ${to}`);
  }
}

// src/core/payment-service.ts
var PaymentError = class extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
    this.name = "PaymentError";
  }
};
var PaymentService = class {
  constructor(backend, now = () => Date.now(), extensions = new ExtensionHost()) {
    this.backend = backend;
    this.now = now;
    this.extensions = extensions;
    __publicField(this, "merchants", /* @__PURE__ */ new Map());
    __publicField(this, "payments", /* @__PURE__ */ new Map());
    __publicField(this, "idempotency", /* @__PURE__ */ new Map());
    __publicField(this, "internalStates", /* @__PURE__ */ new Map());
    __publicField(this, "checkoutSessions", /* @__PURE__ */ new Map());
  }
  registerMerchant(input) {
    const name = input.name.trim();
    if (!name)
      throw new PaymentError("invalid_name", "Merchant name is required");
    if (!this.backend.getAccount(input.settlementAccountId)) {
      throw new PaymentError(
        "unknown_account",
        "Settlement account does not exist"
      );
    }
    if (input.webhookUrl && !/^https?:\/\//i.test(input.webhookUrl)) {
      throw new PaymentError(
        "invalid_webhook_url",
        "Webhook URL must use http or https"
      );
    }
    const merchant = {
      merchantId: `mrc_${Random.id(10)}`,
      name,
      settlementAccountId: input.settlementAccountId,
      apiKey: `hp_test_${Random.id(24)}`,
      webhookUrl: input.webhookUrl?.trim(),
      webhookSecret: `whsec_test_${Random.id(24)}`,
      createdAt: this.now()
    };
    this.merchants.set(merchant.merchantId, merchant);
    this.extensions.emit({ name: "merchant.created", merchant });
    return { ...merchant };
  }
  getMerchant(merchantId) {
    const merchant = this.merchants.get(merchantId);
    return merchant ? { ...merchant } : void 0;
  }
  getMerchantByApiKey(apiKey) {
    for (const merchant of this.merchants.values()) {
      if (merchant.apiKey === apiKey) return { ...merchant };
    }
    return void 0;
  }
  createPayment(input) {
    const merchant = this.merchants.get(input.merchantId);
    if (!merchant)
      throw new PaymentError("unknown_merchant", "Merchant not found", 404);
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
      throw new PaymentError(
        "invalid_amount",
        "Amount must be a positive integer in the smallest currency unit"
      );
    }
    const amount = roundMoney(input.amount);
    if (!input.orderId?.trim()) {
      throw new PaymentError("invalid_order", "Order ID is required");
    }
    const fingerprint = JSON.stringify({
      orderId: input.orderId.trim(),
      amount,
      description: input.description?.trim() || "HackPay payment"
    });
    if (input.idempotencyKey) {
      const key = `${input.merchantId}:${input.idempotencyKey}`;
      const existing = this.idempotency.get(key);
      if (existing) {
        if (existing.fingerprint !== fingerprint) {
          throw new PaymentError(
            "idempotency_conflict",
            "Idempotency key was already used with different payment data",
            409
          );
        }
        return this.getPaymentOrThrow(existing.paymentId);
      }
    }
    const timestamp = this.now();
    const payment = {
      paymentId: `pay_${Random.id(12)}`,
      merchantId: merchant.merchantId,
      orderId: input.orderId.trim(),
      amount,
      description: input.description?.trim() || "HackPay payment",
      status: "pending",
      createdAt: timestamp,
      updatedAt: timestamp,
      idempotencyKey: input.idempotencyKey
    };
    this.payments.set(payment.paymentId, payment);
    this.internalStates.set(payment.paymentId, "PENDING");
    if (input.idempotencyKey) {
      this.idempotency.set(`${input.merchantId}:${input.idempotencyKey}`, {
        paymentId: payment.paymentId,
        fingerprint
      });
    }
    this.extensions.emit({
      name: "payment.created",
      payment: { ...payment },
      merchant
    });
    return { ...payment };
  }
  createCheckoutSession(input) {
    const payment = this.createPayment(input);
    const existing = [...this.checkoutSessions.values()].find(
      (session2) => session2.paymentId === payment.paymentId
    );
    if (existing) return { ...existing };
    const createdAt = this.now();
    const session = {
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
      expiresAt: createdAt + 15 * 60 * 1e3
    };
    this.checkoutSessions.set(session.sessionId, session);
    this.extensions.emit({
      name: "checkout.created",
      payment,
      merchant: this.merchants.get(payment.merchantId),
      metadata: {
        sessionId: session.sessionId,
        returnUrl: session.returnUrl
      }
    });
    return { ...session };
  }
  getCheckoutSession(sessionId) {
    const session = this.checkoutSessions.get(sessionId);
    if (!session) return void 0;
    if (session.status === "open" && session.expiresAt <= this.now()) {
      session.status = "expired";
    }
    return { ...session };
  }
  authorizeCheckoutSession(sessionId, checkoutToken, buyerAccountId) {
    const session = this.getCheckoutOrThrow(sessionId);
    this.requireCheckoutToken(session, checkoutToken);
    if (session.status !== "open") {
      throw new PaymentError(
        "invalid_state",
        `Checkout session is ${session.status}`
      );
    }
    this.confirmPayment(session.paymentId, buyerAccountId);
    session.status = "authorized";
    session.authorizedAt = this.now();
    return { ...session };
  }
  captureCheckoutSession(sessionId, merchantId) {
    const session = this.getCheckoutOrThrow(sessionId);
    if (session.merchantId !== merchantId) {
      throw new PaymentError(
        "forbidden",
        "Merchant does not own this checkout session",
        403
      );
    }
    const payment = this.capturePayment(session.paymentId);
    session.status = "completed";
    session.completedAt = this.now();
    return payment;
  }
  confirmPayment(paymentId, buyerAccountId) {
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
    this.extensions.emit({
      name: "payment.authorized",
      payment: { ...payment },
      merchant: this.merchants.get(payment.merchantId)
    });
    return { ...payment };
  }
  capturePayment(paymentId) {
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
      settlementAccountId: merchant.settlementAccountId
    });
    if (decision.allowed === false) {
      throw new PaymentError(
        "blocked_by_extension",
        decision.reason ?? "Capture blocked by an extension",
        403
      );
    }
    this.transition(payment.paymentId, "PROCESSING");
    payment.status = "processing";
    payment.updatedAt = this.now();
    payment.settlementAccountId = decision.settlementAccountId ?? merchant.settlementAccountId;
    this.extensions.emit({
      name: "payment.capture.started",
      payment: { ...payment },
      merchant
    });
    let transfer;
    try {
      this.transition(payment.paymentId, "SETTLEMENT_PENDING");
      transfer = this.backend.transfer({
        fromAccountId: payment.buyerAccountId,
        toAccountId: payment.settlementAccountId,
        amount: payment.amount,
        description: `HackPay ${payment.paymentId}: ${payment.description}`,
        idempotencyKey: `capture:${payment.paymentId}`
      });
    } catch (error) {
      this.transition(payment.paymentId, "AUTHORIZED");
      payment.status = "authorized";
      payment.updatedAt = this.now();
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
    this.extensions.emit({
      name: "payment.paid",
      payment: { ...payment },
      merchant
    });
    return { ...payment };
  }
  refundPayment(paymentId) {
    const payment = this.getPaymentOrThrow(paymentId);
    if (payment.status === "refunded") return { ...payment };
    if (payment.status !== "paid" || !payment.buyerAccountId) {
      throw new PaymentError(
        "invalid_state",
        "Only paid payments can be refunded"
      );
    }
    const merchant = this.merchants.get(payment.merchantId);
    if (!merchant)
      throw new PaymentError("unknown_merchant", "Merchant not found", 404);
    const transfer = this.backend.transfer({
      fromAccountId: payment.settlementAccountId ?? merchant.settlementAccountId,
      toAccountId: payment.buyerAccountId,
      amount: payment.amount,
      description: `HackPay refund ${payment.paymentId}`,
      idempotencyKey: `refund:${payment.paymentId}`
    });
    this.transition(payment.paymentId, "REFUNDED");
    payment.refundTransferId = transfer.transferId;
    payment.status = "refunded";
    payment.updatedAt = this.now();
    this.extensions.emit({
      name: "payment.refunded",
      payment: { ...payment },
      merchant
    });
    return { ...payment };
  }
  getPayment(paymentId) {
    const payment = this.payments.get(paymentId);
    return payment ? { ...payment } : void 0;
  }
  getCheckoutSessions() {
    return [...this.checkoutSessions.values()].map((session) => ({
      ...session
    }));
  }
  getInternalState(paymentId) {
    return this.internalStates.get(paymentId);
  }
  findSessionByPayment(paymentId) {
    return [...this.checkoutSessions.values()].find(
      (session) => session.paymentId === paymentId
    );
  }
  getCheckoutOrThrow(sessionId) {
    const session = this.getCheckoutSession(sessionId);
    if (!session) {
      throw new PaymentError("not_found", "Checkout session not found", 404);
    }
    return this.checkoutSessions.get(sessionId);
  }
  requireCheckoutToken(session, checkoutToken) {
    if (!checkoutToken || checkoutToken !== session.checkoutToken) {
      throw new PaymentError(
        "invalid_checkout_token",
        "Checkout token is invalid",
        401
      );
    }
  }
  getPaymentOrThrow(paymentId) {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new PaymentError("not_found", "Payment not found", 404);
    return payment;
  }
  transition(paymentId, to) {
    const from = this.internalStates.get(paymentId);
    if (!from) throw new PaymentError("not_found", "Payment not found", 404);
    try {
      assertPaymentTransition(from, to);
    } catch (error) {
      throw new PaymentError(
        "invalid_state",
        error instanceof Error ? error.message : "Invalid payment state"
      );
    }
    this.internalStates.set(paymentId, to);
  }
};

// src/core/service-mesh.ts
var ServiceUnavailableError = class extends Error {
  constructor(serviceId, message, reason) {
    super(message);
    this.serviceId = serviceId;
    this.reason = reason;
    this.name = "ServiceUnavailableError";
  }
};
var ServiceMesh = class {
  constructor(client, now = () => Date.now(), serviceTokens = /* @__PURE__ */ new Map()) {
    this.client = client;
    this.now = now;
    this.serviceTokens = serviceTokens;
    __publicField(this, "definitions", /* @__PURE__ */ new Map());
    __publicField(this, "statuses", /* @__PURE__ */ new Map());
    __publicField(this, "active", /* @__PURE__ */ new Map());
    __publicField(this, "queued", /* @__PURE__ */ new Map());
    __publicField(this, "waiters", /* @__PURE__ */ new Map());
    __publicField(this, "exchanges", []);
    __publicField(this, "maxExchanges", 250);
  }
  register(definition) {
    if (this.definitions.has(definition.serviceId)) {
      throw new Error(`Service already registered: ${definition.serviceId}`);
    }
    if (definition.capacity < 1 || definition.queueLimit < 0) {
      throw new Error(`Invalid capacity for service: ${definition.serviceId}`);
    }
    this.definitions.set(definition.serviceId, {
      ...definition,
      dependencies: [...definition.dependencies],
      allowedCallers: [...definition.allowedCallers]
    });
    this.statuses.set(definition.serviceId, "online");
    this.active.set(definition.serviceId, 0);
    this.queued.set(definition.serviceId, 0);
    this.waiters.set(definition.serviceId, []);
  }
  setStatus(serviceId, status) {
    this.requireDefinition(serviceId);
    this.statuses.set(serviceId, status);
  }
  getStatus(serviceId) {
    this.requireDefinition(serviceId);
    return this.statuses.get(serviceId);
  }
  async request(input) {
    const target = this.requireDefinition(input.target);
    const source = this.requireDefinition(input.source);
    const correlationId = input.correlationId ?? `corr_${Random.id(14)}`;
    this.assertReachable(source, target);
    const status = this.statuses.get(target.serviceId);
    if (status === "offline" || status === "maintenance") {
      throw new ServiceUnavailableError(
        target.serviceId,
        `Service ${target.serviceId} is ${status}`,
        "offline"
      );
    }
    await this.acquire(target, source.serviceId, input.path, correlationId);
    try {
      let lastError;
      for (let attempt = 1; attempt <= target.retryLimit + 1; attempt += 1) {
        try {
          const response = await withTimeout(
            this.client.fetch(`https://${target.hostname}${input.path}`, {
              method: input.method ?? "POST",
              origin: "server",
              headers: {
                "content-type": "application/json",
                "x-hackpay-correlation-id": correlationId,
                "x-hackpay-source": source.serviceId,
                "x-hackpay-target": target.serviceId,
                ...this.serviceTokens.has(target.serviceId) ? {
                  "x-hackpay-service-token": this.serviceTokens.get(
                    target.serviceId
                  )
                } : {}
              },
              body: JSON.stringify(input.payload ?? {})
            }),
            target.timeoutMs
          );
          this.record({
            correlationId,
            source: source.serviceId,
            target: target.serviceId,
            path: input.path,
            attempt,
            status: response.status,
            at: this.now()
          });
          if (response.status >= 400) {
            lastError = new ServiceUnavailableError(
              target.serviceId,
              `Service ${target.serviceId} returned ${response.status}`,
              "http_error"
            );
            if (response.status >= 500) continue;
            break;
          }
          return { correlationId, ...response };
        } catch (error) {
          lastError = error instanceof ServiceUnavailableError ? error : new ServiceUnavailableError(
            target.serviceId,
            `Service ${target.serviceId} request timed out`,
            "timeout"
          );
          this.record({
            correlationId,
            source: source.serviceId,
            target: target.serviceId,
            path: input.path,
            attempt,
            status: "timeout",
            at: this.now()
          });
        }
      }
      throw lastError ?? new ServiceUnavailableError(
        target.serviceId,
        "Service request failed",
        "unknown"
      );
    } finally {
      this.release(target.serviceId);
    }
  }
  getTopology() {
    return [...this.definitions.values()].map((definition) => ({
      ...definition,
      dependencies: [...definition.dependencies],
      allowedCallers: [...definition.allowedCallers],
      status: this.statuses.get(definition.serviceId),
      active: this.active.get(definition.serviceId),
      queued: this.queued.get(definition.serviceId)
    }));
  }
  getExchanges() {
    return this.exchanges.map((exchange) => ({ ...exchange }));
  }
  clearExchanges() {
    this.exchanges.length = 0;
  }
  assertReachable(source, target) {
    if (target.allowedCallers.length && !target.allowedCallers.includes(source.serviceId)) {
      throw new ServiceUnavailableError(
        target.serviceId,
        `${source.serviceId} is not an allowed dependency of ${target.serviceId}`,
        "rejected"
      );
    }
  }
  requireDefinition(serviceId) {
    const definition = this.definitions.get(serviceId);
    if (!definition) throw new Error(`Unknown service: ${serviceId}`);
    return definition;
  }
  async acquire(target, source, path, correlationId) {
    const current = this.active.get(target.serviceId);
    if (current < target.capacity) {
      this.active.set(target.serviceId, current + 1);
      return;
    }
    const waiting = this.queued.get(target.serviceId);
    if (waiting >= target.queueLimit) {
      this.record({
        correlationId,
        source,
        target: target.serviceId,
        path,
        attempt: 0,
        status: "rejected",
        at: this.now()
      });
      throw new ServiceUnavailableError(
        target.serviceId,
        `Service ${target.serviceId} queue is full`,
        "capacity"
      );
    }
    this.queued.set(target.serviceId, waiting + 1);
    await new Promise((resolve) => {
      this.waiters.get(target.serviceId).push(resolve);
    });
  }
  release(serviceId) {
    this.active.set(serviceId, Math.max(0, this.active.get(serviceId) - 1));
    const waiter = this.waiters.get(serviceId).shift();
    if (!waiter) return;
    this.queued.set(serviceId, Math.max(0, this.queued.get(serviceId) - 1));
    this.active.set(serviceId, this.active.get(serviceId) + 1);
    waiter();
  }
  record(exchange) {
    this.exchanges.push(exchange);
    if (this.exchanges.length > this.maxExchanges) this.exchanges.shift();
  }
};
async function withTimeout(promise, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(
            new ServiceUnavailableError(
              "unknown",
              "Request timed out",
              "timeout"
            )
          ),
          timeoutMs
        );
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// src/core/http-api.ts
var HackPayApi = class {
  constructor(service2, adminKey, monitor, scenarios, mesh) {
    this.service = service2;
    this.adminKey = adminKey;
    this.monitor = monitor;
    this.scenarios = scenarios;
    this.mesh = mesh;
  }
  async handle(request) {
    try {
      const { path, query } = parsePath(request.path);
      const body = parseBody(request.body);
      if (request.method === "GET" && path === "/v1/health") {
        return this.ok({
          service: "hackpay",
          status: "online",
          backend: "offline",
          monitor: this.monitor ? "ready" : "disabled",
          network: this.mesh ? "native-simulated" : "not-configured"
        });
      }
      if (request.method === "GET" && path === "/v1/monitor/status") {
        this.requireAdmin(request);
        return this.ok({ success: true, monitor: this.monitor?.getStatus() });
      }
      if (request.method === "GET" && path === "/v1/monitor/events") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          events: this.monitor?.getEvents() ?? []
        });
      }
      if (request.method === "GET" && path === "/v1/monitor/alerts") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          alerts: this.monitor?.getAlerts() ?? []
        });
      }
      if (request.method === "GET" && path === "/v1/monitor/scenarios") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          scenarios: this.scenarios?.getAll() ?? []
        });
      }
      if (request.method === "GET" && path === "/v1/monitor/topology") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          services: this.mesh?.getTopology() ?? []
        });
      }
      if (request.method === "GET" && path === "/v1/monitor/exchanges") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          exchanges: this.mesh?.getExchanges() ?? []
        });
      }
      if (request.method === "POST" && path === "/v1/merchants") {
        this.requireAdmin(request);
        const merchant = this.service.registerMerchant({
          name: stringField(body, "name"),
          settlementAccountId: stringField(body, "settlement_account_id"),
          webhookUrl: stringField(body, "webhook_url", false)
        });
        return {
          status: 201,
          body: { success: true, merchant: publicMerchant(merchant) }
        };
      }
      if (request.method === "POST" && path === "/v1/checkout/sessions") {
        const merchant = this.requireMerchant(request);
        await this.runServiceFlow("checkout.create", ["auth", "risk"], body);
        const session = this.service.createCheckoutSession({
          merchantId: merchant.merchantId,
          orderId: stringField(body, "order_id"),
          amount: numberField(body, "amount"),
          description: stringField(body, "description", false),
          returnUrl: stringField(body, "return_url", false),
          idempotencyKey: header(request, "idempotency-key")
        });
        return {
          status: 201,
          body: { success: true, checkout: publicCheckout(session) }
        };
      }
      const checkoutMatch = match(path, /^\/v1\/checkout\/sessions\/([^/]+)$/);
      if (checkoutMatch && request.method === "GET") {
        const session = this.service.getCheckoutSession(checkoutMatch[0]);
        if (!session)
          throw new PaymentError(
            "not_found",
            "Checkout session not found",
            404
          );
        this.requireCheckoutToken(request, session, query.checkout_token);
        return this.ok({
          success: true,
          checkout: publicCheckout(session, true)
        });
      }
      const checkoutAction = match(
        path,
        /^\/v1\/checkout\/sessions\/([^/]+)\/(confirm|capture)$/
      );
      if (checkoutAction && request.method === "POST") {
        const [sessionId, operation] = checkoutAction;
        const session = this.service.getCheckoutSession(sessionId);
        if (!session)
          throw new PaymentError(
            "not_found",
            "Checkout session not found",
            404
          );
        if (operation === "confirm") {
          this.requireCheckoutToken(request, session, query.checkout_token);
          await this.runServiceFlow("payment.authorize", ["auth"], body);
          const checkout = this.service.authorizeCheckoutSession(
            sessionId,
            header(request, "x-checkout-token") ?? query.checkout_token ?? "",
            stringField(body, "buyer_account_id")
          );
          return this.ok({
            success: true,
            checkout: publicCheckout(checkout)
          });
        }
        const merchant = this.requireMerchant(request);
        this.requirePaymentOwner(session.merchantId, merchant.merchantId);
        await this.runServiceFlow("payment.capture", ["ledger", "settlement"], {
          checkout_id: sessionId
        });
        const payment = this.service.captureCheckoutSession(
          sessionId,
          merchant.merchantId
        );
        return this.ok({ success: true, payment });
      }
      if (request.method === "POST" && path === "/v1/payments") {
        const merchant = this.requireMerchant(request);
        await this.runServiceFlow("payment.create", ["auth", "risk"], body);
        const payment = this.service.createPayment({
          merchantId: merchant.merchantId,
          orderId: stringField(body, "order_id"),
          amount: numberField(body, "amount"),
          description: stringField(body, "description", false),
          idempotencyKey: header(request, "idempotency-key")
        });
        return { status: 201, body: { success: true, payment } };
      }
      const paymentMatch = match(path, /^\/v1\/payments\/([^/]+)$/);
      if (paymentMatch && request.method === "GET") {
        const merchant = this.requireMerchant(request);
        const payment = this.service.getPayment(paymentMatch[0]);
        if (!payment)
          throw new PaymentError("not_found", "Payment not found", 404);
        this.requirePaymentOwner(payment.merchantId, merchant.merchantId);
        return this.ok({ success: true, payment });
      }
      const action = match(
        path,
        /^\/v1\/payments\/([^/]+)\/(confirm|capture|refund)$/
      );
      if (action && request.method === "POST") {
        const merchant = this.requireMerchant(request);
        const [id, operation] = action;
        const existing = this.service.getPayment(id);
        if (!existing)
          throw new PaymentError("not_found", "Payment not found", 404);
        this.requirePaymentOwner(existing.merchantId, merchant.merchantId);
        let payment;
        if (operation === "confirm") {
          await this.runServiceFlow("payment.authorize", ["auth"], body);
          payment = this.service.confirmPayment(
            id,
            stringField(body, "buyer_account_id")
          );
        } else if (operation === "capture") {
          await this.runServiceFlow(
            "payment.capture",
            ["ledger", "settlement"],
            {
              payment_id: id
            }
          );
          payment = this.service.capturePayment(id);
        } else {
          await this.runServiceFlow(
            "payment.refund",
            ["ledger", "settlement"],
            {
              payment_id: id
            }
          );
          payment = this.service.refundPayment(id);
        }
        return this.ok({ success: true, payment });
      }
      return this.error(404, "not_found", "Endpoint not found");
    } catch (error) {
      if (error instanceof PaymentError) {
        return this.error(error.status, error.code, error.message);
      }
      const message = error instanceof Error ? error.message : "Unexpected error";
      return this.error(500, "internal_error", message);
    }
  }
  requireAdmin(request) {
    if (header(request, "x-admin-key") !== this.adminKey) {
      throw new PaymentError(
        "unauthorized",
        "Admin authentication required",
        401
      );
    }
  }
  requireMerchant(request) {
    const apiKey = header(request, "x-api-key") ?? bearerToken(request);
    const merchant = apiKey ? this.service.getMerchantByApiKey(apiKey) : void 0;
    if (!merchant)
      throw new PaymentError(
        "unauthorized",
        "Merchant authentication required",
        401
      );
    return merchant;
  }
  requirePaymentOwner(paymentMerchantId, authenticatedMerchantId) {
    if (paymentMerchantId !== authenticatedMerchantId) {
      throw new PaymentError(
        "forbidden",
        "Merchant does not own this payment",
        403
      );
    }
  }
  requireCheckoutToken(request, session, queryToken) {
    const token = header(request, "x-checkout-token") ?? queryToken;
    if (!token || token !== session.checkoutToken) {
      throw new PaymentError(
        "invalid_checkout_token",
        "Checkout token is invalid",
        401
      );
    }
  }
  async runServiceFlow(operation, targets, payload) {
    if (!this.mesh) return;
    const correlationId = `corr_${Math.random().toString(36).slice(2, 14)}`;
    try {
      for (const target of targets) {
        await this.mesh.request({
          source: "gateway",
          target,
          path: `/internal/${operation}`,
          payload: { operation, ...payload },
          correlationId
        });
      }
    } catch (error) {
      const message = error instanceof ServiceUnavailableError ? error.message : "Internal payment service unavailable";
      throw new PaymentError("service_unavailable", message, 503);
    }
  }
  ok(body) {
    return { status: 200, body };
  }
  error(status, code, message) {
    return { status, body: { success: false, error: { code, message } } };
  }
};
function parsePath(path) {
  const [rawPath, rawQuery = ""] = path.split("?", 2);
  const query = {};
  for (const pair of rawQuery.split("&")) {
    if (!pair) continue;
    const [key, value = ""] = pair.split("=", 2);
    query[decodeURIComponent(key)] = decodeURIComponent(value);
  }
  return {
    path: rawPath.length > 1 ? rawPath.replace(/\/$/, "") : rawPath,
    query
  };
}
function parseBody(raw) {
  if (!raw?.trim()) return {};
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("JSON body must be an object");
    }
    return value;
  } catch {
    throw new PaymentError("invalid_json", "Request body must be valid JSON");
  }
}
function stringField(body, key, required = true) {
  const value = body[key];
  if (value !== void 0 && typeof value !== "string" || required && (typeof value !== "string" || !value.trim())) {
    throw new PaymentError("invalid_request", `${key} must be a string`);
  }
  return value;
}
function numberField(body, key) {
  const value = body[key];
  if (typeof value !== "number")
    throw new PaymentError("invalid_request", `${key} must be a number`);
  return value;
}
function header(request, name) {
  const headers = request.headers ?? {};
  const key = Object.keys(headers).find(
    (candidate) => candidate.toLowerCase() === name
  );
  return key ? headers[key] : void 0;
}
function bearerToken(request) {
  const authorization = header(request, "authorization");
  return authorization?.startsWith("Bearer ") ? authorization.slice(7) : void 0;
}
function match(path, expression) {
  const result = expression.exec(path);
  return result ? result.slice(1) : void 0;
}
function publicMerchant(merchant) {
  return {
    merchant_id: merchant.merchantId,
    name: merchant.name,
    api_key: merchant.apiKey,
    created_at: merchant.createdAt
  };
}
function publicCheckout(session, includeToken = true) {
  return {
    checkout_id: session.sessionId,
    payment_id: session.paymentId,
    merchant_id: session.merchantId,
    order_id: session.orderId,
    amount: session.amount,
    description: session.description,
    status: session.status,
    return_url: session.returnUrl,
    checkout_url: `https://hackpay.test/v1/checkout/sessions/${session.sessionId}${includeToken ? `?checkout_token=${encodeURIComponent(session.checkoutToken)}` : ""}`,
    checkout_token: includeToken ? session.checkoutToken : void 0,
    created_at: session.createdAt,
    expires_at: session.expiresAt,
    authorized_at: session.authorizedAt,
    completed_at: session.completedAt
  };
}

// src/core/security-monitor.ts
var SecurityMonitor = class {
  constructor(extensions) {
    this.extensions = extensions;
    __publicField(this, "events", []);
    __publicField(this, "alerts", []);
    __publicField(this, "maxEntries", 250);
  }
  record(kind, summary, data) {
    const event = {
      id: `audit_${Random.id(12)}`,
      kind,
      summary,
      at: Date.now(),
      data: safeData(data)
    };
    this.events.push(event);
    this.trim(this.events);
    return { ...event };
  }
  alert(alert) {
    this.alerts.push({
      ...alert,
      metadata: safeData(alert.metadata)
    });
    this.trim(this.alerts);
    this.extensions.emit({ name: "security.alert", alert });
  }
  finding(finding) {
    this.extensions.emit({ name: "attack.detected", attack: finding });
  }
  observeHttpRequest(request) {
    this.record("http.request", "HTTP request observed", request);
  }
  observeHttpResponse(transaction) {
    this.record("http.response", "HTTP response observed", transaction);
    if (isEdited(transaction)) {
      this.alert({
        code: "http_response_edited",
        message: "A payment HTTP response was edited before completion",
        severity: "high"
      });
    }
  }
  observeHttpIntercepted(request) {
    this.record(
      "http.intercepted",
      "HTTP request intercepted by a proxy",
      request
    );
    this.alert({
      code: "http_request_intercepted",
      message: "A payment HTTP request was intercepted",
      severity: "high"
    });
  }
  observeNetworkPacket(packet) {
    this.record("network.packet", "Network packet transfer observed", packet);
  }
  observeDatabaseConnected(connection) {
    this.record(
      "database.connected",
      "Database connection observed",
      connection
    );
  }
  observeDatabaseChanged(change) {
    this.record("database.changed", "Database content changed", change);
    this.alert({
      code: "database_changed",
      message: "Payment infrastructure database data changed",
      severity: "medium"
    });
  }
  observeBankTransfer(transfer) {
    this.record("bank.transfer", "Bank transfer observed", transfer);
  }
  observeWiresharkStarted(data) {
    this.record("wireshark.started", "Wireshark capture started", data);
    this.alert({
      code: "wireshark_capture_started",
      message: "A player started packet capture near the payment infrastructure",
      severity: "medium"
    });
  }
  observeWiresharkStopped(data) {
    this.record("wireshark.stopped", "Wireshark capture stopped", data);
  }
  getEvents() {
    return this.events.map((event) => ({ ...event }));
  }
  getAlerts() {
    return this.alerts.map((alert) => ({ ...alert }));
  }
  getStatus() {
    return {
      eventCount: this.events.length,
      alertCount: this.alerts.length,
      monitoredSources: [
        "HTTP",
        "NetworkPacketTransfer",
        "Database",
        "Bank",
        "Wireshark"
      ]
    };
  }
  clear() {
    this.events.length = 0;
    this.alerts.length = 0;
  }
  trim(items) {
    if (items.length > this.maxEntries) {
      items.splice(0, items.length - this.maxEntries);
    }
  }
};
function isEdited(value) {
  return Boolean(
    value && typeof value === "object" && "edited" in value && value.edited
  );
}
function safeData(value) {
  if (value === void 0) return void 0;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

// src/core/scenario-engine.ts
var SCENARIOS = [
  {
    kind: "replay",
    title: "Duplicate checkout attempt",
    clue: "An earlier payment request may be sent again with a fresh timestamp.",
    difficulty: "medium",
    zone: "PUBLIC_EDGE",
    prerequisites: ["observe_http_request", "obtain_idempotency_key"],
    consequences: [
      "duplicate_request_recorded",
      "payment_remains_single_settlement"
    ]
  },
  {
    kind: "amount_tampering",
    title: "Changed amount in transit",
    clue: "The displayed total and the signed order total may no longer match.",
    difficulty: "high",
    zone: "APPLICATION",
    prerequisites: ["observe_checkout", "compare_order_and_payment"],
    consequences: ["payment_quarantined", "merchant_review_required"]
  },
  {
    kind: "fake_webhook",
    title: "Forged merchant callback",
    clue: "A shop may receive a payment callback without a valid signature.",
    difficulty: "high",
    zone: "DMZ",
    prerequisites: ["discover_webhook_endpoint", "obtain_old_callback"],
    consequences: ["webhook_rejected", "merchant_security_alert"]
  },
  {
    kind: "http_interception",
    title: "Checkout traffic interception",
    clue: "A proxy is holding a payment request before it reaches HackPay.",
    difficulty: "medium",
    zone: "PUBLIC_EDGE",
    prerequisites: ["reach_player_proxy", "observe_http_request"],
    consequences: ["request_delayed", "integrity_check_required"]
  },
  {
    kind: "credential_leak",
    title: "Merchant credential exposure",
    clue: "A merchant key may appear in a public request or a debug log.",
    difficulty: "critical",
    zone: "INTERNAL_SERVICES",
    prerequisites: ["discover_debug_surface", "correlate_merchant_identity"],
    consequences: ["key_rotation_required", "merchant_access_review"]
  },
  {
    kind: "database_tampering",
    title: "Payment record changed",
    clue: "A stored order state no longer matches the network transaction.",
    difficulty: "critical",
    zone: "RESTRICTED_FINANCIAL",
    prerequisites: ["reach_database_segment", "obtain_write_capability"],
    consequences: ["ledger_reconciliation_required", "settlement_quarantined"]
  }
];
var ScenarioEngine = class {
  constructor(now = () => Date.now(), random = Math.random) {
    this.now = now;
    this.random = random;
    __publicField(this, "scenarios", /* @__PURE__ */ new Map());
    __publicField(this, "assets", /* @__PURE__ */ new Map());
    this.registerDefaultAssets();
  }
  issueForPayment(payment) {
    const existing = this.scenarios.get(payment.paymentId);
    if (existing) return cloneScenario(existing);
    const eligible = SCENARIOS.filter(
      (scenario2) => this.assetsFor(scenario2.zone).length
    );
    const preferred = payment.amount >= 5e3 ? eligible.filter(
      (scenario2) => [
        "amount_tampering",
        "database_tampering",
        "credential_leak"
      ].includes(scenario2.kind)
    ) : eligible;
    const pool = preferred.length ? preferred : eligible;
    const template = pool[Math.floor(this.random() * pool.length)];
    const scenario = {
      ...template,
      scenarioId: `scenario_${Random.id(10)}`,
      paymentId: payment.paymentId,
      variation: 1 + Math.floor(this.random() * 5),
      issuedAt: this.now(),
      status: "available",
      stage: "reconnaissance",
      evidence: [],
      prerequisites: [...template.prerequisites],
      consequences: [...template.consequences]
    };
    this.scenarios.set(payment.paymentId, scenario);
    return cloneScenario(scenario);
  }
  registerAsset(asset) {
    this.assets.set(asset.assetId, {
      ...asset,
      controls: [...asset.controls]
    });
  }
  addEvidence(paymentId, evidence) {
    const scenario = this.requireScenario(paymentId);
    if (!scenario.evidence.includes(evidence)) scenario.evidence.push(evidence);
    scenario.status = "active";
    if (scenario.stage === "reconnaissance") scenario.stage = "analysis";
    else if (scenario.stage === "analysis") scenario.stage = "access";
    else if (scenario.stage === "access") scenario.stage = "impact";
    return cloneScenario(scenario);
  }
  markDetected(paymentId, evidence) {
    this.addEvidence(paymentId, evidence);
    const scenario = this.requireScenario(paymentId);
    scenario.status = "detected";
    scenario.stage = "investigation";
    return cloneScenario(scenario);
  }
  contain(paymentId) {
    const scenario = this.requireScenario(paymentId);
    if (scenario.status !== "detected") {
      throw new Error("A scenario must be detected before it can be contained");
    }
    scenario.status = "contained";
    scenario.stage = "contained";
    return cloneScenario(scenario);
  }
  getForPayment(paymentId) {
    const scenario = this.scenarios.get(paymentId);
    return scenario ? cloneScenario(scenario) : void 0;
  }
  getAll() {
    return [...this.scenarios.values()].map(cloneScenario);
  }
  getAssets() {
    return [...this.assets.values()].map((asset) => ({
      ...asset,
      controls: [...asset.controls]
    }));
  }
  clear() {
    this.scenarios.clear();
  }
  assetsFor(zone) {
    return [...this.assets.values()].filter((asset) => asset.zone === zone);
  }
  requireScenario(paymentId) {
    const scenario = this.scenarios.get(paymentId);
    if (!scenario) throw new Error(`No security scenario for ${paymentId}`);
    return scenario;
  }
  registerDefaultAssets() {
    this.registerAsset({
      assetId: "asset-public-api",
      hostname: "api.hackpay.test",
      zone: "PUBLIC_EDGE",
      service: "http",
      controls: ["rate_limit", "idempotency", "request_audit"]
    });
    this.registerAsset({
      assetId: "asset-shop-webhook",
      hostname: "shop-demo.test",
      zone: "DMZ",
      service: "http-webhook",
      controls: ["signature_verification", "replay_window"]
    });
    this.registerAsset({
      assetId: "asset-payment-app",
      hostname: "payments.hackpay.test",
      zone: "APPLICATION",
      service: "payment-api",
      controls: ["merchant_auth", "state_machine", "amount_integrity"]
    });
    this.registerAsset({
      assetId: "asset-ledger",
      hostname: "ledger.hackpay.test",
      zone: "RESTRICTED_FINANCIAL",
      service: "ledger",
      controls: ["double_entry", "reconciliation", "least_privilege"]
    });
  }
};
function cloneScenario(scenario) {
  return {
    ...scenario,
    prerequisites: [...scenario.prerequisites],
    evidence: [...scenario.evidence],
    consequences: [...scenario.consequences]
  };
}

// src/core/webhooks.ts
async function signWebhook(payload, secret) {
  if (globalThis.crypto?.subtle) {
    const key = await globalThis.crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    );
    const signature = await globalThis.crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(payload)
    );
    return `sha256=${toHex(new Uint8Array(signature))}`;
  }
  let hash = 2166136261;
  for (const character of `${secret}.${payload}`) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return `hp1-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
async function verifyWebhook(payload, secret, signature) {
  return Boolean(
    signature && signature === await signWebhook(payload, secret)
  );
}
function toHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

// src/extensions/transaction-lab.ts
function createTransactionLabExtension(options = {}) {
  const alertAbove = options.alertAbove ?? 5e3;
  return defineHackPayExtension("transaction-lab", (context) => {
    context.registerCaptureRule(({ payment }) => {
      if (payment.amount > alertAbove) {
        context.security.alert({
          code: "large_payment",
          message: `Payment exceeds the monitoring threshold of ${alertAbove}`,
          severity: "high",
          paymentId: payment.paymentId,
          metadata: { amount: payment.amount, threshold: alertAbove }
        });
      }
    });
    context.on("payment.paid", ({ payment }) => {
      console.log(`[TransactionLab] payment settled: ${payment?.paymentId}`);
    });
  });
}

// src/index.ts
var SERVICE_DEFINITIONS = [
  service(
    "gateway",
    "gateway.hackpay.test",
    "10.77.0.10",
    "PUBLIC_EDGE",
    true,
    [],
    []
  ),
  service(
    "auth",
    "auth.hackpay.test",
    "10.77.0.21",
    "DMZ",
    false,
    ["gateway"],
    ["gateway"]
  ),
  service(
    "payments",
    "payments.hackpay.test",
    "10.77.0.22",
    "APPLICATION",
    false,
    ["auth", "risk"],
    ["gateway"]
  ),
  service(
    "risk",
    "risk.hackpay.test",
    "10.77.0.23",
    "APPLICATION",
    false,
    ["auth"],
    ["gateway"]
  ),
  service(
    "settlement",
    "settlement.hackpay.test",
    "10.77.0.24",
    "RESTRICTED_FINANCIAL",
    false,
    ["ledger", "risk"],
    ["gateway"]
  ),
  service(
    "ledger",
    "ledger.hackpay.test",
    "10.77.0.25",
    "RESTRICTED_FINANCIAL",
    false,
    ["payments"],
    ["gateway"]
  ),
  service(
    "queue",
    "queue.hackpay.test",
    "10.77.0.26",
    "INTERNAL_SERVICES",
    false,
    ["payments", "risk", "settlement"],
    ["gateway"]
  ),
  service(
    "logs",
    "logs.hackpay.test",
    "10.77.0.27",
    "INTERNAL_SERVICES",
    false,
    ["gateway", "payments", "risk", "settlement"],
    ["gateway"]
  ),
  service(
    "backup",
    "backup.hackpay.test",
    "10.77.0.28",
    "CRITICAL_INFRASTRUCTURE",
    false,
    ["ledger", "logs"],
    ["gateway"]
  ),
  service(
    "monitor",
    "monitor.hackpay.test",
    "10.77.0.29",
    "INTERNAL_SERVICES",
    false,
    ["logs", "queue"],
    ["gateway"]
  )
];
function service(serviceId, hostname, ip, zone, isPublic, dependencies, allowedCallers) {
  return {
    serviceId,
    hostname,
    ip,
    zone,
    public: isPublic,
    version: "0.0.1",
    capacity: isPublic ? 16 : 8,
    queueLimit: isPublic ? 32 : 16,
    timeoutMs: 1200,
    retryLimit: 1,
    dependencies,
    allowedCallers
  };
}
var HackPayMod = class extends import_hackhub_content_sdk.Bootstrap {
  constructor() {
    super(...arguments);
    __publicField(this, "paymentServerIp", "10.77.0.10");
    __publicField(this, "shopServerIp", "10.77.0.20");
    __publicField(this, "unsubscribeBankTransfer");
    __publicField(this, "unsubscribeTelemetry", []);
    __publicField(this, "unsubscribeInternal", []);
  }
  OnModPackageLoaded() {
    const backend = new OfflineBackend();
    backend.createAccount({
      accountId: "player-demo",
      iban: "HP00OFFLINEPLAYER",
      owner: "Demo Player",
      balance: 1e4
    });
    backend.createAccount({
      accountId: "merchant-demo",
      iban: "HP00OFFLINEMERCHANT",
      owner: "Demo Merchant",
      balance: 0
    });
    const extensions = new ExtensionHost();
    extensions.register(createTransactionLabExtension());
    const service2 = new PaymentService(backend, () => Date.now(), extensions);
    const monitor = new SecurityMonitor(extensions);
    const scenarios = new ScenarioEngine();
    const serviceTokens = new Map(
      SERVICE_DEFINITIONS.map((definition) => [
        definition.serviceId,
        Random.id(24)
      ])
    );
    const mesh = new ServiceMesh(
      {
        fetch: (url, init) => import_hackhub_content_sdk.Http.fetch(url, init)
      },
      () => Date.now(),
      serviceTokens
    );
    for (const definition of SERVICE_DEFINITIONS) mesh.register(definition);
    const demoMerchant = service2.registerMerchant({
      name: "Demo Shop",
      settlementAccountId: "merchant-demo",
      webhookUrl: "https://shop-demo.test/webhooks/hackpay"
    });
    const api = new HackPayApi(
      service2,
      "hackpay-local-admin",
      monitor,
      scenarios,
      mesh
    );
    import_hackhub_content_sdk.Http.registerHost("hackpay.test", this.createGateway(api));
    import_hackhub_content_sdk.Http.registerHost("gateway.hackpay.test", this.createGateway(api));
    for (const definition of SERVICE_DEFINITIONS.slice(1)) {
      import_hackhub_content_sdk.Http.registerHost(
        definition.hostname,
        this.createInternalService(
          definition,
          serviceTokens.get(definition.serviceId)
        )
      );
      this.ensureNetworkHost(definition.ip, definition.hostname);
    }
    import_hackhub_content_sdk.Http.registerHost(
      "shop-demo.test",
      this.createDemoShop(
        demoMerchant.apiKey,
        demoMerchant.webhookSecret,
        monitor
      )
    );
    this.ensurePaymentNetwork();
    this.ensureNetworkHost(this.shopServerIp, "shop-demo.test");
    this.unsubscribeInternal = [
      extensions.on("payment.created", ({ payment, merchant }) => {
        if (!payment || !merchant) return;
        const scenario = scenarios.issueForPayment(payment);
        monitor.record(
          "security.scenario",
          "Variable payment scenario issued",
          {
            paymentId: payment.paymentId,
            merchantId: merchant.merchantId,
            scenario
          }
        );
        extensions.emit({
          name: "security.scenario.issued",
          payment,
          merchant,
          metadata: scenario
        });
      }),
      extensions.on("payment.paid", ({ payment, merchant }) => {
        if (!payment || !merchant?.webhookUrl || !merchant.webhookSecret)
          return;
        void this.deliverWebhook(
          merchant.webhookUrl,
          merchant.webhookSecret,
          payment,
          extensions,
          monitor
        );
      })
    ];
    this.unsubscribeBankTransfer = import_hackhub_content_sdk.Events.on("Bank.Transfer", (transfer) => {
      monitor.observeBankTransfer(transfer);
    });
    this.unsubscribeTelemetry = [
      import_hackhub_content_sdk.Events.on(
        "Http.Request",
        (request) => monitor.observeHttpRequest(request)
      ),
      import_hackhub_content_sdk.Events.on(
        "Http.Response",
        (transaction) => monitor.observeHttpResponse(transaction)
      ),
      import_hackhub_content_sdk.Events.on(
        "Http.Intercepted",
        (request) => monitor.observeHttpIntercepted(request)
      ),
      import_hackhub_content_sdk.Events.on(
        "NetworkPacketTransfer",
        (packet) => monitor.observeNetworkPacket(packet)
      ),
      import_hackhub_content_sdk.Events.on(
        "Database.Connected",
        (connection) => monitor.observeDatabaseConnected(connection)
      ),
      import_hackhub_content_sdk.Events.on(
        "Database.DataUpdate",
        (change) => monitor.observeDatabaseChanged(change)
      ),
      import_hackhub_content_sdk.Events.on(
        "Wireshark.Started",
        (data) => monitor.observeWiresharkStarted(data)
      ),
      import_hackhub_content_sdk.Events.on(
        "Wireshark.Stopped",
        (data) => monitor.observeWiresharkStopped(data)
      )
    ];
    import_hackhub_content_sdk.UI.toast("HackPay offline backend ready at hackpay.test", "success");
  }
  OnModPackageUnloaded() {
    this.unsubscribeBankTransfer?.();
    for (const unsubscribe of this.unsubscribeTelemetry) unsubscribe();
    for (const unsubscribe of this.unsubscribeInternal) unsubscribe();
    this.unsubscribeTelemetry = [];
    this.unsubscribeInternal = [];
    import_hackhub_content_sdk.Http.unregisterHost("hackpay.test");
    import_hackhub_content_sdk.Http.unregisterHost("gateway.hackpay.test");
    import_hackhub_content_sdk.Http.unregisterHost("shop-demo.test");
    for (const definition of SERVICE_DEFINITIONS.slice(1)) {
      import_hackhub_content_sdk.Http.unregisterHost(definition.hostname);
      import_hackhub_content_sdk.Network.removeDomain(definition.hostname);
    }
    import_hackhub_content_sdk.Network.removeDomain("hackpay.test");
    import_hackhub_content_sdk.Network.removeDomain("gateway.hackpay.test");
    import_hackhub_content_sdk.Network.removeDomain("shop-demo.test");
  }
  ensurePaymentNetwork() {
    this.ensureNetworkHost(this.paymentServerIp, "hackpay.test");
    this.ensureNetworkHost(this.paymentServerIp, "gateway.hackpay.test");
  }
  createGateway(api) {
    return import_hackhub_content_sdk.Http.createServer({
      routes: [
        {
          path: "*",
          method: "*",
          handler: async (request) => {
            const response = await api.handle({
              method: request.method,
              path: request.path,
              headers: request.headers,
              body: request.body
            });
            return import_hackhub_content_sdk.Http.json(response.body, response.status);
          }
        }
      ]
    });
  }
  createInternalService(definition, serviceToken) {
    const isAuthorized = (request) => request.headers["x-hackpay-service-token"] === serviceToken && definition.allowedCallers.includes(request.headers["x-hackpay-source"]);
    return import_hackhub_content_sdk.Http.createServer({
      routes: [
        {
          path: "/internal/health",
          method: "GET",
          handler: (request) => {
            if (!isAuthorized(request)) {
              return import_hackhub_content_sdk.Http.json(
                { error: "internal service authentication required" },
                403
              );
            }
            return import_hackhub_content_sdk.Http.json({
              service: definition.serviceId,
              status: "online",
              version: definition.version,
              correlation_id: request.headers["x-hackpay-correlation-id"]
            });
          }
        },
        {
          path: "/internal/*",
          method: "POST",
          handler: (request) => {
            if (!isAuthorized(request)) {
              return import_hackhub_content_sdk.Http.json(
                { error: "internal service authentication required" },
                403
              );
            }
            return import_hackhub_content_sdk.Http.json({
              approved: true,
              service: definition.serviceId,
              version: definition.version,
              correlation_id: request.headers["x-hackpay-correlation-id"]
            });
          }
        }
      ]
    });
  }
  ensureNetworkHost(ip, domain) {
    if (!import_hackhub_content_sdk.Network.getSubnet(ip)) {
      import_hackhub_content_sdk.Network.createSubnetNetwork({
        ip,
        type: import_hackhub_content_sdk.NetworkDeviceType.Device,
        users: [],
        domain: { name: domain },
        ports: [
          { external: 80, internal: 80, active: true, service: "http" },
          { external: 443, internal: 443, active: true, service: "https" }
        ]
      });
    }
    import_hackhub_content_sdk.Network.registerDomain(domain, ip);
  }
  createDemoShop(merchantApiKey, webhookSecret, monitor) {
    const orders = /* @__PURE__ */ new Map();
    return import_hackhub_content_sdk.Http.createServer({
      routes: [
        {
          path: "/",
          method: "GET",
          handler: () => import_hackhub_content_sdk.Http.html(
            "<h1>Demo Shop</h1><p>HackPay checkout is available at <code>/api/checkout</code>.</p>"
          )
        },
        {
          path: "/api/checkout",
          method: "POST",
          handler: async (_request, context) => {
            const input = context.json() ?? {};
            const orderId = input.order_id?.trim() || `shop-${Date.now()}`;
            const response = await context.fetch(
              "https://hackpay.test/v1/checkout/sessions",
              {
                method: "POST",
                origin: "server",
                headers: {
                  "content-type": "application/json",
                  "x-api-key": merchantApiKey,
                  "idempotency-key": orderId
                },
                body: JSON.stringify({
                  order_id: orderId,
                  amount: input.amount ?? 25,
                  description: input.description ?? "Demo Shop order",
                  return_url: input.return_url ?? "https://shop-demo.test/order/complete"
                })
              }
            );
            if (response.status < 300) {
              const checkout = parseJson(response.body);
              orders.set(orderId, {
                order_id: orderId,
                status: "checkout_created",
                checkout
              });
            }
            return {
              status: response.status,
              headers: { "content-type": "application/json" },
              body: response.body
            };
          }
        },
        {
          path: "/api/orders/:id",
          method: "GET",
          handler: (_request, context) => import_hackhub_content_sdk.Http.json(orders.get(context.params.id) ?? { status: "unknown" })
        },
        {
          path: "/api/orders/:id/capture",
          method: "POST",
          handler: async (_request, context) => {
            const order = orders.get(context.params.id);
            if (!order) {
              return import_hackhub_content_sdk.Http.json(
                { success: false, error: "Order not found" },
                404
              );
            }
            const checkout = order?.checkout;
            if (!checkout?.checkout_id) {
              return import_hackhub_content_sdk.Http.json(
                { success: false, error: "Order not found" },
                404
              );
            }
            const response = await context.fetch(
              `https://hackpay.test/v1/checkout/sessions/${checkout.checkout_id}/capture`,
              {
                method: "POST",
                origin: "server",
                headers: { "x-api-key": merchantApiKey }
              }
            );
            order.status = response.status < 300 ? "paid" : "capture_failed";
            order.payment = parseJson(response.body);
            return {
              status: response.status,
              headers: { "content-type": "application/json" },
              body: response.body
            };
          }
        },
        {
          path: "/webhooks/hackpay",
          method: "POST",
          handler: async (request) => {
            const body = request.body ?? "";
            const valid = await verifyWebhook(
              body,
              webhookSecret,
              request.headers["x-hackpay-signature"]
            );
            monitor.record(
              "http.response",
              valid ? "Demo Shop accepted a signed HackPay webhook" : "Demo Shop rejected an invalid HackPay webhook",
              { valid, body }
            );
            return import_hackhub_content_sdk.Http.json(
              valid ? { received: true } : { received: false, error: "Invalid signature" },
              valid ? 200 : 401
            );
          }
        }
      ]
    });
  }
  async deliverWebhook(url, secret, payment, extensions, monitor) {
    const payload = JSON.stringify({
      event: "payment.paid",
      payment,
      delivered_at: Date.now()
    });
    const signature = await signWebhook(payload, secret);
    const response = await import_hackhub_content_sdk.Http.fetch(url, {
      method: "POST",
      origin: "server",
      headers: {
        "content-type": "application/json",
        "x-hackpay-signature": signature
      },
      body: payload
    });
    if (response.status >= 300) {
      monitor.alert({
        code: "webhook_delivery_failed",
        message: "Merchant webhook rejected a paid transaction",
        severity: "high",
        paymentId: payment.paymentId,
        metadata: { url, status: response.status }
      });
      extensions.emit({
        name: "webhook.failed",
        payment,
        metadata: { url, status: response.status }
      });
      return;
    }
    extensions.emit({
      name: "webhook.delivered",
      payment,
      metadata: { url, status: response.status }
    });
  }
};
HackPayMod = __decorateClass([
  import_hackhub_content_sdk.RegisterModPackage
], HackPayMod);
function parseJson(value) {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : { value: parsed };
  } catch {
    return { raw: value };
  }
}
