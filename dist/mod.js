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
var import_hackhub_content_sdk6 = require("@hotbunny/hackhub-content-sdk");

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
  getMerchants() {
    return [...this.merchants.values()].map((merchant) => ({ ...merchant }));
  }
  rotateMerchantApiKey(merchantId) {
    const merchant = this.merchants.get(merchantId);
    if (!merchant) {
      throw new PaymentError("not_found", "Merchant not found", 404);
    }
    merchant.apiKey = `hp_test_${Random.id(24)}`;
    return { ...merchant };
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
  getPayments() {
    return [...this.payments.values()].map((payment) => ({ ...payment }));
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
  constructor(client, now = () => Date.now(), serviceTokens = /* @__PURE__ */ new Map(), firewall) {
    this.client = client;
    this.now = now;
    this.serviceTokens = serviceTokens;
    this.firewall = firewall;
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
    const policy = this.firewall?.evaluate({
      serviceId: target.serviceId,
      sourceZone: source.zone,
      destinationZone: target.zone,
      sourceService: source.serviceId,
      destinationService: target.serviceId,
      port: 443,
      at: this.now()
    });
    if (policy && !policy.allowed) {
      this.record({
        correlationId,
        source: source.serviceId,
        target: target.serviceId,
        path: input.path,
        attempt: 0,
        status: "rejected",
        at: this.now()
      });
      throw new ServiceUnavailableError(
        target.serviceId,
        `Service policy denied ${source.serviceId} -> ${target.serviceId}: ${policy.reason}`,
        "rejected"
      );
    }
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
        const startedAt = this.now();
        try {
          const response = await withTimeout(
            this.client.fetch(`https://${target.hostname}${input.path}`, {
              method: input.method ?? "POST",
              origin: "server",
              headers: {
                "content-type": "application/json",
                "x-hackpay-correlation-id": correlationId,
                "x-hackpay-operation-id": correlationId,
                "x-hackpay-attempt": String(attempt),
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
            at: this.now(),
            durationMs: Math.max(0, this.now() - startedAt)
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
            at: this.now(),
            durationMs: Math.max(0, this.now() - startedAt)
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
  rotateServiceToken(serviceId) {
    this.requireDefinition(serviceId);
    if (!(this.serviceTokens instanceof Map)) {
      throw new Error("Service token store is not mutable");
    }
    this.serviceTokens.set(serviceId, Random.id(24));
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

// src/player-tools/permissions.ts
var PlayerCapabilityError = class extends Error {
  constructor(capability) {
    super(`Player capability denied: ${capability}`);
    __publicField(this, "code", "player_capability_denied");
    __publicField(this, "status", 403);
    this.name = "PlayerCapabilityError";
  }
};
var PlayerCapabilityService = class {
  constructor() {
    __publicField(this, "capabilities", /* @__PURE__ */ new Map());
  }
  register(capability) {
    this.capabilities.set(capability.identityId, {
      ...capability,
      capabilities: [...new Set(capability.capabilities)]
    });
  }
  can(identityId, capability) {
    const record = this.capabilities.get(identityId);
    return Boolean(
      record && (record.capabilities.includes(capability) || record.capabilities.includes("*"))
    );
  }
  require(identityId, capability) {
    const record = this.capabilities.get(identityId);
    if (!record || !this.can(identityId, capability)) {
      throw new PlayerCapabilityError(capability);
    }
    return { ...record, capabilities: [...record.capabilities] };
  }
  get(identityId) {
    const record = this.capabilities.get(identityId);
    return record ? { ...record, capabilities: [...record.capabilities] } : void 0;
  }
};

// src/core/http-api.ts
var HackPayApi = class {
  constructor(service2, adminKey, monitor, scenarios, mesh, security, playerApi) {
    this.service = service2;
    this.adminKey = adminKey;
    this.monitor = monitor;
    this.scenarios = scenarios;
    this.mesh = mesh;
    this.security = security;
    this.playerApi = playerApi;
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
      if (path === "/v1/player/reference" && request.method === "GET") {
        return this.ok({
          success: true,
          reference: this.requirePlayerApi().getReference()
        });
      }
      if (path === "/v1/player/events" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        const result = this.requirePlayerApi().queryEvents(playerId, {
          from: optionalNumber(query.from),
          to: optionalNumber(query.to),
          type: query.type,
          service: query.service,
          resourceId: query.resource_id,
          severity: query.severity,
          correlationId: query.correlation_id,
          operationId: query.operation_id,
          source: query.source,
          sort: query.sort === "asc" ? "asc" : "desc",
          page: optionalNumber(query.page),
          pageSize: optionalNumber(query.page_size)
        });
        return this.ok({
          success: true,
          request_id: requestId(request),
          ...result
        });
      }
      if (path === "/v1/player/operations" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        return this.ok({
          success: true,
          operations: this.requirePlayerApi().getOperations(playerId)
        });
      }
      if (path === "/v1/player/operations" && request.method === "POST") {
        const playerId = this.requirePlayerIdentity(request);
        const operation = this.requirePlayerApi().createOperation(playerId, {
          resourceIds: arrayField(body, "resource_ids"),
          prerequisites: stringArrayField(body, "prerequisites", false),
          dependencies: stringArrayField(body, "dependencies", false),
          expiresAt: numberField(body, "expires_at"),
          resourceBudget: numberField(body, "resource_budget"),
          riskBudget: optionalNumberField(body, "risk_budget"),
          completionConditions: stringArrayField(
            body,
            "completion_conditions",
            false
          )
        });
        return { status: 201, body: { success: true, operation } };
      }
      if (path === "/v1/player/jobs" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        return this.ok({
          success: true,
          jobs: this.requirePlayerApi().getJobs(playerId)
        });
      }
      if (path === "/v1/player/jobs" && request.method === "POST") {
        const playerId = this.requirePlayerIdentity(request);
        const job = this.requirePlayerApi().createJob(playerId, {
          permissions: stringArrayField(body, "permissions"),
          operationId: stringField(body, "operation_id", false),
          kind: stringField(body, "kind"),
          firstRunAt: numberField(body, "first_run_at"),
          intervalMs: optionalNumberField(body, "interval_ms"),
          runtimeBudget: numberField(body, "runtime_budget"),
          maxRuns: optionalNumberField(body, "max_runs"),
          expiresAt: optionalNumberField(body, "expires_at"),
          eventType: stringField(body, "event_type", false)
        });
        return { status: 201, body: { success: true, job } };
      }
      if (path === "/v1/player/sandbox" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        return this.ok({
          success: true,
          ...this.requirePlayerApi().getSandbox(playerId)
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
      if (request.method === "GET" && path === "/v1/security/status") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          security: this.requireSecurity().getStatus()
        });
      }
      if (request.method === "GET" && path === "/v1/security/events") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          events: this.requireSecurity().soc.listEvents({
            category: query.category,
            service: query.service,
            severity: query.severity,
            status: query.status,
            correlationId: query.correlation_id
          })
        });
      }
      if (request.method === "GET" && path === "/v1/security/alerts") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          alerts: this.requireSecurity().soc.listAlerts()
        });
      }
      if (request.method === "GET" && path === "/v1/security/incidents") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          incidents: this.requireSecurity().incidents.list()
        });
      }
      if (request.method === "GET" && path === "/v1/security/forensics/cases") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          cases: this.requireSecurity().forensics.listCases()
        });
      }
      if (request.method === "GET" && path === "/v1/security/policies") {
        this.requireAdmin(request);
        const security = this.requireSecurity();
        return this.ok({
          success: true,
          version: security.policies.getVersion(),
          rules: security.policies.list(),
          changes: security.policies.getChanges()
        });
      }
      if (request.method === "GET" && path === "/v1/security/firewall") {
        this.requireAdmin(request);
        const security = this.requireSecurity();
        return this.ok({
          success: true,
          status: security.firewall.getStatus(),
          quarantined: security.firewall.listQuarantined()
        });
      }
      if (request.method === "GET" && path === "/v1/security/identities") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          identities: this.requireSecurity().identities.list()
        });
      }
      const incidentAction = match(
        path,
        /^\/v1\/security\/incidents\/([^/]+)\/transition$/
      );
      if (request.method === "POST" && incidentAction) {
        this.requireAdmin(request);
        const state = stringField(
          body,
          "state"
        );
        const incident = this.requireSecurity().incidents.transition(
          incidentAction[0],
          state,
          stringField(body, "action", false)
        );
        return this.ok({ success: true, incident });
      }
      const sessionAction = match(
        path,
        /^\/v1\/security\/sessions\/([^/]+)\/revoke$/
      );
      if (request.method === "POST" && sessionAction) {
        this.requireAdmin(request);
        this.requireSecurity().identities.revokeSession(sessionAction[0]);
        return this.ok({
          success: true,
          session_id: sessionAction[0],
          status: "revoked"
        });
      }
      const identityAction = match(
        path,
        /^\/v1\/security\/identities\/([^/]+)\/rotate-key$/
      );
      if (request.method === "POST" && identityAction) {
        this.requireAdmin(request);
        const version = this.requireSecurity().identities.rotateKey(
          identityAction[0]
        );
        return this.ok({
          success: true,
          identity_id: identityAction[0],
          key_version: version
        });
      }
      const serviceKeyAction = match(
        path,
        /^\/v1\/security\/services\/([^/]+)\/rotate-key$/
      );
      if (request.method === "POST" && serviceKeyAction) {
        this.requireAdmin(request);
        if (!this.mesh) {
          throw new PaymentError(
            "security_not_configured",
            "Service mesh is not configured",
            503
          );
        }
        this.mesh.rotateServiceToken(serviceKeyAction[0]);
        const identityId = `svc.${serviceKeyAction[0]}`;
        const security = this.requireSecurity();
        const keyVersion = security.identities.get(identityId) ? security.identities.rotateKey(identityId) : void 0;
        return this.ok({
          success: true,
          service: serviceKeyAction[0],
          status: "rotated",
          key_version: keyVersion
        });
      }
      const quarantineAction = match(
        path,
        /^\/v1\/security\/services\/([^/]+)\/quarantine$/
      );
      if (request.method === "POST" && quarantineAction) {
        this.requireAdmin(request);
        this.requireSecurity().firewall.quarantine(quarantineAction[0]);
        return this.ok({
          success: true,
          service: quarantineAction[0],
          status: "quarantined"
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
      if (error instanceof PlayerCapabilityError) {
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
  requireSecurity() {
    if (!this.security) {
      throw new PaymentError(
        "security_not_configured",
        "Security control plane is not configured",
        503
      );
    }
    return this.security;
  }
  requirePlayerApi() {
    if (!this.playerApi) {
      throw new PaymentError(
        "player_tools_unavailable",
        "Player developer tools are not configured",
        503
      );
    }
    return this.playerApi;
  }
  requirePlayerIdentity(request) {
    const identity = header(request, "x-player-id");
    if (!identity)
      throw new PaymentError("unauthorized", "Player identity required", 401);
    return identity;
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
function optionalNumber(value) {
  if (value === void 0 || value === "") return void 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed))
    throw new PaymentError(
      "invalid_request",
      "Query parameter must be numeric"
    );
  return parsed;
}
function optionalNumberField(body, key) {
  const value = body[key];
  if (value === void 0) return void 0;
  if (typeof value !== "number")
    throw new PaymentError("invalid_request", `${key} must be a number`);
  return value;
}
function arrayField(body, key) {
  const value = body[key];
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
    throw new PaymentError(
      "invalid_request",
      `${key} must be an array of strings`
    );
  }
  return value;
}
function stringArrayField(body, key, required = true) {
  const value = body[key];
  if (value === void 0 && !required) return [];
  return arrayField(body, key);
}
function requestId(request) {
  return header(request, "x-request-id") ?? `req_${Math.random().toString(36).slice(2, 14)}`;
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
  constructor(extensions, soc) {
    this.extensions = extensions;
    this.soc = soc;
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
    const details = asRecord(event.data);
    this.soc?.ingest({
      category: auditCategory(kind),
      severity: auditSeverity(kind),
      service: readString(details, "service") ?? readString(details, "target") ?? "unknown",
      zone: readZone(details.zone),
      summary,
      correlationId: readString(details, "correlationId") ?? readString(details, "correlation_id"),
      data: details,
      at: event.at
    });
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
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function readString(value, key) {
  return typeof value[key] === "string" ? value[key] : void 0;
}
function readZone(value) {
  const zones = [
    "PUBLIC_EDGE",
    "DMZ",
    "APPLICATION",
    "INTERNAL_SERVICES",
    "RESTRICTED_FINANCIAL",
    "CRITICAL_INFRASTRUCTURE"
  ];
  return zones.includes(value) ? value : "PUBLIC_EDGE";
}
function auditCategory(kind) {
  if (kind === "http.intercepted") return "policy_violation";
  if (kind === "network.packet" || kind.startsWith("wireshark."))
    return "network_observation";
  if (kind === "bank.transfer" || kind.startsWith("database."))
    return "ledger_reconciliation";
  if (kind === "security.scenario") return "scenario";
  return "native_event";
}
function auditSeverity(kind) {
  if (kind === "http.intercepted" || kind === "database.changed") return "high";
  if (kind === "bank.transfer") return "low";
  return "low";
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

// src/adapters/native-security.ts
var import_hackhub_content_sdk = require("@hotbunny/hackhub-content-sdk");
function createHackHubNativeFirewallAdapter() {
  return {
    inspect(ip) {
      try {
        const firewall = import_hackhub_content_sdk.Network.getFirewall(ip);
        return firewall ? {
          available: true,
          rules: firewall.rules.map((rule) => ({ ...rule }))
        } : { available: false, rules: [], error: "no_native_firewall_for_ip" };
      } catch (error) {
        return {
          available: false,
          rules: [],
          error: error instanceof Error ? error.message : String(error)
        };
      }
    },
    addRule(ip, rule) {
      import_hackhub_content_sdk.Network.addFirewallRule(ip, rule);
    },
    removeRule(ip, port) {
      import_hackhub_content_sdk.Network.removeFirewallRule(ip, port);
    },
    isBlocked(ip, port) {
      return import_hackhub_content_sdk.Network.isRequestBlocked(ip, port);
    }
  };
}

// src/security/control-plane.ts
var SecurityControlPlane = class {
  constructor(identities, policies, firewall, soc, forensics, incidents, lifecycle) {
    this.identities = identities;
    this.policies = policies;
    this.firewall = firewall;
    this.soc = soc;
    this.forensics = forensics;
    this.incidents = incidents;
    this.lifecycle = lifecycle;
  }
  getStatus() {
    return {
      identityCount: this.identities.list().length,
      activeSessions: this.identities.getActiveSessionCount(),
      policyVersion: this.policies.getVersion(),
      firewall: this.firewall.getStatus(),
      siem: this.soc.getStatus(),
      incidentCount: this.incidents.list().length,
      forensicCaseCount: this.forensics.listCases().length,
      lifecycleChecks: this.lifecycle.getResults().length
    };
  }
};

// src/security/identity.ts
var IdentityService = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "identities", /* @__PURE__ */ new Map());
    __publicField(this, "sessions", /* @__PURE__ */ new Map());
    __publicField(this, "roles", /* @__PURE__ */ new Map());
    this.registerRole("gateway", ["payment:create", "payment:read"]);
    this.registerRole("risk", ["risk:assess", "security:observe"]);
    this.registerRole("ledger", ["ledger:post", "ledger:read"]);
    this.registerRole("settlement", ["settlement:execute"]);
    this.registerRole("security-analyst", ["security:read", "forensics:read"]);
    this.registerRole("security-admin", ["security:*", "incident:*"]);
  }
  registerRole(roleId, permissions) {
    if (!roleId.trim()) throw new Error("Role id is required");
    this.roles.set(roleId, {
      roleId,
      permissions: [...new Set(permissions)]
    });
  }
  register(input) {
    if (this.identities.has(input.identityId)) {
      throw new Error(`Identity already exists: ${input.identityId}`);
    }
    if (input.expiresAt !== void 0 && input.expiresAt <= this.now()) {
      throw new Error("Identity expiry must be in the future");
    }
    const identity = {
      identityId: input.identityId,
      kind: input.kind,
      displayName: input.displayName,
      roles: [...new Set(input.roles ?? [])],
      directPermissions: [...new Set(input.permissions ?? [])],
      zone: input.zone,
      active: true,
      keyVersion: 1,
      createdAt: this.now(),
      expiresAt: input.expiresAt
    };
    this.identities.set(identity.identityId, identity);
    return cloneIdentity(identity);
  }
  get(identityId) {
    const identity = this.identities.get(identityId);
    return identity ? cloneIdentity(identity) : void 0;
  }
  list() {
    return [...this.identities.values()].map(cloneIdentity);
  }
  createSession(identityId, ttlMs) {
    const identity = this.requireIdentity(identityId);
    const current = this.now();
    if (!this.isIdentityActive(identity, current)) {
      throw new Error(`Identity is not active: ${identityId}`);
    }
    if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) {
      throw new Error("Session TTL must be a positive safe integer");
    }
    const session = {
      sessionId: `sess_${Random.id(16)}`,
      identityId,
      issuedAt: current,
      expiresAt: current + ttlMs,
      keyVersion: identity.keyVersion
    };
    this.sessions.set(session.sessionId, session);
    return { ...session };
  }
  authorize(sessionId, permission, resource, zone) {
    const session = this.sessions.get(sessionId);
    if (!session)
      return { allowed: false, reason: "unknown_session", sessionId };
    const identity = this.identities.get(session.identityId);
    if (!identity) {
      return {
        allowed: false,
        reason: "unknown_identity",
        identityId: session.identityId,
        sessionId
      };
    }
    const current = this.now();
    if (session.revokedAt !== void 0) {
      return {
        allowed: false,
        reason: "session_revoked",
        identityId: identity.identityId,
        sessionId
      };
    }
    if (session.expiresAt <= current) {
      return {
        allowed: false,
        reason: "session_expired",
        identityId: identity.identityId,
        sessionId
      };
    }
    if (session.keyVersion !== identity.keyVersion) {
      return {
        allowed: false,
        reason: "key_rotated",
        identityId: identity.identityId,
        sessionId
      };
    }
    if (!this.isIdentityActive(identity, current)) {
      return {
        allowed: false,
        reason: identity.expiresAt !== void 0 && identity.expiresAt <= current ? "identity_expired" : "identity_inactive",
        identityId: identity.identityId,
        sessionId
      };
    }
    if (zone && identity.zone !== zone) {
      return {
        allowed: false,
        reason: "zone_denied",
        identityId: identity.identityId,
        sessionId
      };
    }
    if (!this.hasPermission(identity, permission, resource)) {
      return {
        allowed: false,
        reason: "permission_denied",
        identityId: identity.identityId,
        sessionId
      };
    }
    return {
      allowed: true,
      reason: "allowed",
      identityId: identity.identityId,
      sessionId
    };
  }
  revokeSession(sessionId) {
    const session = this.sessions.get(sessionId);
    if (session && session.revokedAt === void 0)
      session.revokedAt = this.now();
  }
  revokeIdentity(identityId) {
    const identity = this.requireIdentity(identityId);
    identity.active = false;
    for (const session of this.sessions.values()) {
      if (session.identityId === identityId)
        this.revokeSession(session.sessionId);
    }
  }
  rotateKey(identityId) {
    const identity = this.requireIdentity(identityId);
    identity.keyVersion += 1;
    return identity.keyVersion;
  }
  listSessions() {
    return [...this.sessions.values()].map((session) => ({ ...session }));
  }
  getActiveSessionCount() {
    const current = this.now();
    return [...this.sessions.values()].filter(
      (session) => session.revokedAt === void 0 && session.expiresAt > current
    ).length;
  }
  purgeExpired() {
    const current = this.now();
    let removed = 0;
    for (const [sessionId, session] of this.sessions) {
      if (session.expiresAt <= current || session.revokedAt !== void 0) {
        this.sessions.delete(sessionId);
        removed += 1;
      }
    }
    return removed;
  }
  requireIdentity(identityId) {
    const identity = this.identities.get(identityId);
    if (!identity) throw new Error(`Unknown identity: ${identityId}`);
    return identity;
  }
  isIdentityActive(identity, now) {
    return identity.active && (identity.expiresAt === void 0 || identity.expiresAt > now);
  }
  hasPermission(identity, permission, resource) {
    const requested = resource ? `${permission}:${resource}` : permission;
    const permissions = [
      ...identity.directPermissions,
      ...identity.roles.flatMap(
        (role) => this.roles.get(role)?.permissions ?? []
      )
    ];
    return permissions.some((granted) => matchesPermission(granted, requested));
  }
};
function matchesPermission(granted, requested) {
  if (granted === "*") return true;
  if (granted === requested) return true;
  return granted.endsWith(":*") && requested.startsWith(granted.slice(0, -1));
}
function cloneIdentity(identity) {
  return {
    ...identity,
    roles: [...identity.roles],
    directPermissions: [...identity.directPermissions]
  };
}

// src/security/firewall.ts
var LogicalFirewall = class {
  constructor(policies, native) {
    this.policies = policies;
    this.native = native;
    __publicField(this, "quarantined", /* @__PURE__ */ new Set());
  }
  evaluate(request) {
    if (this.quarantined.has(request.serviceId)) {
      return {
        allowed: false,
        reason: "service_quarantined",
        policyVersion: this.policies.getVersion()
      };
    }
    return this.policies.decide(request);
  }
  quarantine(serviceId) {
    this.quarantined.add(serviceId);
  }
  release(serviceId) {
    this.quarantined.delete(serviceId);
  }
  isQuarantined(serviceId) {
    return this.quarantined.has(serviceId);
  }
  listQuarantined() {
    return [...this.quarantined];
  }
  syncNativeRule(ip, rule) {
    if (!this.native)
      return { applied: false, error: "native_adapter_unconfigured" };
    const status = this.native.inspect(ip);
    if (!status.available)
      return {
        applied: false,
        error: status.error ?? "native_firewall_unavailable"
      };
    try {
      this.native.addRule(ip, rule);
      return { applied: true };
    } catch (error) {
      return {
        applied: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
  inspectNative(ip) {
    return this.native?.inspect(ip) ?? {
      available: false,
      rules: [],
      error: "native_adapter_unconfigured"
    };
  }
  getStatus() {
    const nativeStatus = this.native?.inspect("10.77.0.10");
    return {
      quarantined: this.listQuarantined(),
      policyVersion: this.policies.getVersion(),
      native: !this.native ? "unconfigured" : nativeStatus?.available ? "available" : "unavailable"
    };
  }
  installDefaultPolicies() {
    const base = {
      enabled: true,
      priority: 100,
      version: 0
    };
    const rules = [
      {
        ...base,
        ruleId: "gateway-to-auth",
        action: "allow",
        sourceZone: "PUBLIC_EDGE",
        destinationZone: "DMZ",
        sourceService: "gateway",
        destinationService: "auth",
        port: 443,
        reason: "Gateway authentication flow"
      },
      {
        ...base,
        ruleId: "gateway-to-application",
        action: "allow",
        sourceZone: "PUBLIC_EDGE",
        destinationZone: "APPLICATION",
        sourceService: "gateway",
        port: 443,
        reason: "Gateway application flow"
      },
      {
        ...base,
        ruleId: "gateway-to-financial",
        action: "allow",
        sourceZone: "PUBLIC_EDGE",
        destinationZone: "RESTRICTED_FINANCIAL",
        sourceService: "gateway",
        port: 443,
        reason: "Gateway financial processing flow"
      },
      {
        ...base,
        ruleId: "default-internal-deny",
        action: "deny",
        sourceZone: "*",
        destinationZone: "*",
        priority: -1e3,
        reason: "Default deny between service zones"
      }
    ];
    for (const rule of rules) this.policies.upsert(rule);
  }
};

// src/security/forensics.ts
var ForensicsService = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "cases", /* @__PURE__ */ new Map());
  }
  createCase(title, incidentId) {
    const forensicCase = {
      caseId: `case_${Random.id(12)}`,
      title,
      incidentId,
      status: "open",
      createdAt: this.now(),
      evidence: [],
      findings: []
    };
    this.cases.set(forensicCase.caseId, forensicCase);
    return cloneCase(forensicCase);
  }
  addEvidence(caseId, source, payload, retentionUntil) {
    const forensicCase = this.requireCase(caseId);
    if (forensicCase.status === "closed")
      throw new Error("Forensic case is closed");
    const item = {
      evidenceId: `ev_${Random.id(12)}`,
      source,
      capturedAt: this.now(),
      payload: cloneData(payload),
      integrityDigest: digest(payload),
      retentionUntil
    };
    forensicCase.evidence.push(item);
    return cloneEvidence(item);
  }
  addEvent(caseId, event) {
    return this.addEvidence(caseId, `siem:${event.eventId}`, {
      eventId: event.eventId,
      category: event.category,
      severity: event.severity,
      service: event.service,
      zone: event.zone,
      correlationId: event.correlationId,
      summary: event.summary,
      at: event.at
    });
  }
  addFinding(caseId, finding) {
    const forensicCase = this.requireCase(caseId);
    if (!forensicCase.findings.includes(finding))
      forensicCase.findings.push(finding);
  }
  verifyEvidence(caseId) {
    const forensicCase = this.requireCase(caseId);
    return forensicCase.evidence.map((item) => ({
      evidenceId: item.evidenceId,
      intact: item.integrityDigest === digest(item.payload)
    }));
  }
  closeCase(caseId) {
    this.requireCase(caseId).status = "closed";
  }
  listCases() {
    return [...this.cases.values()].map(cloneCase);
  }
  getCase(caseId) {
    const forensicCase = this.cases.get(caseId);
    return forensicCase ? cloneCase(forensicCase) : void 0;
  }
  requireCase(caseId) {
    const forensicCase = this.cases.get(caseId);
    if (!forensicCase) throw new Error(`Unknown forensic case: ${caseId}`);
    return forensicCase;
  }
};
function cloneCase(forensicCase) {
  return {
    ...forensicCase,
    evidence: forensicCase.evidence.map(cloneEvidence),
    findings: [...forensicCase.findings]
  };
}
function cloneEvidence(item) {
  return { ...item, payload: cloneData(item.payload) };
}
function cloneData(data) {
  return JSON.parse(JSON.stringify(data));
}
function digest(value) {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

// src/security/incident-response.ts
var ALLOWED = {
  DETECTED: ["TRIAGED", "CLOSED"],
  TRIAGED: ["INVESTIGATING", "CONTAINED", "CLOSED"],
  INVESTIGATING: ["CONFIRMED", "CONTAINED", "CLOSED"],
  CONFIRMED: ["CONTAINED", "CLOSED"],
  CONTAINED: ["REMEDIATING", "RECOVERING"],
  REMEDIATING: ["RECOVERING", "CONTAINED"],
  RECOVERING: ["RESOLVED", "CONTAINED"],
  RESOLVED: ["CLOSED"],
  CLOSED: []
};
var IncidentResponseService = class {
  constructor(now = () => Date.now(), callbacks = {}) {
    this.now = now;
    this.callbacks = callbacks;
    __publicField(this, "incidents", /* @__PURE__ */ new Map());
  }
  open(input) {
    const at = this.now();
    const incident = {
      incidentId: `inc_${Random.id(12)}`,
      title: input.title,
      severity: input.severity,
      service: input.service,
      zone: input.zone,
      correlationId: input.correlationId,
      status: "DETECTED",
      createdAt: at,
      updatedAt: at,
      evidenceIds: [...input.evidenceIds ?? []],
      actions: []
    };
    this.incidents.set(incident.incidentId, incident);
    return cloneIncident(incident);
  }
  transition(incidentId, next, action) {
    const incident = this.require(incidentId);
    if (!ALLOWED[incident.status].includes(next)) {
      throw new Error(
        `Invalid incident transition ${incident.status} -> ${next}`
      );
    }
    incident.status = next;
    incident.updatedAt = this.now();
    if (action) incident.actions.push(action);
    if (next === "CONTAINED") {
      this.callbacks.quarantine?.(incident.service);
      incident.actions.push(`service_quarantined:${incident.service}`);
    }
    if (next === "RECOVERING") {
      this.callbacks.release?.(incident.service);
      incident.actions.push(`service_released:${incident.service}`);
    }
    return cloneIncident(incident);
  }
  attachEvidence(incidentId, evidenceId) {
    const incident = this.require(incidentId);
    if (!incident.evidenceIds.includes(evidenceId))
      incident.evidenceIds.push(evidenceId);
    incident.updatedAt = this.now();
  }
  list() {
    return [...this.incidents.values()].map(cloneIncident);
  }
  get(incidentId) {
    const incident = this.incidents.get(incidentId);
    return incident ? cloneIncident(incident) : void 0;
  }
  require(incidentId) {
    const incident = this.incidents.get(incidentId);
    if (!incident) throw new Error(`Unknown incident: ${incidentId}`);
    return incident;
  }
};
function cloneIncident(incident) {
  return {
    ...incident,
    evidenceIds: [...incident.evidenceIds],
    actions: [...incident.actions]
  };
}

// src/security/security-lifecycle.ts
var SecurityLifecycle = class {
  constructor(now = () => Date.now(), soc) {
    this.now = now;
    this.soc = soc;
    __publicField(this, "results", []);
  }
  runChecks(input) {
    const at = this.now();
    const results = [
      this.result(
        "service-inventory",
        input.serviceCount >= 10,
        "Service inventory is complete",
        "monitor",
        "INTERNAL_SERVICES",
        at
      ),
      this.result(
        "policy-version",
        input.policyVersion > 1,
        "Security policy is versioned",
        "monitor",
        "INTERNAL_SERVICES",
        at
      ),
      this.result(
        "ledger-balance",
        input.ledgerBalanced,
        "Ledger consistency check",
        "ledger",
        "RESTRICTED_FINANCIAL",
        at
      ),
      this.result(
        "quarantine-review",
        input.quarantinedCount === 0,
        "Quarantine queue review",
        "monitor",
        "INTERNAL_SERVICES",
        at
      )
    ];
    this.results.push(...results);
    if (this.results.length > 250)
      this.results.splice(0, this.results.length - 250);
    for (const result of results) {
      if (result.status !== "passed") {
        this.soc?.ingest({
          category: "configuration",
          severity: result.status === "failed" ? "high" : "medium",
          service: result.service,
          zone: result.zone,
          summary: result.summary,
          state: result.status
        });
      }
    }
    return results.map((result) => ({ ...result }));
  }
  getResults() {
    return this.results.map((result) => ({ ...result }));
  }
  result(checkId, passed, summary, service2, zone, at) {
    return {
      checkId,
      at,
      status: passed ? "passed" : "failed",
      summary,
      service: service2,
      zone
    };
  }
};

// src/security/security-policy.ts
var SecurityPolicyEngine = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "rules", /* @__PURE__ */ new Map());
    __publicField(this, "changes", []);
    __publicField(this, "policyVersion", 1);
  }
  upsert(rule) {
    if (!rule.ruleId.trim()) throw new Error("Policy rule id is required");
    if (!Number.isSafeInteger(rule.priority)) {
      throw new Error("Policy priority must be a safe integer");
    }
    if (rule.port !== void 0 && (!Number.isInteger(rule.port) || rule.port < 1 || rule.port > 65535)) {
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
      reason: rule.reason
    });
    this.trimChanges();
    return { ...next };
  }
  remove(ruleId, reason) {
    if (!this.rules.delete(ruleId)) return;
    const version = ++this.policyVersion;
    this.changes.push({
      at: this.now(),
      action: "removed",
      ruleId,
      version,
      reason
    });
    this.trimChanges();
  }
  decide(request) {
    const at = request.at ?? this.now();
    const matching = [...this.rules.values()].filter(
      (rule2) => rule2.enabled && isActive(rule2, at) && matches(rule2, request)
    ).sort(
      (left, right) => right.priority - left.priority || right.version - left.version
    );
    const rule = matching[0];
    if (!rule) {
      return {
        allowed: false,
        reason: "default_deny",
        policyVersion: this.policyVersion
      };
    }
    return {
      allowed: rule.action === "allow",
      reason: rule.reason,
      ruleId: rule.ruleId,
      policyVersion: this.policyVersion
    };
  }
  list() {
    return [...this.rules.values()].map((rule) => ({ ...rule }));
  }
  getChanges() {
    return this.changes.map((change) => ({ ...change }));
  }
  getVersion() {
    return this.policyVersion;
  }
  trimChanges() {
    if (this.changes.length > 250)
      this.changes.splice(0, this.changes.length - 250);
  }
};
function isActive(rule, at) {
  return (rule.validFrom === void 0 || rule.validFrom <= at) && (rule.expiresAt === void 0 || rule.expiresAt > at);
}
function matches(rule, request) {
  return matchesValue(rule.sourceZone, request.sourceZone) && matchesValue(rule.destinationZone, request.destinationZone) && (!rule.sourceService || rule.sourceService === request.sourceService) && (!rule.destinationService || rule.destinationService === request.destinationService) && (rule.port === void 0 || rule.port === request.port);
}
function matchesValue(expected, actual) {
  return expected === "*" || expected === actual;
}

// src/security/siem.ts
var SecurityOperationsCenter = class {
  constructor(now = () => Date.now(), onAlert) {
    this.now = now;
    this.onAlert = onAlert;
    __publicField(this, "events", []);
    __publicField(this, "alerts", []);
    __publicField(this, "maxEntries", 500);
  }
  ingest(input) {
    const event = {
      ...input,
      eventId: `sec_${Random.id(14)}`,
      at: input.at ?? this.now(),
      evidence: [...input.evidence ?? []],
      status: "observed",
      data: input.data ? cloneData2(input.data) : void 0
    };
    this.events.push(event);
    this.trim(this.events);
    this.correlate(event);
    return cloneEvent(event);
  }
  markSuspicious(eventId, evidence) {
    const event = this.requireEvent(eventId);
    event.status = "suspicious";
    if (!event.evidence.includes(evidence)) event.evidence.push(evidence);
    return cloneEvent(event);
  }
  confirm(eventId, evidence) {
    const event = this.requireEvent(eventId);
    event.status = "confirmed";
    if (!event.evidence.includes(evidence)) event.evidence.push(evidence);
    return cloneEvent(event);
  }
  resolve(eventId) {
    const event = this.requireEvent(eventId);
    event.status = "resolved";
    return cloneEvent(event);
  }
  listEvents(filter = {}) {
    return this.events.filter(
      (event) => (!filter.category || event.category === filter.category) && (!filter.service || event.service === filter.service) && (!filter.severity || event.severity === filter.severity) && (!filter.status || event.status === filter.status) && (!filter.correlationId || event.correlationId === filter.correlationId)
    ).map(cloneEvent);
  }
  listAlerts() {
    return this.alerts.map((alert) => ({
      ...alert,
      eventIds: [...alert.eventIds]
    }));
  }
  acknowledge(alertId) {
    const alert = this.alerts.find((entry) => entry.alertId === alertId);
    if (!alert) throw new Error(`Unknown security alert: ${alertId}`);
    alert.status = "acknowledged";
  }
  closeAlert(alertId) {
    const alert = this.alerts.find((entry) => entry.alertId === alertId);
    if (!alert) throw new Error(`Unknown security alert: ${alertId}`);
    alert.status = "closed";
  }
  getStatus() {
    return {
      eventCount: this.events.length,
      openAlertCount: this.alerts.filter((alert) => alert.status !== "closed").length,
      categories: [...new Set(this.events.map((event) => event.category))]
    };
  }
  clear() {
    this.events.length = 0;
    this.alerts.length = 0;
  }
  correlate(event) {
    const related = this.events.filter(
      (candidate) => event.correlationId && candidate.correlationId === event.correlationId || candidate.service === event.service && Math.abs(candidate.at - event.at) <= 3e4
    );
    const hasConfirmedSignal = related.some(
      (candidate) => candidate.status === "confirmed"
    );
    const shouldAlert = event.severity === "high" || event.severity === "critical" || related.filter((candidate) => candidate.category === event.category).length >= 3;
    if (!shouldAlert) return;
    const code = hasConfirmedSignal ? "confirmed_security_incident" : `correlated_${event.category}`;
    const existing = this.alerts.find(
      (alert2) => alert2.status !== "closed" && alert2.code === code && alert2.correlationId === event.correlationId
    );
    if (existing) {
      for (const candidate of related) {
        if (!existing.eventIds.includes(candidate.eventId))
          existing.eventIds.push(candidate.eventId);
      }
      return;
    }
    const alert = {
      alertId: `alert_${Random.id(12)}`,
      code,
      severity: event.severity,
      message: `Security correlation detected for ${event.service}: ${event.summary}`,
      correlationId: event.correlationId,
      eventIds: related.map((candidate) => candidate.eventId),
      status: "open",
      createdAt: this.now()
    };
    this.alerts.push(alert);
    this.trim(this.alerts);
    this.onAlert?.({ ...alert, eventIds: [...alert.eventIds] });
  }
  requireEvent(eventId) {
    const event = this.events.find((entry) => entry.eventId === eventId);
    if (!event) throw new Error(`Unknown security event: ${eventId}`);
    return event;
  }
  trim(items) {
    if (items.length > this.maxEntries)
      items.splice(0, items.length - this.maxEntries);
  }
};
function cloneEvent(event) {
  return {
    ...event,
    evidence: [...event.evidence],
    data: event.data ? cloneData2(event.data) : void 0
  };
}
function cloneData2(data) {
  return JSON.parse(JSON.stringify(data));
}

// src/persistence/hackhub-save-store.ts
var import_hackhub_content_sdk2 = require("@hotbunny/hackhub-content-sdk");
var SaveStateStore = class {
  constructor(namespace = "hackpay.phase5") {
    this.namespace = namespace;
  }
  get(key) {
    return import_hackhub_content_sdk2.SaveStorage.get(`${this.namespace}.${key}`);
  }
  set(key, value) {
    import_hackhub_content_sdk2.SaveStorage.set(`${this.namespace}.${key}`, clone(value));
  }
  remove(key) {
    import_hackhub_content_sdk2.SaveStorage.remove(`${this.namespace}.${key}`);
  }
};
function clone(value) {
  return JSON.parse(JSON.stringify(value));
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

// src/enterprise/maintenance.ts
var MaintenanceService = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "windows", /* @__PURE__ */ new Map());
  }
  schedule(input) {
    if (input.endsAt <= input.startsAt)
      throw new Error("Maintenance end must be after start");
    const window = {
      ...input,
      maintenanceId: `maint_${Random.id(10)}`,
      status: "scheduled"
    };
    this.windows.set(window.maintenanceId, window);
    return { ...window };
  }
  refresh() {
    const at = this.now();
    for (const window of this.windows.values()) {
      if (window.status === "cancelled" || window.status === "completed")
        continue;
      if (at >= window.endsAt) window.status = "completed";
      else if (at >= window.startsAt) window.status = "active";
    }
    return this.list();
  }
  cancel(maintenanceId) {
    const window = this.windows.get(maintenanceId);
    if (!window)
      throw new Error(`Unknown maintenance window: ${maintenanceId}`);
    if (window.status === "completed")
      throw new Error("Completed maintenance cannot be cancelled");
    window.status = "cancelled";
  }
  list() {
    return [...this.windows.values()].map((window) => ({ ...window }));
  }
  exportState() {
    return this.list();
  }
  restoreState(windows) {
    this.windows.clear();
    for (const window of windows.slice(-100)) {
      if (window.maintenanceId && window.serviceId && window.endsAt > window.startsAt) {
        this.windows.set(window.maintenanceId, { ...window });
      }
    }
  }
};

// src/enterprise/company.ts
var EnterpriseRegistry = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "employees", /* @__PURE__ */ new Map());
    __publicField(this, "services", /* @__PURE__ */ new Map());
    __publicField(this, "activities", []);
    this.registerDefaultEmployees();
  }
  registerService(definition) {
    if (this.services.has(definition.serviceId)) return;
    this.services.set(definition.serviceId, {
      serviceId: definition.serviceId,
      hostname: definition.hostname,
      zone: definition.zone,
      version: definition.version,
      deployedAt: this.now(),
      configurationVersion: 1,
      compatibility: [...definition.dependencies],
      integrity: "verified",
      maintenanceStatus: "none",
      status: "online",
      securityState: "normal",
      dependencies: [...definition.dependencies],
      capacity: definition.capacity,
      queueDepth: 0,
      activeRequests: 0,
      updatedAt: this.now(),
      history: [
        {
          changeId: "change_1",
          type: "registered",
          actor: "system",
          at: this.now(),
          to: definition.version,
          description: "Service registered in the virtual enterprise"
        }
      ]
    });
  }
  registerEmployee(employee) {
    if (this.employees.has(employee.employeeId)) {
      throw new Error(`Employee already registered: ${employee.employeeId}`);
    }
    this.employees.set(employee.employeeId, cloneEmployee(employee));
  }
  listEmployees() {
    return [...this.employees.values()].map(cloneEmployee);
  }
  getEmployee(employeeId) {
    const employee = this.employees.get(employeeId);
    return employee ? cloneEmployee(employee) : void 0;
  }
  listServices() {
    return [...this.services.values()].map(cloneService);
  }
  getService(serviceId) {
    const service2 = this.services.get(serviceId);
    return service2 ? cloneService(service2) : void 0;
  }
  updateService(serviceId, patch) {
    const service2 = this.services.get(serviceId);
    if (!service2) throw new Error(`Unknown enterprise service: ${serviceId}`);
    Object.assign(service2, patch, { updatedAt: this.now() });
    this.addHistory(
      service2,
      patch.version ? "version" : "status",
      "system",
      "Service state synchronized"
    );
    return cloneService(service2);
  }
  deployVersion(serviceId, version, actor, compatibility = []) {
    const service2 = this.requireService(serviceId);
    if (!version.trim() || version === service2.version)
      throw new Error("A new service version is required");
    const previous = service2.version;
    service2.previousVersion = previous;
    service2.version = version;
    service2.deployedAt = this.now();
    service2.compatibility = [...compatibility];
    service2.integrity = "verified";
    service2.updatedAt = this.now();
    this.addHistory(
      service2,
      "version",
      actor,
      `Deployed ${version}`,
      previous,
      version
    );
    return cloneService(service2);
  }
  rollback(serviceId, actor) {
    const service2 = this.requireService(serviceId);
    if (!service2.previousVersion)
      throw new Error("No previous service version available");
    const current = service2.version;
    service2.version = service2.previousVersion;
    service2.previousVersion = current;
    service2.deployedAt = this.now();
    service2.integrity = "review_required";
    service2.updatedAt = this.now();
    this.addHistory(
      service2,
      "rollback",
      actor,
      `Rolled back to ${service2.version}`,
      current,
      service2.version
    );
    return cloneService(service2);
  }
  updateConfiguration(serviceId, actor, description) {
    const service2 = this.requireService(serviceId);
    service2.configurationVersion += 1;
    service2.updatedAt = this.now();
    this.addHistory(service2, "configuration", actor, description);
    return cloneService(service2);
  }
  restart(serviceId, actor) {
    const service2 = this.requireService(serviceId);
    service2.status = "online";
    service2.updatedAt = this.now();
    this.addHistory(
      service2,
      "restart",
      actor,
      "Service restarted after maintenance"
    );
    return cloneService(service2);
  }
  getHistory(serviceId) {
    return [...this.requireService(serviceId).history].map((entry) => ({
      ...entry
    }));
  }
  recordActivity(input) {
    const activity = {
      ...input,
      activityId: `activity_${this.activities.length + 1}`,
      at: this.now()
    };
    this.activities.push(activity);
    if (this.activities.length > 250) this.activities.shift();
    return { ...activity };
  }
  listActivities() {
    return this.activities.map((activity) => ({ ...activity }));
  }
  exportState() {
    return {
      employees: this.listEmployees(),
      services: this.listServices(),
      activities: this.listActivities()
    };
  }
  restoreState(state) {
    if (!state || !Array.isArray(state.employees) || !Array.isArray(state.services))
      return;
    this.employees.clear();
    this.services.clear();
    this.activities.length = 0;
    for (const employee of state.employees.slice(-100))
      this.employees.set(employee.employeeId, cloneEmployee(employee));
    for (const service2 of state.services.slice(-100))
      this.services.set(service2.serviceId, cloneService(service2));
    for (const activity of state.activities.slice(-250))
      this.activities.push({ ...activity });
  }
  registerDefaultEmployees() {
    const employees = [
      {
        employeeId: "emp_finance_01",
        name: "Mira Vogt",
        department: "Finance",
        role: "Settlement Analyst",
        responsibilities: ["ledger reconciliation", "refund review"],
        assignedServices: ["ledger", "settlement"],
        permissions: ["ledger:read", "settlement:review"],
        workHours: { start: 8, end: 17 },
        availability: "available"
      },
      {
        employeeId: "emp_security_01",
        name: "Jonas Kaya",
        department: "Cybersecurity",
        role: "Incident Responder",
        responsibilities: ["alert triage", "forensic review"],
        assignedServices: ["monitor", "logs", "backup"],
        permissions: ["security:read", "incident:triage", "forensics:read"],
        workHours: { start: 7, end: 19 },
        availability: "available"
      },
      {
        employeeId: "emp_infra_01",
        name: "Lena Hartmann",
        department: "Infrastructure",
        role: "Network Administrator",
        responsibilities: ["service health", "maintenance windows"],
        assignedServices: ["gateway", "auth", "queue"],
        permissions: ["network:read", "maintenance:manage"],
        workHours: { start: 9, end: 18 },
        availability: "busy",
        currentTask: "Reviewing gateway firewall posture"
      },
      {
        employeeId: "emp_support_01",
        name: "Emil Santos",
        department: "Customer Support",
        role: "Payment Support Specialist",
        responsibilities: ["merchant tickets", "checkout assistance"],
        assignedServices: ["gateway", "payments"],
        permissions: ["ticket:read", "ticket:update"],
        workHours: { start: 10, end: 19 },
        availability: "available"
      }
    ];
    for (const employee of employees) this.registerEmployee(employee);
  }
  requireService(serviceId) {
    const service2 = this.services.get(serviceId);
    if (!service2) throw new Error(`Unknown enterprise service: ${serviceId}`);
    return service2;
  }
  addHistory(service2, type, actor, description, from, to) {
    service2.history.push({
      changeId: `change_${service2.history.length + 1}`,
      type,
      actor,
      at: this.now(),
      from,
      to,
      description
    });
    if (service2.history.length > 50) service2.history.shift();
  }
};
function cloneEmployee(employee) {
  return {
    ...employee,
    responsibilities: [...employee.responsibilities],
    assignedServices: [...employee.assignedServices],
    permissions: [...employee.permissions],
    workHours: { ...employee.workHours }
  };
}
function cloneService(service2) {
  return {
    ...service2,
    dependencies: [...service2.dependencies],
    compatibility: [...service2.compatibility],
    history: service2.history.map((entry) => ({ ...entry }))
  };
}

// src/enterprise/tickets.ts
var SupportTicketService = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "tickets", /* @__PURE__ */ new Map());
  }
  create(input) {
    const at = this.now();
    const ticket = {
      ...input,
      ticketId: `tkt_${Random.id(12)}`,
      status: "open",
      createdAt: at,
      updatedAt: at,
      history: [{ at, actor: input.reporter, action: "created" }]
    };
    this.tickets.set(ticket.ticketId, ticket);
    return cloneTicket(ticket);
  }
  createFromSecurityAlert(alertId, serviceId, correlationId) {
    return this.create({
      title: `Security alert ${alertId} requires review`,
      category: "security",
      priority: "P2",
      reporter: "security-automation",
      serviceId,
      correlationId
    });
  }
  assign(ticketId, employeeId, actor) {
    const ticket = this.require(ticketId);
    ticket.assignee = employeeId;
    return this.append(ticket, actor, `assigned:${employeeId}`);
  }
  transition(ticketId, status, actor) {
    const ticket = this.require(ticketId);
    ticket.status = status;
    return this.append(ticket, actor, `status:${status}`);
  }
  list() {
    return [...this.tickets.values()].map(cloneTicket);
  }
  get(ticketId) {
    const ticket = this.tickets.get(ticketId);
    return ticket ? cloneTicket(ticket) : void 0;
  }
  exportState() {
    return this.list();
  }
  restoreState(tickets) {
    this.tickets.clear();
    for (const ticket of tickets.slice(-250)) {
      if (ticket.ticketId && ticket.reporter && Array.isArray(ticket.history)) {
        this.tickets.set(ticket.ticketId, cloneTicket(ticket));
      }
    }
  }
  require(ticketId) {
    const ticket = this.tickets.get(ticketId);
    if (!ticket) throw new Error(`Unknown support ticket: ${ticketId}`);
    return ticket;
  }
  append(ticket, actor, action) {
    ticket.updatedAt = this.now();
    ticket.history.push({ at: ticket.updatedAt, actor, action });
    return cloneTicket(ticket);
  }
};
function cloneTicket(ticket) {
  return {
    ...ticket,
    history: ticket.history.map((entry) => ({ ...entry }))
  };
}

// src/gameplay/operations.ts
var OperationService = class {
  constructor(now = () => Date.now(), store) {
    this.now = now;
    this.store = store;
    __publicField(this, "operations", /* @__PURE__ */ new Map());
    for (const operation of store?.load() ?? []) {
      this.operations.set(operation.operationId, cloneOperation(operation));
    }
  }
  create(input) {
    if (input.expiresAt <= this.now())
      throw new Error("Operation expiry must be in the future");
    if (!Number.isSafeInteger(input.resourceBudget) || input.resourceBudget <= 0) {
      throw new Error("Operation budget must be positive");
    }
    const operation = {
      operationId: `op_${Random.id(14)}`,
      playerIdentityId: input.playerIdentityId,
      resourceIds: [...input.resourceIds],
      prerequisites: [...input.prerequisites ?? []],
      evidenceIds: [],
      state: "planned",
      lastActivityAt: this.now(),
      expiresAt: input.expiresAt,
      resourceBudget: input.resourceBudget,
      resourceConsumed: 0,
      riskBudget: input.riskBudget ?? input.resourceBudget,
      riskConsumed: 0,
      stateVersion: 1,
      observations: [],
      jobIds: [],
      dependencies: [...input.dependencies ?? []],
      progress: 0,
      impacts: [],
      completionConditions: [...input.completionConditions ?? []],
      effects: []
    };
    this.operations.set(operation.operationId, operation);
    this.persist();
    return cloneOperation(operation);
  }
  start(operationId) {
    const operation = this.require(operationId);
    if (operation.state !== "planned" && operation.state !== "paused") {
      throw new Error(`Operation cannot start from ${operation.state}`);
    }
    operation.state = "active";
    operation.startedAt ?? (operation.startedAt = this.now());
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  resume(operationId) {
    const operation = this.require(operationId);
    this.requireState(operation, [
      "suspended",
      "degraded",
      "under_review",
      "paused"
    ]);
    operation.state = "active";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  research(operationId) {
    const operation = this.require(operationId);
    this.requireState(operation, ["planned", "research"]);
    operation.state = "research";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  monitor(operationId) {
    const operation = this.require(operationId);
    this.requireState(operation, ["active", "monitoring"]);
    operation.state = "monitoring";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  degrade(operationId, reason) {
    const operation = this.require(operationId);
    this.requireState(operation, ["active", "monitoring"]);
    operation.state = "degraded";
    operation.effects.push(`degraded:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  suspend(operationId, reason) {
    const operation = this.require(operationId);
    this.requireState(operation, [
      "active",
      "monitoring",
      "degraded",
      "paused"
    ]);
    operation.state = "suspended";
    operation.effects.push(`suspended:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  review(operationId) {
    const operation = this.require(operationId);
    this.requireState(operation, ["degraded", "suspended", "contained"]);
    operation.state = "under_review";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  addEvidence(operationId, evidenceId) {
    const operation = this.require(operationId);
    if (!operation.evidenceIds.includes(evidenceId))
      operation.evidenceIds.push(evidenceId);
    operation.lastActivityAt = this.now();
    return cloneOperation(operation);
  }
  consume(operationId, amount, effect) {
    const operation = this.require(operationId);
    if (operation.state !== "active")
      throw new Error("Only active operations can consume resources");
    if (!Number.isSafeInteger(amount) || amount <= 0 || operation.resourceConsumed + amount > operation.resourceBudget) {
      throw new Error("Operation resource budget exceeded");
    }
    operation.resourceConsumed += amount;
    operation.effects.push(effect);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  consumeRisk(operationId, amount, reason) {
    const operation = this.require(operationId);
    if (!Number.isSafeInteger(amount) || amount <= 0 || operation.riskConsumed + amount > operation.riskBudget) {
      throw new Error("Operation risk budget exceeded");
    }
    operation.riskConsumed += amount;
    operation.effects.push(`risk:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  addObservation(operationId, observation) {
    const operation = this.require(operationId);
    if (!operation.observations.includes(observation))
      operation.observations.push(observation);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  attachJob(operationId, jobId) {
    const operation = this.require(operationId);
    if (!operation.jobIds.includes(jobId)) operation.jobIds.push(jobId);
    this.touch(operation);
    return cloneOperation(operation);
  }
  setProgress(operationId, progress) {
    const operation = this.require(operationId);
    if (!Number.isInteger(progress) || progress < 0 || progress > 100) {
      throw new Error("Operation progress must be an integer from 0 to 100");
    }
    operation.progress = progress;
    this.touch(operation);
    return cloneOperation(operation);
  }
  recordImpact(operationId, impact) {
    const operation = this.require(operationId);
    if (!operation.impacts.includes(impact)) operation.impacts.push(impact);
    this.touch(operation);
    return cloneOperation(operation);
  }
  pause(operationId, reason) {
    const operation = this.require(operationId);
    if (operation.state !== "active")
      throw new Error("Only active operations can be paused");
    operation.state = "paused";
    operation.effects.push(`paused:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  contain(operationId, reason) {
    const operation = this.require(operationId);
    operation.state = "contained";
    operation.effects.push(`contained:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  complete(operationId) {
    const operation = this.require(operationId);
    if (operation.state !== "active" && operation.state !== "contained") {
      throw new Error("Only active or contained operations can complete");
    }
    operation.state = "completed";
    operation.lastActivityAt = this.now();
    operation.progress = 100;
    this.touch(operation);
    return cloneOperation(operation);
  }
  archive(operationId) {
    const operation = this.require(operationId);
    this.requireState(operation, ["completed", "expired", "cancelled"]);
    operation.state = "archived";
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  cancel(operationId, reason) {
    const operation = this.require(operationId);
    if (["completed", "expired", "archived", "cancelled"].includes(
      operation.state
    )) {
      throw new Error(`Operation cannot be cancelled from ${operation.state}`);
    }
    operation.state = "cancelled";
    operation.effects.push(`cancelled:${reason}`);
    operation.lastActivityAt = this.now();
    this.touch(operation);
    return cloneOperation(operation);
  }
  refresh() {
    const at = this.now();
    for (const operation of this.operations.values()) {
      if (operation.expiresAt <= at && [
        "planned",
        "research",
        "active",
        "monitoring",
        "degraded",
        "suspended",
        "paused",
        "under_review"
      ].includes(operation.state)) {
        operation.state = "expired";
        operation.stateVersion += 1;
      }
    }
    this.persist();
    return this.list();
  }
  list() {
    return [...this.operations.values()].map(cloneOperation);
  }
  require(operationId) {
    const operation = this.operations.get(operationId);
    if (!operation)
      throw new Error(`Unknown virtual operation: ${operationId}`);
    return operation;
  }
  requireState(operation, states) {
    if (!states.includes(operation.state)) {
      throw new Error(`Operation cannot transition from ${operation.state}`);
    }
  }
  touch(operation) {
    operation.stateVersion += 1;
    this.persist();
  }
  persist() {
    this.store?.save(this.list());
  }
};
function cloneOperation(operation) {
  return {
    ...operation,
    resourceIds: [...operation.resourceIds],
    prerequisites: [...operation.prerequisites],
    evidenceIds: [...operation.evidenceIds],
    observations: [...operation.observations],
    jobIds: [...operation.jobIds],
    dependencies: [...operation.dependencies],
    impacts: [...operation.impacts],
    completionConditions: [...operation.completionConditions],
    effects: [...operation.effects]
  };
}

// src/gameplay/payment-sandbox.ts
var PaymentSandboxService = class {
  constructor(now = () => Date.now(), soc) {
    this.now = now;
    this.soc = soc;
    __publicField(this, "payments", /* @__PURE__ */ new Map());
  }
  create(input) {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Sandbox amount is invalid");
    const payment = {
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
      queuePosition: this.payments.size + 1
    };
    this.payments.set(payment.sandboxPaymentId, payment);
    return clonePayment(payment);
  }
  injectAnomaly(paymentId, anomaly, value) {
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
      data: { sandboxPaymentId: payment.sandboxPaymentId }
    });
    return clonePayment(payment);
  }
  restore(paymentId) {
    const payment = this.require(paymentId);
    if (payment.state !== "quarantined")
      throw new Error("Only quarantined sandbox payments can be restored");
    payment.state = "restored";
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }
  authorize(paymentId) {
    const payment = this.require(paymentId);
    if (payment.state !== "created" && payment.state !== "restored") {
      throw new Error("Sandbox payment is not ready for authorization");
    }
    payment.state = "authorized";
    payment.authorizationId ?? (payment.authorizationId = `sandbox_auth_${Random.id(10)}`);
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }
  process(paymentId) {
    const payment = this.require(paymentId);
    if (payment.state !== "authorized")
      throw new Error("Sandbox payment is not authorized");
    payment.state = "processing";
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }
  settle(paymentId) {
    const payment = this.require(paymentId);
    if (payment.state !== "processing")
      throw new Error("Sandbox payment is not processing");
    payment.state = "settled";
    payment.settlementId ?? (payment.settlementId = `sandbox_settle_${Random.id(10)}`);
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }
  reconcile(paymentId) {
    const payment = this.require(paymentId);
    const reasons = [];
    if (payment.expectedRecipient !== payment.observedRecipient)
      reasons.push("recipient_mismatch");
    if (payment.expectedAmount !== payment.observedAmount)
      reasons.push("amount_mismatch");
    if (payment.anomalies.length) reasons.push(...payment.anomalies);
    return { balanced: reasons.length === 0, reasons: [...new Set(reasons)] };
  }
  complete(paymentId) {
    const payment = this.require(paymentId);
    if (payment.state !== "created" && payment.state !== "restored" && payment.state !== "settled") {
      throw new Error("Sandbox payment is not ready to complete");
    }
    payment.state = "completed";
    payment.updatedAt = this.now();
    return clonePayment(payment);
  }
  list() {
    return [...this.payments.values()].map(clonePayment);
  }
  require(paymentId) {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error(`Unknown sandbox payment: ${paymentId}`);
    return payment;
  }
};
function clonePayment(payment) {
  return { ...payment, anomalies: [...payment.anomalies] };
}

// src/persistence/migrations.ts
var CURRENT_STATE_SCHEMA = 1;
function migrateState(value, fallback, now) {
  if (!value || typeof value !== "object") {
    return {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: now,
      data: fallback
    };
  }
  const candidate = value;
  if (candidate.schemaVersion === void 0) {
    return {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: now,
      data: candidate.data ?? value
    };
  }
  if (candidate.schemaVersion !== CURRENT_STATE_SCHEMA) {
    throw new Error(
      `Unsupported HackPay state schema: ${candidate.schemaVersion}`
    );
  }
  return {
    schemaVersion: CURRENT_STATE_SCHEMA,
    savedAt: typeof candidate.savedAt === "number" ? candidate.savedAt : now,
    data: candidate.data ?? fallback
  };
}

// src/gameplay/rewards.ts
var GameplayRewardLedger = class {
  constructor(now = () => Date.now(), store, key = "rewards") {
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "rewards", /* @__PURE__ */ new Map());
    for (const reward of store?.get(key) ?? []) {
      if (reward.rewardId && reward.operationId)
        this.rewards.set(reward.rewardId, { ...reward });
    }
  }
  claim(input) {
    const existing = [...this.rewards.values()].find(
      (reward2) => reward2.operationId === input.operationId && reward2.playerIdentityId === input.playerIdentityId
    );
    if (existing) return { ...existing };
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Reward amount is invalid");
    const reward = {
      ...input,
      rewardId: `reward_${this.rewards.size + 1}`,
      claimedAt: this.now()
    };
    this.rewards.set(reward.rewardId, reward);
    this.persist();
    return { ...reward };
  }
  list() {
    return [...this.rewards.values()].map((reward) => ({ ...reward }));
  }
  persist() {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.list()
    });
  }
};

// src/gameplay/virtual-assets.ts
var VirtualAssetRegistry = class {
  constructor(now = () => Date.now()) {
    this.now = now;
    __publicField(this, "assets", /* @__PURE__ */ new Map());
    __publicField(this, "maxAssets", 500);
  }
  create(input) {
    const asset = {
      ...input,
      resourceId: input.resourceId ?? `vres_${Random.id(12)}`,
      lifecycle: "active",
      policy: [...new Set(input.policy)],
      dependencies: [...new Set(input.dependencies)],
      interactions: [...new Set(input.interactions)],
      state: { ...input.state },
      updatedAt: this.now()
    };
    this.assets.set(asset.resourceId, asset);
    while (this.assets.size > this.maxAssets)
      this.assets.delete(this.assets.keys().next().value);
    return cloneAsset(asset);
  }
  update(resourceId, patch) {
    const asset = this.require(resourceId);
    Object.assign(asset, patch, { updatedAt: this.now() });
    return cloneAsset(asset);
  }
  canInteract(resourceId, interaction) {
    const asset = this.require(resourceId);
    return asset.lifecycle !== "retired" && asset.interactions.includes(interaction);
  }
  get(resourceId) {
    const asset = this.assets.get(resourceId);
    return asset ? cloneAsset(asset) : void 0;
  }
  list() {
    return [...this.assets.values()].map(cloneAsset);
  }
  exportState() {
    return this.list();
  }
  restore(assets) {
    this.assets.clear();
    for (const asset of assets.slice(-this.maxAssets)) {
      if (asset.resourceId && asset.ownerIdentityId && asset.zone)
        this.assets.set(asset.resourceId, cloneAsset(asset));
    }
  }
  require(resourceId) {
    const asset = this.assets.get(resourceId);
    if (!asset) throw new Error(`Unknown virtual resource: ${resourceId}`);
    return asset;
  }
};
function cloneAsset(asset) {
  return {
    ...asset,
    policy: [...asset.policy],
    dependencies: [...asset.dependencies],
    interactions: [...asset.interactions],
    state: { ...asset.state }
  };
}

// src/gameplay/operation-store.ts
var OperationStore = class {
  constructor(store, key = "operations", now = () => Date.now()) {
    this.store = store;
    this.now = now;
    __publicField(this, "key");
    __publicField(this, "maxOperations", 250);
    this.key = key;
  }
  load() {
    const raw = this.store.get(this.key);
    if (!raw) return [];
    const envelope = migrateState(raw, [], this.now());
    if (!Array.isArray(envelope.data)) return [];
    return envelope.data.filter(isOperation).slice(-this.maxOperations).map(normalizeOperation);
  }
  save(operations) {
    this.store.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: operations.slice(-this.maxOperations)
    });
  }
};
function normalizeOperation(operation) {
  return {
    ...operation,
    riskBudget: operation.riskBudget ?? operation.resourceBudget,
    riskConsumed: operation.riskConsumed ?? 0,
    stateVersion: operation.stateVersion ?? 1,
    observations: operation.observations ?? [],
    jobIds: operation.jobIds ?? [],
    dependencies: operation.dependencies ?? [],
    progress: operation.progress ?? 0,
    impacts: operation.impacts ?? [],
    completionConditions: operation.completionConditions ?? [],
    effects: operation.effects ?? [],
    evidenceIds: operation.evidenceIds ?? [],
    prerequisites: operation.prerequisites ?? []
  };
}
function isOperation(value) {
  if (!value || typeof value !== "object") return false;
  const operation = value;
  return typeof operation.operationId === "string" && typeof operation.playerIdentityId === "string" && typeof operation.state === "string" && typeof operation.expiresAt === "number" && typeof operation.resourceBudget === "number" && typeof operation.resourceConsumed === "number";
}

// src/player-tools/job-manager.ts
var VirtualJobManager = class {
  constructor(now = () => Date.now(), store, key = "jobs") {
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "jobs", /* @__PURE__ */ new Map());
    __publicField(this, "maxJobs", 250);
    const raw = store?.get(key);
    const state = raw ? migrateState(raw, { jobs: [] }, this.now()) : void 0;
    for (const job of state?.data.jobs ?? []) {
      if (isJob(job)) this.jobs.set(job.jobId, cloneJob(job));
    }
  }
  create(input) {
    if (input.firstRunAt <= this.now())
      throw new Error("Job must start in the future");
    if (!Number.isSafeInteger(input.runtimeBudget) || input.runtimeBudget <= 0) {
      throw new Error("Job runtime budget must be positive");
    }
    if (input.kind === "periodic" && (!input.intervalMs || input.intervalMs <= 0)) {
      throw new Error("Periodic jobs require a positive interval");
    }
    const job = {
      jobId: `job_${Random.id(12)}`,
      ownerIdentityId: input.ownerIdentityId,
      permissions: [...new Set(input.permissions)],
      operationId: input.operationId,
      kind: input.kind,
      state: "scheduled",
      createdAt: this.now(),
      nextRunAt: input.firstRunAt,
      intervalMs: input.intervalMs,
      runtimeBudget: input.runtimeBudget,
      runtimeConsumed: 0,
      maxRuns: input.maxRuns,
      runCount: 0,
      expiresAt: input.expiresAt,
      eventType: input.eventType,
      failures: []
    };
    this.jobs.set(job.jobId, job);
    this.trimAndPersist();
    return cloneJob(job);
  }
  due(at = this.now()) {
    const due = [];
    for (const job of this.jobs.values()) {
      if (job.state !== "scheduled" && job.state !== "restored") continue;
      if (job.expiresAt !== void 0 && job.expiresAt <= at) {
        job.state = "expired";
        continue;
      }
      if (job.nextRunAt !== void 0 && job.nextRunAt <= at) {
        job.state = "running";
        job.startedAt ?? (job.startedAt = at);
        due.push(cloneJob(job));
      }
    }
    this.persist();
    return due;
  }
  complete(jobId, runtimeUnits, at = this.now()) {
    const job = this.require(jobId);
    if (job.state !== "running")
      throw new Error("Only running jobs can complete");
    if (!Number.isSafeInteger(runtimeUnits) || runtimeUnits <= 0 || job.runtimeConsumed + runtimeUnits > job.runtimeBudget) {
      throw new Error("Job runtime budget exceeded");
    }
    job.runtimeConsumed += runtimeUnits;
    job.runCount += 1;
    job.lastRunAt = at;
    if (job.maxRuns !== void 0 && job.runCount >= job.maxRuns) {
      job.state = "completed";
      job.nextRunAt = void 0;
    } else if (job.kind === "periodic") {
      job.state = "scheduled";
      job.nextRunAt = at + job.intervalMs;
    } else {
      job.state = "completed";
      job.nextRunAt = void 0;
    }
    this.persist();
    return cloneJob(job);
  }
  fail(jobId, reason, at = this.now()) {
    const job = this.require(jobId);
    if (job.state !== "running") throw new Error("Only running jobs can fail");
    job.state = "failed";
    job.lastRunAt = at;
    job.failures.push(reason);
    if (job.failures.length > 10) job.failures.shift();
    this.persist();
    return cloneJob(job);
  }
  pause(jobId) {
    const job = this.require(jobId);
    if (job.state !== "scheduled" && job.state !== "restored")
      throw new Error("Only scheduled jobs can pause");
    job.state = "paused";
    this.persist();
    return cloneJob(job);
  }
  restore(jobId) {
    const job = this.require(jobId);
    if (job.state !== "failed" && job.state !== "paused")
      throw new Error("Job cannot be restored from its current state");
    job.state = "restored";
    job.nextRunAt ?? (job.nextRunAt = this.now());
    this.persist();
    return cloneJob(job);
  }
  cancel(jobId) {
    const job = this.require(jobId);
    if (job.state === "completed" || job.state === "cancelled")
      throw new Error("Job is already terminal");
    job.state = "cancelled";
    this.persist();
    return cloneJob(job);
  }
  trigger(eventType, at = this.now()) {
    const jobs = [];
    for (const job of this.jobs.values()) {
      if (job.kind !== "event" || job.eventType !== eventType || job.state !== "scheduled")
        continue;
      job.state = "running";
      job.startedAt ?? (job.startedAt = at);
      jobs.push(cloneJob(job));
    }
    this.persist();
    return jobs;
  }
  list() {
    return [...this.jobs.values()].map(cloneJob);
  }
  exportState() {
    return {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: { jobs: this.list() }
    };
  }
  require(jobId) {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`Unknown virtual job: ${jobId}`);
    return job;
  }
  trimAndPersist() {
    while (this.jobs.size > this.maxJobs) {
      const first = this.jobs.keys().next().value;
      this.jobs.delete(first);
    }
    this.persist();
  }
  persist() {
    this.store?.set(this.key, this.exportState());
  }
};
function isJob(value) {
  if (!value || typeof value !== "object") return false;
  const job = value;
  return typeof job.jobId === "string" && typeof job.ownerIdentityId === "string" && typeof job.state === "string" && typeof job.runtimeBudget === "number";
}
function cloneJob(job) {
  return {
    ...job,
    permissions: [...job.permissions],
    failures: [...job.failures]
  };
}

// src/player-tools/job-scheduler.ts
var PlayerJobScheduler = class {
  constructor(jobs) {
    this.jobs = jobs;
  }
  scheduleOnce(input) {
    return this.jobs.create({ ...input, kind: "once" });
  }
  schedulePeriodic(input) {
    return this.jobs.create({ ...input, kind: "periodic" });
  }
  scheduleEvent(input) {
    return this.jobs.create({
      ...input,
      kind: "event",
      firstRunAt: Number.MAX_SAFE_INTEGER
    });
  }
  tick(at) {
    return this.jobs.due(at);
  }
  complete(jobId, units, at) {
    return this.jobs.complete(jobId, units, at);
  }
  fail(jobId, reason, at) {
    return this.jobs.fail(jobId, reason, at);
  }
  state(jobId) {
    return this.jobs.list().find((job) => job.jobId === jobId)?.state;
  }
};

// src/player-tools/developer-api.ts
var PlayerDeveloperApi = class {
  constructor(runtime, events, capabilities) {
    this.runtime = runtime;
    this.events = events;
    this.capabilities = capabilities;
    __publicField(this, "version", "2026-12-16");
  }
  getReference() {
    return this.runtime.getDeveloperPortal();
  }
  queryEvents(identityId, query = {}) {
    const capability = this.capabilities.require(identityId, "events:read");
    const pageSize = Math.min(query.pageSize ?? 25, capability.maxPageSize);
    return this.events.query({ ...query, pageSize });
  }
  getOperations(identityId) {
    this.capabilities.require(identityId, "operations:read");
    return this.runtime.getOperationsData();
  }
  getSandbox(identityId) {
    this.capabilities.require(identityId, "sandbox:read");
    return { sandboxPayments: this.runtime.paymentSandbox.list() };
  }
  createOperation(identityId, input) {
    return this.runtime.createPlayerOperation({
      ...input,
      playerIdentityId: identityId
    });
  }
  createJob(identityId, input) {
    const capability = this.capabilities.require(
      identityId,
      "operations:create"
    );
    for (const permission of input.permissions) {
      if (!capability.capabilities.includes("*") && !capability.capabilities.includes(permission)) {
        throw new Error(`Job permission denied: ${permission}`);
      }
    }
    return this.runtime.createPlayerJob({
      ...input,
      ownerIdentityId: identityId
    });
  }
  getJobs(identityId) {
    return this.runtime.getPlayerJobs(identityId);
  }
};

// src/observability/event-query.ts
var EventQueryEngine = class {
  constructor(securityEvents, networkExchanges, canRead = () => true) {
    this.securityEvents = securityEvents;
    this.networkExchanges = networkExchanges;
    this.canRead = canRead;
    __publicField(this, "maxPageSize", 50);
    __publicField(this, "maxResults", 500);
  }
  query(query = {}) {
    if (!this.canRead(query)) throw new Error("Event query permission denied");
    const page = Math.max(1, Math.floor(query.page ?? 1));
    const pageSize = Math.min(
      this.maxPageSize,
      Math.max(1, Math.floor(query.pageSize ?? 25))
    );
    const events = [
      ...this.securityEvents().map(normalizeSecurity),
      ...this.networkExchanges().map(normalizeExchange)
    ].filter((event) => matches2(event, query)).sort(
      (left, right) => query.sort === "asc" ? left.at - right.at : right.at - left.at
    ).slice(0, this.maxResults);
    const start = (page - 1) * pageSize;
    const visible = events.slice(start, start + pageSize).map(redact);
    return {
      events: visible,
      page,
      pageSize,
      total: events.length,
      nextPage: start + pageSize < events.length ? page + 1 : void 0,
      aggregates: aggregate(events)
    };
  }
};
function normalizeSecurity(event) {
  const data = event.data;
  return {
    eventId: event.eventId,
    at: event.at,
    type: event.category,
    severity: event.severity,
    service: event.service,
    resourceId: typeof data?.resourceId === "string" ? data.resourceId : void 0,
    correlationId: event.correlationId,
    operationId: typeof data?.operationId === "string" ? data.operationId : void 0,
    summary: event.summary,
    source: "security",
    data
  };
}
function normalizeExchange(exchange) {
  return {
    eventId: `network_${exchange.correlationId}_${exchange.at}_${exchange.at}`,
    at: exchange.at,
    type: "service_exchange",
    service: exchange.target,
    correlationId: exchange.correlationId,
    operationId: exchange.correlationId,
    summary: `${exchange.source} -> ${exchange.target} ${exchange.path}`,
    source: "network",
    data: {
      source: exchange.source,
      target: exchange.target,
      path: exchange.path,
      attempt: exchange.attempt,
      status: exchange.status,
      durationMs: exchange.durationMs
    }
  };
}
function matches2(event, query) {
  return (query.from === void 0 || event.at >= query.from) && (query.to === void 0 || event.at <= query.to) && (!query.type || event.type === query.type) && (!query.service || event.service === query.service) && (!query.resourceId || event.resourceId === query.resourceId) && (!query.severity || event.severity === query.severity) && (!query.correlationId || event.correlationId === query.correlationId) && (!query.operationId || event.operationId === query.operationId) && (!query.source || event.source === query.source);
}
function redact(event) {
  if (!event.data) return { ...event };
  const data = Object.fromEntries(
    Object.entries(event.data).filter(
      ([key]) => !/(token|secret|api.?key|password)/i.test(key)
    )
  );
  return { ...event, data };
}
function aggregate(events) {
  const byType = {};
  const byService = {};
  const bySeverity = {};
  for (const event of events) {
    byType[event.type] = (byType[event.type] ?? 0) + 1;
    if (event.service)
      byService[event.service] = (byService[event.service] ?? 0) + 1;
    if (event.severity)
      bySeverity[event.severity] = (bySeverity[event.severity] ?? 0) + 1;
  }
  return { byType, byService, bySeverity };
}

// src/enterprise/runtime.ts
var EnterpriseRuntime = class {
  constructor(options) {
    this.options = options;
    __publicField(this, "registry");
    __publicField(this, "tickets");
    __publicField(this, "maintenance");
    __publicField(this, "operations");
    __publicField(this, "paymentSandbox");
    __publicField(this, "jobs");
    __publicField(this, "jobScheduler");
    __publicField(this, "assets");
    __publicField(this, "rewards");
    __publicField(this, "capabilities");
    __publicField(this, "eventQueries");
    __publicField(this, "developerApi");
    __publicField(this, "now");
    __publicField(this, "adminKey");
    __publicField(this, "stateStore");
    __publicField(this, "seenAlertIds", /* @__PURE__ */ new Set());
    this.now = options.now ?? (() => Date.now());
    this.adminKey = options.adminKey ?? "hackpay-local-admin";
    this.stateStore = options.stateStore;
    this.registry = new EnterpriseRegistry(this.now);
    this.tickets = new SupportTicketService(this.now);
    this.maintenance = new MaintenanceService(this.now);
    this.operations = new OperationService(
      this.now,
      options.stateStore ? new OperationStore(options.stateStore, "operations", this.now) : void 0
    );
    this.jobs = new VirtualJobManager(this.now, options.stateStore, "jobs");
    this.jobScheduler = new PlayerJobScheduler(this.jobs);
    this.assets = new VirtualAssetRegistry(this.now);
    this.rewards = new GameplayRewardLedger(this.now, options.stateStore);
    this.capabilities = new PlayerCapabilityService();
    this.capabilities.register({
      identityId: "player-demo",
      capabilities: [
        "events:read",
        "operations:read",
        "operations:create",
        "sandbox:read"
      ],
      maxPageSize: 25,
      maxJobs: 10,
      maxOperationBudget: 100
    });
    this.paymentSandbox = new PaymentSandboxService(
      this.now,
      options.security.soc
    );
    for (const definition of options.serviceDefinitions) {
      this.registry.registerService(definition);
    }
    this.restoreState();
    this.eventQueries = new EventQueryEngine(
      () => options.security.soc.listEvents(),
      () => options.mesh.getExchanges(),
      () => true
    );
    this.developerApi = new PlayerDeveloperApi(
      this,
      this.eventQueries,
      this.capabilities
    );
  }
  getMerchantPortal(merchantId) {
    const merchants = this.options.payments.getMerchants();
    const merchant = merchantId ? merchants.find((candidate) => candidate.merchantId === merchantId) : merchants[0];
    if (!merchant)
      return { merchant: null, payments: [], checkoutSessions: [] };
    return {
      merchant: {
        merchantId: merchant.merchantId,
        name: merchant.name,
        apiKey: mask(merchant.apiKey),
        webhookUrl: merchant.webhookUrl,
        createdAt: merchant.createdAt
      },
      payments: this.options.payments.getPayments().filter((payment) => payment.merchantId === merchant.merchantId),
      checkoutSessions: this.options.payments.getCheckoutSessions().filter((session) => session.merchantId === merchant.merchantId),
      webhooks: {
        configured: Boolean(merchant.webhookUrl),
        url: merchant.webhookUrl,
        secret: merchant.webhookSecret ? mask(merchant.webhookSecret) : void 0
      },
      billing: summarizeBilling(
        this.options.payments.getPayments().filter((payment) => payment.merchantId === merchant.merchantId)
      ),
      apiUsage: {
        paymentCount: this.options.payments.getPayments().filter((payment) => payment.merchantId === merchant.merchantId).length,
        checkoutSessionCount: this.options.payments.getCheckoutSessions().filter((session) => session.merchantId === merchant.merchantId).length
      },
      serviceStatus: this.getPublicStatus()
    };
  }
  rotateMerchantKey(merchantId) {
    const merchant = this.options.payments.rotateMerchantApiKey(merchantId);
    return { merchantId: merchant.merchantId, apiKey: mask(merchant.apiKey) };
  }
  getDeveloperPortal() {
    return {
      version: "0.0.1",
      baseUrl: "https://hackpay.test",
      endpoints: [
        "POST /v1/checkout/sessions",
        "POST /v1/checkout/sessions/{id}/confirm",
        "POST /v1/checkout/sessions/{id}/capture",
        "POST /v1/payments",
        "POST /v1/payments/{id}/confirm",
        "POST /v1/payments/{id}/capture",
        "POST /v1/payments/{id}/refund"
      ],
      authentication: ["x-api-key", "x-checkout-token", "Idempotency-Key"],
      apiVersions: ["v1"],
      requestHeaders: [
        "x-request-id",
        "x-hackpay-correlation-id",
        "Idempotency-Key"
      ],
      rateLimits: { publicRequestsPerMinute: 60, playerEventPageSize: 25 },
      permissions: [
        "payments:read",
        "events:read",
        "operations:read",
        "sandbox:read"
      ],
      examples: {
        createPayment: {
          command: `curl -X POST https://hackpay.test/v1/payments -H "x-api-key: hp_test_..." -H "Idempotency-Key: order-1001" -d '{"order_id":"order-1001","amount":250,"description":"Example"}'`,
          response: { success: true, payment: { status: "pending" } }
        },
        typescript: 'await fetch("https://hackpay.test/v1/payments", { method: "POST", headers: { "x-api-key": key, "Idempotency-Key": orderId }, body: JSON.stringify({ order_id: orderId, amount: 250, description: "Example" }) });'
      },
      webhook: {
        event: "payment.paid",
        delivery: "merchant webhook URL",
        verification: "HMAC-SHA256 in the offline test backend"
      },
      compatibility: "See docs/sdk-compatibility.md",
      testEnvironment: "OfflineBackend with deterministic local accounts",
      changelog: [
        {
          version: "0.0.1",
          changes: [
            "checkout sessions",
            "correlation IDs",
            "offline test backend"
          ]
        },
        {
          version: "phase-5",
          changes: [
            "player event queries",
            "persistent virtual operations",
            "bounded jobs"
          ]
        }
      ],
      errorCodes: [
        "unauthorized",
        "forbidden",
        "not_found",
        "idempotency_conflict",
        "service_unavailable"
      ],
      sdk: "@hotbunny/hackhub-content-sdk@0.27.0",
      mode: "offline-test / creator-online-contract"
    };
  }
  getEmployeeIntranet() {
    return {
      employees: this.registry.listEmployees(),
      departments: [
        ...new Set(
          this.registry.listEmployees().map((employee) => employee.department)
        )
      ],
      activities: this.registry.listActivities(),
      maintenance: this.maintenance.refresh(),
      documents: [
        "Payment operations handbook",
        "Incident response runbook",
        "Merchant onboarding checklist"
      ],
      notices: [
        "All production-like changes require an audit event.",
        "Sandbox anomalies never modify the financial ledger."
      ]
    };
  }
  getIdentityPortal() {
    return {
      identities: this.options.security.identities.list(),
      sessions: this.options.security.identities.listSessions().map((session) => ({
        sessionId: session.sessionId,
        identityId: session.identityId,
        issuedAt: session.issuedAt,
        expiresAt: session.expiresAt,
        revoked: Boolean(session.revokedAt),
        keyVersion: session.keyVersion
      })),
      policies: this.options.security.policies.list()
    };
  }
  getSupportPortal() {
    return {
      tickets: this.tickets.list(),
      employees: this.registry.listEmployees()
    };
  }
  createTicket(input) {
    return this.tickets.create(input);
  }
  getPublicStatus() {
    this.syncFromMesh();
    return {
      generatedAt: this.now(),
      status: "operational",
      services: this.registry.listServices().map((service2) => ({
        serviceId: service2.serviceId,
        status: service2.status,
        version: service2.version,
        securityState: service2.securityState
      })),
      maintenance: this.maintenance.refresh().filter((window) => window.status !== "cancelled"),
      knownIssues: this.tickets.list().filter(
        (ticket) => ticket.priority === "P1" && ticket.status !== "closed"
      ).map((ticket) => ticket.title)
    };
  }
  getAdminPortal(adminKey) {
    if (adminKey !== this.adminKey) {
      return { error: "admin authorization required" };
    }
    this.syncFromMesh();
    return {
      services: this.registry.listServices(),
      employees: this.registry.listEmployees(),
      maintenance: this.maintenance.list(),
      security: this.options.security.getStatus(),
      mesh: this.options.mesh.getTopology(),
      jobs: this.jobs.list(),
      virtualAssets: this.assets.list(),
      rewards: this.rewards.list()
    };
  }
  getCheckoutPortal() {
    const merchant = this.options.payments.getMerchants()[0];
    return merchant ? {
      merchant: { merchantId: merchant.merchantId, name: merchant.name },
      sessions: this.options.payments.getCheckoutSessions().map((session) => ({
        sessionId: session.sessionId,
        orderId: session.orderId,
        amount: session.amount,
        status: session.status,
        expiresAt: session.expiresAt
      }))
    } : { merchant: null, sessions: [] };
  }
  getSentinelData() {
    return {
      status: this.options.security.soc.getStatus(),
      events: this.options.security.soc.listEvents(),
      alerts: this.options.security.soc.listAlerts(),
      incidents: this.options.security.incidents.list(),
      query: this.eventQueries.query({ pageSize: 25 })
    };
  }
  getNetworkManagerData() {
    this.syncFromMesh();
    return {
      services: this.registry.listServices(),
      topology: this.options.mesh.getTopology(),
      exchanges: this.options.mesh.getExchanges(),
      policies: this.options.security.policies.list(),
      firewall: this.options.security.firewall.getStatus(),
      serviceHistory: Object.fromEntries(
        this.registry.listServices().map((service2) => [
          service2.serviceId,
          this.registry.getHistory(service2.serviceId)
        ])
      )
    };
  }
  getFinancialOperationsData() {
    return {
      payments: this.options.payments.getPayments(),
      checkoutSessions: this.options.payments.getCheckoutSessions(),
      ledger: this.options.backend.getLedgerTransactions(),
      accounts: ["player-demo", "merchant-demo"].map((accountId) => this.options.backend.getAccount(accountId)).filter(Boolean)
    };
  }
  getForensicsData() {
    return {
      cases: this.options.security.forensics.listCases(),
      events: this.options.security.soc.listEvents(),
      incidents: this.options.security.incidents.list(),
      eventQuery: this.eventQueries.query({ source: "security", pageSize: 25 })
    };
  }
  getOperationsData() {
    return {
      operations: this.operations.refresh(),
      sandboxPayments: this.paymentSandbox.list(),
      jobs: this.jobs.list(),
      virtualAssets: this.assets.list(),
      rewards: this.rewards.list()
    };
  }
  runDailyOperations() {
    this.syncFromMesh();
    this.maintenance.refresh();
    this.operations.refresh();
    const dueJobs = this.jobs.due();
    this.saveState();
    return {
      tickets: this.syncSecurityTickets(),
      serviceCount: this.registry.listServices().length,
      operations: this.operations.list().length,
      dueJobs: dueJobs.length
    };
  }
  createPlayerOperation(input) {
    const capability = this.capabilities.require(
      input.playerIdentityId,
      "operations:create"
    );
    if (input.resourceBudget > capability.maxOperationBudget)
      throw new Error("Operation budget exceeds player limit");
    for (const resourceId of input.resourceIds) {
      if (!this.assets.get(resourceId) && !resourceId.startsWith("virtual-")) {
        throw new Error(`Unknown isolated gameplay resource: ${resourceId}`);
      }
    }
    return this.operations.create(input);
  }
  createPlayerJob(input) {
    const capability = this.capabilities.require(
      input.ownerIdentityId,
      "operations:create"
    );
    const ownedJobs = this.jobs.list().filter((job) => job.ownerIdentityId === input.ownerIdentityId);
    if (ownedJobs.length >= capability.maxJobs)
      throw new Error("Player job limit exceeded");
    return this.jobs.create(input);
  }
  getPlayerJobs(identityId) {
    this.capabilities.require(identityId, "operations:read");
    return this.jobs.list().filter((job) => job.ownerIdentityId === identityId);
  }
  saveState() {
    if (!this.stateStore) return;
    this.stateStore.set("enterprise", {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: {
        registry: this.registry.exportState(),
        tickets: this.tickets.exportState(),
        maintenance: this.maintenance.exportState(),
        virtualAssets: this.assets.exportState()
      }
    });
  }
  restoreState() {
    const raw = this.stateStore?.get("enterprise");
    if (!raw) return;
    try {
      const state = migrateState(
        raw,
        {
          registry: this.registry.exportState(),
          tickets: [],
          maintenance: [],
          virtualAssets: []
        },
        this.now()
      );
      this.registry.restoreState(state.data.registry);
      this.tickets.restoreState(state.data.tickets);
      this.maintenance.restoreState(state.data.maintenance);
      this.assets.restore(state.data.virtualAssets);
    } catch {
      this.stateStore?.remove("enterprise");
    }
  }
  syncFromMesh() {
    for (const service2 of this.options.mesh.getTopology()) {
      const current = this.registry.getService(service2.serviceId);
      if (!current) continue;
      this.registry.updateService(service2.serviceId, {
        status: service2.status,
        queueDepth: service2.queued,
        activeRequests: service2.active,
        securityState: this.options.security.firewall.isQuarantined(
          service2.serviceId
        ) ? "quarantined" : this.options.security.soc.listEvents({
          service: service2.serviceId,
          severity: "high"
        }).length ? "elevated_monitoring" : "normal"
      });
    }
  }
  syncSecurityTickets() {
    let created = 0;
    for (const alert of this.options.security.soc.listAlerts()) {
      if (alert.status === "closed" || this.seenAlertIds.has(alert.alertId))
        continue;
      const event = this.options.security.soc.listEvents().find((candidate) => candidate.eventId === alert.eventIds[0]);
      this.tickets.createFromSecurityAlert(
        alert.alertId,
        event?.service ?? "unknown",
        alert.correlationId
      );
      this.seenAlertIds.add(alert.alertId);
      created += 1;
    }
    return created;
  }
};
var activeRuntime;
function setEnterpriseRuntime(runtime) {
  activeRuntime = runtime;
}
function getEnterpriseRuntime() {
  if (!activeRuntime)
    throw new Error("HackPay enterprise runtime is not loaded");
  return activeRuntime;
}
function clearEnterpriseRuntime() {
  activeRuntime = void 0;
}
function mask(value) {
  return value.length < 8 ? "\u2022\u2022\u2022\u2022" : `${value.slice(0, 7)}\u2026${value.slice(-4)}`;
}
function summarizeBilling(payments) {
  const captured = payments.filter(
    (payment) => payment.status === "paid" || payment.status === "refunded"
  ).reduce((total, payment) => total + payment.amount, 0);
  const refunded = payments.filter((payment) => payment.status === "refunded").reduce((total, payment) => total + payment.amount, 0);
  return { captured, refunded, net: captured - refunded };
}

// src/applications/websites.ts
var import_hackhub_content_sdk3 = require("@hotbunny/hackhub-content-sdk");

// src/applications/pages/portal.html
var portal_default = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    :root { color-scheme: dark; font-family: Inter, Arial, sans-serif; background: #10131d; color: #eef2ff; }
    body { margin: 0; padding: 28px; background: linear-gradient(135deg, #12182a, #17132a); min-height: 100vh; }
    header { border-bottom: 1px solid #3e4b70; margin-bottom: 18px; padding-bottom: 14px; }
    h1 { margin: 0 0 6px; font-size: 24px; } p { color: #aeb9d8; }
    button { background: #5268d8; color: white; border: 0; border-radius: 6px; padding: 9px 13px; margin-right: 8px; cursor: pointer; }
    button.secondary { background: #27314c; } button:hover { filter: brightness(1.15); }
    pre { white-space: pre-wrap; background: #0a0d16; border: 1px solid #303b5e; border-radius: 8px; padding: 14px; overflow: auto; }
    .badge { display: inline-block; color: #9ff0c0; background: #163d30; border-radius: 999px; padding: 3px 9px; font-size: 12px; }
  </style>
</head>
<body>
  <header><span class="badge">HACKPAY CORPORATE</span><h1>Enterprise Portal</h1><p>Shared offline runtime \u2022 creator-online contract</p></header>
  <label>Admin key (admin portal only): <input id="access" type="password" placeholder="optional" /></label>
  <button onclick="refreshPortal()">Refresh data</button>
  <button class="secondary" onclick="rotateKey()">Rotate merchant key</button>
  <button class="secondary" onclick="submitTicket()">Create support ticket</button>
  <button class="secondary" onclick="clearPortal()">Clear view</button>
  <pre id="output">Loading\u2026</pre>
  <script>
    function show(value) { document.getElementById('output').textContent = JSON.stringify(value, null, 2); }
    function refreshPortal() {
      try { show(typeof getPortalData === 'function' ? getPortalData(document.getElementById('access').value) : { error: 'Portal export unavailable' }); }
      catch (error) { show({ error: String(error) }); }
    }
    function rotateKey() {
      try { show(typeof rotateMerchantKey === 'function' ? rotateMerchantKey() : { error: 'Key rotation is only available in the merchant portal' }); }
      catch (error) { show({ error: String(error) }); }
    }
    function submitTicket() {
      try { show(typeof window.createTicket === 'function' ? window.createTicket() : { error: 'Ticket creation is only available in the support portal' }); }
      catch (error) { show({ error: String(error) }); }
    }
    function clearPortal() { document.getElementById('output').textContent = ''; }
    refreshPortal();
  </script>
</body>
</html>
`;

// src/applications/pages/developer.html
var developer_default = `<!doctype html>
<html><head><meta charset="utf-8"><style>body{margin:0;padding:28px;background:#111827;color:#eef2ff;font-family:Arial}h1{color:#8ea2ff}pre{white-space:pre-wrap;background:#070a12;padding:16px;border-radius:8px}button{padding:10px;background:#5368db;color:#fff;border:0;border-radius:5px}</style></head>
<body><h1>HackPay Developer Portal</h1><p>Build against the same checkout, payment and webhook contracts used by the demo merchant.</p><button onclick="loadDocs()">Load API documentation</button><pre id="docs">Press the button to inspect the local contract.</pre><script>function loadDocs(){document.getElementById('docs').textContent=JSON.stringify(typeof getDeveloperDocs==='function'?getDeveloperDocs():{error:'Developer export unavailable'},null,2)}loadDocs();</script></body></html>
`;

// src/applications/websites.ts
var MerchantPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Merchant Portal");
    __publicField(this, "Host", "merchant.hackpay.test");
    __publicField(this, "Icon", "\u{1F4B3}");
    __publicField(this, "Pages", [{ path: "/", title: "Merchant Portal", html: portal_default }]);
    __publicField(this, "Exports", {
      getPortalData: () => getEnterpriseRuntime().getMerchantPortal(),
      rotateMerchantKey: () => {
        const merchant = getEnterpriseRuntime().getMerchantPortal().merchant;
        return merchant ? getEnterpriseRuntime().rotateMerchantKey(merchant.merchantId) : { error: "No merchant" };
      }
    });
  }
};
MerchantPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], MerchantPortal);
var DeveloperPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Developer Portal");
    __publicField(this, "Host", "developer.hackpay.test");
    __publicField(this, "Icon", "\u{1F9E9}");
    __publicField(this, "Pages", [{ path: "/", title: "Developer Portal", html: developer_default }]);
    __publicField(this, "Exports", {
      getDeveloperDocs: () => getEnterpriseRuntime().getDeveloperPortal()
    });
  }
};
DeveloperPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], DeveloperPortal);
var EmployeeIntranet = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Employee Intranet");
    __publicField(this, "Host", "intranet.hackpay.test");
    __publicField(this, "Icon", "\u{1F3E2}");
    __publicField(this, "Pages", [{ path: "/", title: "Employee Intranet", html: portal_default }]);
    __publicField(this, "Exports", {
      getPortalData: () => getEnterpriseRuntime().getEmployeeIntranet()
    });
  }
};
EmployeeIntranet = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], EmployeeIntranet);
var IdentityPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Identity Management");
    __publicField(this, "Host", "identity.hackpay.test");
    __publicField(this, "Icon", "\u{1F510}");
    __publicField(this, "Pages", [{ path: "/", title: "Identity Management", html: portal_default }]);
    __publicField(this, "Exports", { getPortalData: () => getEnterpriseRuntime().getIdentityPortal() });
  }
};
IdentityPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], IdentityPortal);
var SupportPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Support");
    __publicField(this, "Host", "support.hackpay.test");
    __publicField(this, "Icon", "\u{1F3AB}");
    __publicField(this, "Pages", [{ path: "/", title: "Support Desk", html: portal_default }]);
    __publicField(this, "Exports", {
      getPortalData: () => getEnterpriseRuntime().getSupportPortal(),
      createTicket: () => getEnterpriseRuntime().createTicket({
        title: "Player-submitted technical issue",
        category: "technical",
        priority: "P3",
        reporter: "player-demo",
        serviceId: "gateway"
      })
    });
  }
};
SupportPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], SupportPortal);
var PublicStatusPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Status");
    __publicField(this, "Host", "status.hackpay.test");
    __publicField(this, "Icon", "\u{1F4C8}");
    __publicField(this, "Popular", true);
    __publicField(this, "Pages", [{ path: "/", title: "Public Status", html: portal_default }]);
    __publicField(this, "Exports", { getPortalData: () => getEnterpriseRuntime().getPublicStatus() });
  }
};
PublicStatusPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], PublicStatusPortal);
var AdminPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Administration");
    __publicField(this, "Host", "admin.hackpay.test");
    __publicField(this, "Icon", "\u2699\uFE0F");
    __publicField(this, "Pages", [{ path: "/", title: "Administration", html: portal_default }]);
    __publicField(this, "Exports", {
      getPortalData: (adminKey) => getEnterpriseRuntime().getAdminPortal(adminKey)
    });
  }
};
AdminPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], AdminPortal);
var CheckoutPortal = class extends import_hackhub_content_sdk3.Website {
  constructor() {
    super(...arguments);
    __publicField(this, "SiteName", "HackPay Checkout");
    __publicField(this, "Host", "checkout.hackpay.test");
    __publicField(this, "Icon", "\u{1F9FE}");
    __publicField(this, "Pages", [{ path: "/", title: "Customer Checkout", html: portal_default }]);
    __publicField(this, "Exports", { getPortalData: () => getEnterpriseRuntime().getCheckoutPortal() });
  }
};
CheckoutPortal = __decorateClass([
  import_hackhub_content_sdk3.RegisterWebsite
], CheckoutPortal);

// src/applications/desktop-apps.ts
var import_hackhub_content_sdk4 = require("@hotbunny/hackhub-content-sdk");

// src/applications/pages/app.html
var app_default = `<!doctype html>
<html><head><meta charset="utf-8"><style>body{margin:0;padding:18px;background:#12182a;color:#eef2ff;font-family:Arial}h2{color:#a7b5ff;margin:0 0 8px}button{padding:9px;background:#5268d8;color:#fff;border:0;border-radius:6px;margin:3px}pre{white-space:pre-wrap;background:#090c15;padding:12px;border-radius:8px;max-height:70vh;overflow:auto}</style></head>
<body><h2>HackPay Operations</h2><p>Shared enterprise control plane</p><button onclick="refresh()">Refresh</button><button onclick="action()">Run safe action</button><pre id="view">Loading\u2026</pre><script>function show(v){document.getElementById('view').textContent=JSON.stringify(v,null,2)}function refresh(){try{show(typeof getAppData==='function'?getAppData():{error:'App export unavailable'})}catch(e){show({error:String(e)})}}function action(){try{show(typeof runAppAction==='function'?runAppAction():{status:'no_action_configured'})}catch(e){show({error:String(e)})}}refresh();</script></body></html>
`;

// src/applications/desktop-apps.ts
var HackPayDesktopApp = class extends import_hackhub_content_sdk4.App {
  constructor() {
    super(...arguments);
    __publicField(this, "Icon", "\u{1F4B3}");
    __publicField(this, "HTML", app_default);
    __publicField(this, "DefaultSize", { width: 640, height: 460 });
    __publicField(this, "MinSize", { width: 420, height: 300 });
    __publicField(this, "Unlocked", true);
  }
};
var HackPaySentinel = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Sentinel");
    __publicField(this, "Title", "HackPay Sentinel \u2014 SIEM & SOC");
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getSentinelData(),
      runAppAction: () => getEnterpriseRuntime().runDailyOperations()
    });
  }
};
HackPaySentinel = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPaySentinel);
var HackPayNetworkManager = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Network Manager");
    __publicField(this, "Title", "HackPay Network Manager");
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getNetworkManagerData()
    });
  }
};
HackPayNetworkManager = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayNetworkManager);
var HackPayFinancialOperations = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Financial Operations");
    __publicField(this, "Title", "HackPay Financial Operations");
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getFinancialOperationsData()
    });
  }
};
HackPayFinancialOperations = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayFinancialOperations);
var HackPayForensics = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Forensics");
    __publicField(this, "Title", "HackPay Forensics");
    __publicField(this, "Exports", { getAppData: () => getEnterpriseRuntime().getForensicsData() });
  }
};
HackPayForensics = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayForensics);
var HackPayAdministration = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Administration");
    __publicField(this, "Title", "HackPay Administration");
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getAdminPortal(),
      runAppAction: () => getEnterpriseRuntime().runDailyOperations()
    });
  }
};
HackPayAdministration = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayAdministration);
var HackPayServiceDesk = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Service Desk");
    __publicField(this, "Title", "HackPay Service Desk");
    __publicField(this, "Exports", { getAppData: () => getEnterpriseRuntime().getSupportPortal() });
  }
};
HackPayServiceDesk = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayServiceDesk);

// src/applications/phone-apps.ts
var import_hackhub_content_sdk5 = require("@hotbunny/hackhub-content-sdk");

// src/applications/pages/mobile.html
var mobile_default = `<!doctype html>
<html><head><meta charset="utf-8"><style>body{margin:0;padding:18px;background:#10131d;color:#eef2ff;font-family:Arial}h2{margin-top:0;color:#9eb0ff}button{padding:9px;background:#5268d8;color:white;border:0;border-radius:6px;margin:4px}pre{white-space:pre-wrap;background:#080b13;padding:12px;border-radius:8px}</style></head>
<body><h2>HackPay Mobile</h2><button onclick="refresh()">Refresh</button><button onclick="notifyUser()">Notify</button><pre id="view">Loading\u2026</pre><script>function refresh(){document.getElementById('view').textContent=JSON.stringify(typeof getMobileData==='function'?getMobileData():{error:'Mobile export unavailable'},null,2)}function notifyUser(){if(window.HackhubSDK&&HackhubSDK.Phone)HackhubSDK.Phone.alert({title:'HackPay',message:'Security state refreshed.'});}refresh();</script></body></html>
`;

// src/applications/phone-apps.ts
var HackPayPhoneApp = class extends import_hackhub_content_sdk5.PhoneApp {
  constructor() {
    super(...arguments);
    __publicField(this, "Icon", "\u{1F4B3}");
    __publicField(this, "HTML", mobile_default);
    __publicField(this, "FullScreen", false);
    __publicField(this, "StatusBar", "dark");
  }
};
var HackPayWallet = class extends HackPayPhoneApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Wallet");
    __publicField(this, "Title", "HackPay Wallet");
    __publicField(this, "Exports", { getMobileData: () => getEnterpriseRuntime().getCheckoutPortal() });
  }
};
HackPayWallet = __decorateClass([
  import_hackhub_content_sdk5.RegisterPhoneApp
], HackPayWallet);
var HackPayAuthenticator = class extends HackPayPhoneApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Authenticator");
    __publicField(this, "Title", "HackPay Authenticator");
    __publicField(this, "Exports", { getMobileData: () => getEnterpriseRuntime().getIdentityPortal() });
  }
};
HackPayAuthenticator = __decorateClass([
  import_hackhub_content_sdk5.RegisterPhoneApp
], HackPayAuthenticator);
var HackPaySecurityMobile = class extends HackPayPhoneApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Security Mobile");
    __publicField(this, "Title", "HackPay Security Mobile");
    __publicField(this, "Exports", { getMobileData: () => getEnterpriseRuntime().getSentinelData() });
  }
};
HackPaySecurityMobile = __decorateClass([
  import_hackhub_content_sdk5.RegisterPhoneApp
], HackPaySecurityMobile);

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
var SECURITY_LIFECYCLE_JOB = "hackpay.security.lifecycle";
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
var HackPayMod = class extends import_hackhub_content_sdk6.Bootstrap {
  constructor() {
    super(...arguments);
    __publicField(this, "paymentServerIp", "10.77.0.10");
    __publicField(this, "shopServerIp", "10.77.0.20");
    __publicField(this, "unsubscribeBankTransfer");
    __publicField(this, "unsubscribeTelemetry", []);
    __publicField(this, "unsubscribeInternal", []);
    __publicField(this, "security");
    __publicField(this, "enterprise");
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
    const identities = new IdentityService(() => import_hackhub_content_sdk6.Time.now());
    identities.register({
      identityId: "player-demo",
      kind: "player",
      displayName: "Demo Player",
      permissions: ["payment:authorize"],
      zone: "PUBLIC_EDGE"
    });
    identities.register({
      identityId: "admin.local",
      kind: "administrator",
      displayName: "Local HackPay Administrator",
      roles: ["security-admin"],
      zone: "CRITICAL_INFRASTRUCTURE"
    });
    identities.register({
      identityId: "analyst.local",
      kind: "employee",
      displayName: "Security Operations Analyst",
      roles: ["security-analyst"],
      zone: "INTERNAL_SERVICES"
    });
    for (const definition of SERVICE_DEFINITIONS) {
      identities.register({
        identityId: `svc.${definition.serviceId}`,
        kind: "service",
        displayName: `HackPay ${definition.serviceId} service`,
        roles: definition.serviceId === "gateway" ? ["gateway"] : definition.serviceId === "risk" ? ["risk"] : definition.serviceId === "ledger" ? ["ledger"] : definition.serviceId === "settlement" ? ["settlement"] : [],
        zone: definition.zone
      });
    }
    const policies = new SecurityPolicyEngine(() => import_hackhub_content_sdk6.Time.now());
    const nativeFirewall = createHackHubNativeFirewallAdapter();
    const firewall = new LogicalFirewall(policies, nativeFirewall);
    firewall.installDefaultPolicies();
    let incidents;
    const soc = new SecurityOperationsCenter(
      () => import_hackhub_content_sdk6.Time.now(),
      (alert) => {
        const event = soc.listEvents().find((candidate) => candidate.eventId === alert.eventIds[0]);
        if (event) {
          incidents.open({
            title: alert.message,
            severity: alert.severity,
            service: event.service,
            zone: event.zone,
            correlationId: alert.correlationId,
            evidenceIds: alert.eventIds
          });
        }
      }
    );
    incidents = new IncidentResponseService(() => import_hackhub_content_sdk6.Time.now(), {
      quarantine: (serviceId) => firewall.quarantine(serviceId),
      release: (serviceId) => firewall.release(serviceId),
      revokeSessions: (identityId) => identities.revokeIdentity(identityId),
      rotateKeys: (identityId) => identities.rotateKey(identityId)
    });
    const forensics = new ForensicsService(() => import_hackhub_content_sdk6.Time.now());
    const lifecycle = new SecurityLifecycle(() => import_hackhub_content_sdk6.Time.now(), soc);
    this.security = new SecurityControlPlane(
      identities,
      policies,
      firewall,
      soc,
      forensics,
      incidents,
      lifecycle
    );
    const monitor = new SecurityMonitor(extensions, soc);
    const scenarios = new ScenarioEngine();
    const serviceTokens = new Map(
      SERVICE_DEFINITIONS.map((definition) => [
        definition.serviceId,
        Random.id(24)
      ])
    );
    const mesh = new ServiceMesh(
      {
        fetch: (url, init) => import_hackhub_content_sdk6.Http.fetch(url, init)
      },
      () => Date.now(),
      serviceTokens,
      firewall
    );
    for (const definition of SERVICE_DEFINITIONS) mesh.register(definition);
    const demoMerchant = service2.registerMerchant({
      name: "Demo Shop",
      settlementAccountId: "merchant-demo",
      webhookUrl: "https://shop-demo.test/webhooks/hackpay"
    });
    identities.register({
      identityId: `merchant.${demoMerchant.merchantId}`,
      kind: "merchant",
      displayName: demoMerchant.name,
      permissions: ["payment:create", "payment:read"],
      zone: "PUBLIC_EDGE"
    });
    const enterprise = new EnterpriseRuntime({
      backend,
      payments: service2,
      mesh,
      security: this.security,
      serviceDefinitions: SERVICE_DEFINITIONS,
      adminKey: "hackpay-local-admin",
      stateStore: new SaveStateStore(),
      now: () => import_hackhub_content_sdk6.Time.now()
    });
    this.enterprise = enterprise;
    setEnterpriseRuntime(enterprise);
    const api = new HackPayApi(
      service2,
      "hackpay-local-admin",
      monitor,
      scenarios,
      mesh,
      this.security,
      enterprise.developerApi
    );
    import_hackhub_content_sdk6.Http.registerHost("hackpay.test", this.createGateway(api));
    import_hackhub_content_sdk6.Http.registerHost("gateway.hackpay.test", this.createGateway(api));
    for (const definition of SERVICE_DEFINITIONS.slice(1)) {
      import_hackhub_content_sdk6.Http.registerHost(
        definition.hostname,
        this.createInternalService(
          definition,
          () => serviceTokens.get(definition.serviceId)
        )
      );
      this.ensureNetworkHost(definition.ip, definition.hostname);
    }
    import_hackhub_content_sdk6.Http.registerHost(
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
    this.unsubscribeBankTransfer = import_hackhub_content_sdk6.Events.on("Bank.Transfer", (transfer) => {
      monitor.observeBankTransfer(transfer);
    });
    this.unsubscribeTelemetry = [
      import_hackhub_content_sdk6.Events.on(
        "Http.Request",
        (request) => monitor.observeHttpRequest(request)
      ),
      import_hackhub_content_sdk6.Events.on(
        "Http.Response",
        (transaction) => monitor.observeHttpResponse(transaction)
      ),
      import_hackhub_content_sdk6.Events.on(
        "Http.Intercepted",
        (request) => monitor.observeHttpIntercepted(request)
      ),
      import_hackhub_content_sdk6.Events.on(
        "NetworkPacketTransfer",
        (packet) => monitor.observeNetworkPacket(packet)
      ),
      import_hackhub_content_sdk6.Events.on(
        "Database.Connected",
        (connection) => monitor.observeDatabaseConnected(connection)
      ),
      import_hackhub_content_sdk6.Events.on(
        "Database.DataUpdate",
        (change) => monitor.observeDatabaseChanged(change)
      ),
      import_hackhub_content_sdk6.Events.on(
        "Wireshark.Started",
        (data) => monitor.observeWiresharkStarted(data)
      ),
      import_hackhub_content_sdk6.Events.on(
        "Wireshark.Stopped",
        (data) => monitor.observeWiresharkStopped(data)
      )
    ];
    import_hackhub_content_sdk6.Scheduler.register(
      SECURITY_LIFECYCLE_JOB,
      ({ runId }) => {
        const results = lifecycle.runChecks({
          serviceCount: mesh.getTopology().length,
          policyVersion: policies.getVersion(),
          quarantinedCount: firewall.listQuarantined().length,
          ledgerBalanced: backend.getLedgerTransactions().every(
            (transaction) => transaction.postings.reduce(
              (total, posting) => total + (posting.direction === "debit" ? posting.amount : -posting.amount),
              0
            ) === 0
          )
        });
        const enterpriseResults = enterprise.runDailyOperations();
        monitor.record(
          "security.scenario",
          "Scheduled security lifecycle check completed",
          {
            runId,
            results,
            enterpriseResults
          }
        );
        import_hackhub_content_sdk6.Scheduler.schedule(
          SECURITY_LIFECYCLE_JOB,
          { runId: `run_${Random.id(10)}` },
          { days: 1 },
          "hackpay.security.lifecycle.next"
        );
      }
    );
    import_hackhub_content_sdk6.Scheduler.schedule(
      SECURITY_LIFECYCLE_JOB,
      { runId: `run_${Random.id(10)}` },
      { days: 1 },
      "hackpay.security.lifecycle.next"
    );
    import_hackhub_content_sdk6.UI.toast("HackPay offline backend ready at hackpay.test", "success");
  }
  OnModPackageUnloaded() {
    this.enterprise?.saveState();
    this.unsubscribeBankTransfer?.();
    for (const unsubscribe of this.unsubscribeTelemetry) unsubscribe();
    for (const unsubscribe of this.unsubscribeInternal) unsubscribe();
    import_hackhub_content_sdk6.Scheduler.unregister(SECURITY_LIFECYCLE_JOB);
    this.unsubscribeTelemetry = [];
    this.unsubscribeInternal = [];
    import_hackhub_content_sdk6.Http.unregisterHost("hackpay.test");
    import_hackhub_content_sdk6.Http.unregisterHost("gateway.hackpay.test");
    import_hackhub_content_sdk6.Http.unregisterHost("shop-demo.test");
    for (const definition of SERVICE_DEFINITIONS.slice(1)) {
      import_hackhub_content_sdk6.Http.unregisterHost(definition.hostname);
      import_hackhub_content_sdk6.Network.removeDomain(definition.hostname);
    }
    import_hackhub_content_sdk6.Network.removeDomain("hackpay.test");
    import_hackhub_content_sdk6.Network.removeDomain("gateway.hackpay.test");
    import_hackhub_content_sdk6.Network.removeDomain("shop-demo.test");
    this.security = void 0;
    this.enterprise = void 0;
    clearEnterpriseRuntime();
  }
  ensurePaymentNetwork() {
    this.ensureNetworkHost(this.paymentServerIp, "hackpay.test");
    this.ensureNetworkHost(this.paymentServerIp, "gateway.hackpay.test");
    this.ensureNativeHttpReachability(this.paymentServerIp);
  }
  ensureNativeHttpReachability(ip) {
    const firewall = this.security?.firewall;
    if (!firewall) return;
    const native = firewall.inspectNative(ip);
    if (!native.available) return;
    for (const port of [80, 443]) {
      if (!native.rules.some((rule) => rule.port === port && rule.allowed)) {
        firewall.syncNativeRule(ip, {
          allowed: true,
          port,
          source: "*",
          locked: true
        });
      }
    }
  }
  createGateway(api) {
    return import_hackhub_content_sdk6.Http.createServer({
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
            return import_hackhub_content_sdk6.Http.json(response.body, response.status);
          }
        }
      ]
    });
  }
  createInternalService(definition, getServiceToken) {
    const isAuthorized = (request) => request.headers["x-hackpay-service-token"] === getServiceToken() && definition.allowedCallers.includes(request.headers["x-hackpay-source"]);
    return import_hackhub_content_sdk6.Http.createServer({
      routes: [
        {
          path: "/internal/health",
          method: "GET",
          handler: (request) => {
            if (!isAuthorized(request)) {
              return import_hackhub_content_sdk6.Http.json(
                { error: "internal service authentication required" },
                403
              );
            }
            return import_hackhub_content_sdk6.Http.json({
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
              return import_hackhub_content_sdk6.Http.json(
                { error: "internal service authentication required" },
                403
              );
            }
            return import_hackhub_content_sdk6.Http.json({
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
    if (!import_hackhub_content_sdk6.Network.getSubnet(ip)) {
      import_hackhub_content_sdk6.Network.createSubnetNetwork({
        ip,
        type: import_hackhub_content_sdk6.NetworkDeviceType.Device,
        users: [],
        domain: { name: domain },
        ports: [
          { external: 80, internal: 80, active: true, service: "http" },
          { external: 443, internal: 443, active: true, service: "https" }
        ]
      });
    }
    import_hackhub_content_sdk6.Network.registerDomain(domain, ip);
  }
  createDemoShop(merchantApiKey, webhookSecret, monitor) {
    const orders = /* @__PURE__ */ new Map();
    return import_hackhub_content_sdk6.Http.createServer({
      routes: [
        {
          path: "/",
          method: "GET",
          handler: () => import_hackhub_content_sdk6.Http.html(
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
          handler: (_request, context) => import_hackhub_content_sdk6.Http.json(orders.get(context.params.id) ?? { status: "unknown" })
        },
        {
          path: "/api/orders/:id/capture",
          method: "POST",
          handler: async (_request, context) => {
            const order = orders.get(context.params.id);
            if (!order) {
              return import_hackhub_content_sdk6.Http.json(
                { success: false, error: "Order not found" },
                404
              );
            }
            const checkout = order?.checkout;
            if (!checkout?.checkout_id) {
              return import_hackhub_content_sdk6.Http.json(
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
            return import_hackhub_content_sdk6.Http.json(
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
    const response = await import_hackhub_content_sdk6.Http.fetch(url, {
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
  import_hackhub_content_sdk6.RegisterModPackage
], HackPayMod);
function parseJson(value) {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : { value: parsed };
  } catch {
    return { raw: value };
  }
}
