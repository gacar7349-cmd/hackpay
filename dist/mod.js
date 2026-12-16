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
  exportState() {
    return this.getTransactions();
  }
  restoreState(transactions) {
    this.transactions.length = 0;
    for (const transaction of transactions.slice(-1e3)) {
      if (transaction.transactionId && transaction.reference && transaction.postings?.length >= 2) {
        this.transactions.push(cloneTransaction(transaction));
      }
    }
  }
};
function cloneTransaction(transaction) {
  return {
    ...transaction,
    postings: transaction.postings.map((posting) => ({ ...posting }))
  };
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

// src/core/offline-backend.ts
var OfflineBackend = class {
  constructor(store, now = () => Date.now()) {
    this.store = store;
    this.now = now;
    __publicField(this, "accounts", /* @__PURE__ */ new Map());
    __publicField(this, "transfers", /* @__PURE__ */ new Map());
    __publicField(this, "ledger", new DoubleEntryLedger());
    const raw = store?.get("offline-backend");
    if (!raw) return;
    try {
      this.restore(
        migrateState(
          raw,
          { accounts: [], transfers: [], ledger: [] },
          this.now()
        ).data
      );
    } catch {
      store?.remove("offline-backend");
    }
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
    this.persist();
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
      createdAt: this.now()
    };
    if (input.idempotencyKey) this.transfers.set(input.idempotencyKey, receipt);
    this.persist();
    return { ...receipt };
  }
  getLedgerTransactions() {
    return this.ledger.getTransactions();
  }
  getAccounts() {
    return [...this.accounts.values()].map((account) => ({ ...account }));
  }
  exportState() {
    return {
      accounts: this.getAccounts(),
      transfers: [...this.transfers.entries()].map(([key, receipt]) => ({
        key,
        receipt: { ...receipt }
      })),
      ledger: this.ledger.exportState()
    };
  }
  restore(snapshot) {
    for (const account of snapshot.accounts ?? []) {
      if (account.accountId && Number.isSafeInteger(account.balance) && account.balance >= 0) {
        this.accounts.set(account.accountId, { ...account });
      }
    }
    for (const transfer of snapshot.transfers ?? []) {
      if (transfer.key && transfer.receipt?.transferId && Number.isSafeInteger(transfer.receipt.amount)) {
        this.transfers.set(transfer.key, { ...transfer.receipt });
      }
    }
    this.ledger.restoreState(snapshot.ledger ?? []);
  }
  persist() {
    this.store?.set("offline-backend", {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.exportState()
    });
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
  constructor(backend, now = () => Date.now(), extensions = new ExtensionHost(), store) {
    this.backend = backend;
    this.now = now;
    this.extensions = extensions;
    this.store = store;
    __publicField(this, "merchants", /* @__PURE__ */ new Map());
    __publicField(this, "payments", /* @__PURE__ */ new Map());
    __publicField(this, "idempotency", /* @__PURE__ */ new Map());
    __publicField(this, "internalStates", /* @__PURE__ */ new Map());
    __publicField(this, "checkoutSessions", /* @__PURE__ */ new Map());
    const raw = store?.get("payment-service");
    if (raw) {
      try {
        this.restore(
          migrateState(
            raw,
            {
              merchants: [],
              payments: [],
              idempotency: [],
              internalStates: [],
              checkoutSessions: []
            },
            this.now()
          ).data
        );
      } catch {
        store?.remove("payment-service");
      }
    }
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
    this.persist();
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
    this.persist();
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
    this.persist();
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
    this.persist();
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
      this.persist();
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
    this.persist();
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
    this.persist();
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
    this.persist();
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
    this.persist();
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
  exportState() {
    return {
      merchants: this.getMerchants(),
      payments: this.getPayments(),
      idempotency: [...this.idempotency.entries()].map(([key, value]) => ({
        key,
        value: { ...value }
      })),
      internalStates: [...this.internalStates.entries()].map(
        ([paymentId, state]) => ({ paymentId, state })
      ),
      checkoutSessions: this.getCheckoutSessions()
    };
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
  restore(snapshot) {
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
  persist() {
    this.store?.set("payment-service", {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.exportState()
    });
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
  constructor(service2, adminKey, monitor, scenarios, mesh, security, playerApi, enterprise) {
    this.service = service2;
    this.adminKey = adminKey;
    this.monitor = monitor;
    this.scenarios = scenarios;
    this.mesh = mesh;
    this.security = security;
    this.playerApi = playerApi;
    this.enterprise = enterprise;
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
      if (path === "/v1/player/scenarios" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        const enterprise = this.requireEnterprise();
        return this.ok({
          success: true,
          definitions: enterprise.expertScenarios.definitions(),
          instances: enterprise.expertScenarios.list(playerId)
        });
      }
      if (path === "/v1/player/scenarios" && request.method === "POST") {
        const playerId = this.requirePlayerIdentity(request);
        const scenario = this.requireEnterprise().startExpertScenario({
          scenarioId: stringField(body, "scenario_id"),
          playerIdentityId: playerId,
          operationId: stringField(body, "operation_id")
        });
        return { status: 201, body: { success: true, scenario } };
      }
      const scenarioAction = match(
        path,
        /^\/v1\/player\/scenarios\/([^/]+)\/(observe|analyze|complete)$/
      );
      if (request.method === "POST" && scenarioAction) {
        const playerId = this.requirePlayerIdentity(request);
        const enterprise = this.requireEnterprise();
        const instanceId = scenarioAction[0];
        const action2 = scenarioAction[1];
        const scenario = action2 === "observe" ? enterprise.observeExpertScenario(
          instanceId,
          playerId,
          stringField(body, "evidence_id")
        ) : action2 === "analyze" ? enterprise.analyzeExpertScenario(
          instanceId,
          playerId,
          stringField(body, "finding_id")
        ) : enterprise.completeExpertScenario(instanceId, playerId);
        return this.ok({ success: true, scenario });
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
          eventType: stringField(body, "event_type", false),
          taskType: stringField(body, "task_type", false),
          taskInput: objectField(body, "task_input", false)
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
      if (request.method === "GET" && path === "/v1/admin/economy") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          economy: this.requireEnterprise().getFinancialOperationsData()
        });
      }
      if (request.method === "GET" && path === "/v1/admin/settlements") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          settlements: this.requireEnterprise().settlements.list()
        });
      }
      const settlementAction = match(
        path,
        /^\/v1\/admin\/settlements\/([^/]+)\/process$/
      );
      if (request.method === "POST" && settlementAction) {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          settlement: this.requireEnterprise().settlements.process(
            settlementAction[0]
          )
        });
      }
      if (request.method === "GET" && path === "/v1/admin/reconciliation") {
        this.requireAdmin(request);
        const enterprise = this.requireEnterprise();
        return this.ok({
          success: true,
          reconciliation: enterprise.settlements.reconcile(
            this.service.getPayments()
          )
        });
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
        this.enterprise?.registerMerchant(merchant);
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
  requireEnterprise() {
    if (!this.enterprise)
      throw new PaymentError(
        "service_unavailable",
        "Enterprise runtime unavailable"
      );
    return this.enterprise;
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
    const correlationId = `corr_${Random.id(10)}`;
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
function objectField(body, key, required = true) {
  const value = body[key];
  if (value === void 0 && !required) return void 0;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new PaymentError("invalid_request", `${key} must be an object`);
  return value;
}
function requestId(request) {
  return header(request, "x-request-id") ?? `req_${Random.id(10)}`;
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
      service: readService(details),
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
  return sanitize(value);
}
var MAX_STRING_LENGTH = 512;
var MAX_ARRAY_ENTRIES = 50;
var MAX_OBJECT_DEPTH = 5;
function sanitize(value, key = "", depth = 0) {
  if (value === void 0 || value === null) return value;
  if (isSensitiveKey(key)) {
    if (key.toLowerCase() === "body" && typeof value === "string")
      return `[redacted ${value.length} bytes]`;
    return "[redacted]";
  }
  if (typeof value === "string") {
    return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}\u2026[truncated]` : value;
  }
  if (typeof value !== "object") return value;
  if (depth >= MAX_OBJECT_DEPTH) return "[truncated]";
  if (Array.isArray(value))
    return value.slice(0, MAX_ARRAY_ENTRIES).map((entry) => sanitize(entry, "", depth + 1));
  return Object.fromEntries(
    Object.entries(value).slice(0, MAX_ARRAY_ENTRIES).map(([entryKey, entryValue]) => [
      entryKey,
      sanitize(entryValue, entryKey, depth + 1)
    ])
  );
}
function isSensitiveKey(key) {
  return /^(authorization|cookie|set-cookie|x-api-key|api[_-]?key|token|secret|password|iban|account[_-]?id|body)$/i.test(
    key
  );
}
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function readString(value, key) {
  return typeof value[key] === "string" ? value[key] : void 0;
}
function readService(value) {
  const explicit = readString(value, "service") ?? readString(value, "target");
  if (explicit) return explicit;
  const host = readString(value, "host")?.toLowerCase();
  if (!host) return "unknown";
  if (host === "hackpay.test" || host === "gateway.hackpay.test")
    return "gateway";
  if (host === "shop-demo.test") return "shop-demo";
  if (host.endsWith(".hackpay.test"))
    return host.slice(0, -".hackpay.test".length);
  return "unknown";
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
    const hasStableIdentity = Boolean(
      event.correlationId || event.service !== "unknown"
    );
    const related = this.events.filter(
      (candidate) => event.correlationId && candidate.correlationId === event.correlationId || hasStableIdentity && candidate.service === event.service && Math.abs(candidate.at - event.at) <= 3e4
    );
    const hasConfirmedSignal = related.some(
      (candidate) => candidate.status === "confirmed"
    );
    const shouldAlert = event.severity === "high" || event.severity === "critical" || hasStableIdentity && event.category !== "native_event" && event.category !== "network_observation" && related.filter((candidate) => candidate.category === event.category).length >= 3;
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

// src/persistence/state-store.ts
function cloneState(value) {
  if (value === void 0) return value;
  const nativeClone = globalThis.structuredClone;
  if (nativeClone) return nativeClone(value);
  return JSON.parse(JSON.stringify(value));
}

// src/persistence/hackhub-save-store.ts
var SaveStateStore = class {
  constructor(namespace = "hackpay.phase5") {
    this.namespace = namespace;
  }
  get(key) {
    return cloneState(import_hackhub_content_sdk2.SaveStorage.get(`${this.namespace}.${key}`));
  }
  set(key, value) {
    import_hackhub_content_sdk2.SaveStorage.set(`${this.namespace}.${key}`, cloneState(value));
  }
  remove(key) {
    import_hackhub_content_sdk2.SaveStorage.remove(`${this.namespace}.${key}`);
  }
};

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
    __publicField(this, "maxOperations", 250);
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
    this.trimHistory();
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
    this.trimHistory();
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
  trimHistory() {
    if (this.operations.size <= this.maxOperations) return;
    for (const [operationId, operation] of this.operations) {
      if (this.operations.size <= this.maxOperations) break;
      if (["completed", "expired", "archived", "cancelled"].includes(
        operation.state
      ))
        this.operations.delete(operationId);
    }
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

// src/gameplay/rewards.ts
var GameplayRewardLedger = class {
  constructor(now = () => Date.now(), store, key = "rewards", treasury) {
    this.now = now;
    this.store = store;
    this.key = key;
    this.treasury = treasury;
    __publicField(this, "rewards", /* @__PURE__ */ new Map());
    __publicField(this, "budgets", /* @__PURE__ */ new Map());
    __publicField(this, "claimKeys", /* @__PURE__ */ new Map());
    __publicField(this, "economicClaims", /* @__PURE__ */ new Map());
    const raw = store?.get(key);
    const budgetRaw = store?.get(`${key}-budgets`);
    const saved = Array.isArray(raw) ? { rewards: raw, budgets: [] } : raw?.data;
    const rewardList = Array.isArray(saved) ? saved : saved?.rewards ?? [];
    const embeddedBudgets = Array.isArray(saved) ? [] : saved?.budgets ?? [];
    for (const reward of rewardList) {
      if (reward.rewardId && reward.operationId)
        this.rewards.set(reward.rewardId, { ...reward });
      if (reward.rewardId && reward.operationId)
        this.claimKeys.set(this.claimKey(reward), reward.rewardId);
      if (reward.rewardId && reward.operationId)
        this.economicClaims.set(this.economicKey(reward), reward.rewardId);
    }
    for (const budget of embeddedBudgets)
      if (budget.budgetId && Number.isSafeInteger(budget.allocated))
        this.budgets.set(budget.budgetId, normalizeBudget(budget, this.now()));
    for (const budget of budgetRaw ?? [])
      if (budget.budgetId && Number.isSafeInteger(budget.allocated))
        this.budgets.set(budget.budgetId, normalizeBudget(budget, this.now()));
  }
  registerBudget(input) {
    if (!Number.isSafeInteger(input.allocated) || input.allocated <= 0)
      throw new Error("Reward budget must be positive");
    const existing = this.budgets.get(input.budgetId);
    if (existing) return { ...existing };
    if (!input.periodId)
      throw new Error("Reward budget requires a billing period");
    const startsAt = input.startsAt ?? this.now();
    const endsAt = input.endsAt ?? startsAt + 30 * 24 * 60 * 60 * 1e3;
    if (!Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt) || endsAt <= startsAt)
      throw new Error("Reward budget period is invalid");
    const budget = {
      ...input,
      startsAt,
      endsAt,
      status: "open",
      reserved: 0,
      claimed: 0
    };
    this.budgets.set(input.budgetId, budget);
    this.persist();
    return { ...budget };
  }
  claim(input) {
    const rewardType = input.rewardType ?? "one_time";
    const periodId = input.periodId;
    if (!periodId) throw new Error("Reward claim requires a billing period");
    const claimKey = input.idempotencyKey ?? `${input.playerIdentityId}:${input.operationId}:${rewardType}:${periodId}`;
    const existingId = this.claimKeys.get(claimKey);
    const existing = existingId ? this.rewards.get(existingId) : void 0;
    const economicKey = `${input.playerIdentityId}:${input.operationId}:${rewardType}:${periodId}:${input.budgetId ?? input.budget}`;
    const semanticId = this.economicClaims.get(economicKey);
    const semanticExisting = semanticId ? this.rewards.get(semanticId) : void 0;
    if (semanticExisting && !existing)
      throw new Error("Reward economic claim already settled");
    if (existing) {
      const requestedBudgetId = input.budgetId ?? input.budget;
      if (existing.amount !== input.amount || existing.budgetId !== requestedBudgetId || existing.basis !== input.basis)
        throw new Error("Reward idempotency conflict");
      return { ...existing };
    }
    const budgetId = input.budgetId ?? input.budget;
    const budget = this.budgets.get(budgetId);
    if (!budget) throw new Error(`Unknown reward budget: ${budgetId}`);
    if (budget.periodId !== periodId)
      throw new Error("Reward budget period mismatch");
    if (budget.status === "closed" || budget.endsAt !== void 0 && this.now() >= budget.endsAt)
      throw new Error("Reward budget has expired");
    if (budget.startsAt !== void 0 && this.now() < budget.startsAt)
      throw new Error("Reward budget is not active");
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || budget.claimed + input.amount > budget.allocated)
      throw new Error("Reward budget exceeded");
    const reward = this.createReward({
      ...input,
      rewardType,
      periodId,
      budgetId,
      validationStatus: "validated",
      bookingReference: `reward:${input.operationId}:${rewardType}:${periodId}`,
      idempotencyKey: claimKey
    });
    if (this.treasury) {
      const treasuryReference = `reward:${claimKey}`;
      this.treasury.reserve(
        "treasury.operating_cash",
        input.amount,
        treasuryReference
      );
      try {
        this.treasury.post({
          reference: treasuryReference,
          description: "Gameplay reward funding",
          debitAccountId: "treasury.gameplay_reward_reserves",
          creditAccountId: "treasury.operating_cash",
          amount: input.amount,
          periodId,
          sourceEventId: reward.bookingReference
        });
      } finally {
        this.treasury.release(treasuryReference);
      }
    }
    budget.claimed += input.amount;
    this.rewards.set(reward.rewardId, reward);
    this.claimKeys.set(claimKey, reward.rewardId);
    this.economicClaims.set(economicKey, reward.rewardId);
    this.persist();
    return { ...reward };
  }
  claimValidated(input) {
    return this.claim({
      ...input,
      budget: input.budgetId
    });
  }
  listBudgets() {
    return [...this.budgets.values()].map((budget) => ({ ...budget }));
  }
  getBudget(budgetId) {
    const budget = this.budgets.get(budgetId);
    return budget ? { ...budget } : void 0;
  }
  list() {
    return [...this.rewards.values()].map((reward) => ({ ...reward }));
  }
  createReward(input) {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Reward amount is invalid");
    return {
      ...input,
      rewardId: `reward_${this.rewards.size + 1}`,
      claimedAt: this.now()
    };
  }
  claimKey(reward) {
    return reward.idempotencyKey ?? `${reward.playerIdentityId}:${reward.operationId}:${reward.rewardType ?? "one_time"}:${reward.periodId ?? "lifetime"}`;
  }
  economicKey(reward) {
    return `${reward.playerIdentityId}:${reward.operationId}:${reward.rewardType ?? "one_time"}:${reward.periodId ?? ""}:${reward.budgetId ?? reward.budget}`;
  }
  persist() {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.list()
    });
    this.store?.set(`${this.key}-budgets`, this.listBudgets());
  }
};
function normalizeBudget(budget, now) {
  const startsAt = budget.startsAt ?? now;
  return {
    ...budget,
    startsAt,
    endsAt: budget.endsAt ?? startsAt + 30 * 24 * 60 * 60 * 1e3,
    status: budget.status ?? "open"
  };
}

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
    __publicField(this, "batchDepth", 0);
    __publicField(this, "batchDirty", false);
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
      taskType: input.taskType,
      taskInput: input.taskInput ? { ...input.taskInput } : void 0,
      results: [],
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
  batch(work) {
    this.batchDepth += 1;
    try {
      return work();
    } finally {
      this.batchDepth -= 1;
      if (this.batchDepth === 0 && this.batchDirty) {
        this.batchDirty = false;
        this.persistNow();
      }
    }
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
  addResult(jobId, result) {
    const job = this.require(jobId);
    if (job.state !== "running")
      throw new Error("Only running jobs can receive a result");
    job.results.push({ ...result, output: { ...result.output } });
    if (job.results.length > 10) job.results.shift();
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
  get(jobId) {
    const job = this.jobs.get(jobId);
    return job ? cloneJob(job) : void 0;
  }
  defer(jobId, at = this.now()) {
    const job = this.require(jobId);
    if (job.state !== "running") throw new Error("Only running jobs can defer");
    job.state = "scheduled";
    job.startedAt = void 0;
    job.nextRunAt = job.kind === "event" ? Number.MAX_SAFE_INTEGER : at;
    this.persist();
    return cloneJob(job);
  }
  listByOwner(ownerIdentityId) {
    const jobs = [];
    for (const job of this.jobs.values()) {
      if (job.ownerIdentityId === ownerIdentityId) jobs.push(cloneJob(job));
    }
    return jobs;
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
    if (!this.store) return;
    if (this.batchDepth > 0) {
      this.batchDirty = true;
      return;
    }
    this.persistNow();
  }
  persistNow() {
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
    taskInput: job.taskInput ? { ...job.taskInput } : void 0,
    results: (job.results ?? []).map((result) => ({
      ...result,
      output: { ...result.output }
    })),
    failures: [...job.failures]
  };
}

// src/player-tools/job-scheduler.ts
var PlayerJobScheduler = class {
  constructor(jobs, handlers, options = {}) {
    this.jobs = jobs;
    this.handlers = handlers;
    __publicField(this, "maxBatchSize");
    __publicField(this, "maxRuntimeUnits");
    __publicField(this, "ownerCursor", 0);
    this.maxBatchSize = positiveLimit(options.maxBatchSize, 50);
    this.maxRuntimeUnits = positiveLimit(options.maxRuntimeUnits, 50);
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
  runDue(runtime, at = Date.now()) {
    return this.execute(runtime, this.jobs.due(at), at);
  }
  triggerEvent(runtime, eventType, at = Date.now()) {
    return this.execute(runtime, this.jobs.trigger(eventType, at), at);
  }
  execute(runtime, due, at) {
    const selected = this.selectFairBatch(due);
    const selectedIds = new Set(selected.map((job) => job.jobId));
    const summary = {
      processed: selected.length,
      completed: 0,
      failed: 0,
      deferred: due.length - selected.length,
      runtimeUnits: 0,
      jobIds: selected.map((job) => job.jobId)
    };
    this.jobs.batch(() => {
      for (const job of due) {
        if (!selectedIds.has(job.jobId)) {
          this.jobs.defer(job.jobId, at);
          continue;
        }
        try {
          if (!this.handlers)
            throw new Error("No player job handler registry configured");
          const result = this.handlers.run(job, { runtime, now: at });
          this.jobs.addResult(job.jobId, result);
          this.jobs.complete(job.jobId, 1, at);
          summary.completed += 1;
          summary.runtimeUnits += 1;
        } catch (error) {
          this.jobs.fail(
            job.jobId,
            error instanceof Error ? error.message : "Job handler failed",
            at
          );
          summary.failed += 1;
        }
      }
    });
    return summary;
  }
  selectFairBatch(due) {
    const limit = Math.min(this.maxBatchSize, this.maxRuntimeUnits);
    if (due.length <= limit) return due;
    const owners = [...new Set(due.map((job) => job.ownerIdentityId))].sort();
    const selected = [];
    let offset = owners.length ? this.ownerCursor % owners.length : 0;
    while (selected.length < limit) {
      let added = false;
      for (let index = 0; index < owners.length && selected.length < limit; index += 1) {
        const owner = owners[(offset + index) % owners.length];
        const job = due.find(
          (candidate) => candidate.ownerIdentityId === owner && !selected.some((entry) => entry.jobId === candidate.jobId)
        );
        if (job) {
          selected.push(job);
          added = true;
        }
      }
      if (!added) break;
      offset = (offset + 1) % Math.max(owners.length, 1);
    }
    this.ownerCursor = offset;
    return selected;
  }
  state(jobId) {
    return this.jobs.get(jobId)?.state;
  }
};
function positiveLimit(value, fallback) {
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

// src/player-tools/job-handlers.ts
var PlayerJobHandlerRegistry = class {
  constructor() {
    __publicField(this, "handlers", /* @__PURE__ */ new Map());
  }
  register(type, handler) {
    this.handlers.set(type, handler);
  }
  registerBuiltIns() {
    this.register("event_query", (input, context) => ({
      result: context.runtime.eventQueries.query(input)
    }));
    this.register("service_monitor", (_input, context) => ({
      services: context.runtime.getPublicStatus().services
    }));
    this.register("sandbox_analysis", (_input, context) => ({
      payments: context.runtime.paymentSandbox.list()
    }));
    this.register("operation_monitor", (_input, context) => ({
      operations: context.runtime.operations.refresh()
    }));
    this.register("merchant_report", (input, context) => ({
      report: context.runtime.getMerchantPortal(
        typeof input.merchantId === "string" ? input.merchantId : void 0
      )
    }));
    this.register("settlement_report", (_input, context) => ({
      settlements: context.runtime.getFinancialOperationsData().settlements
    }));
    this.register("aggregation", (input, context) => ({
      events: context.runtime.eventQueries.query({ pageSize: 50 }),
      groupBy: input.groupBy ?? "type"
    }));
    this.register("notification", (input) => ({
      delivered: true,
      message: typeof input.message === "string" ? input.message.slice(0, 240) : "HackPay notification"
    }));
  }
  run(job, context) {
    if (!job.taskType || !this.handlers.has(job.taskType))
      throw new Error(`Unsupported player job task: ${job.taskType ?? "none"}`);
    const required = requiredPermission(job.taskType);
    if (required && !job.permissions.includes(required) && !job.permissions.includes("*"))
      throw new Error(`Job permission denied: ${required}`);
    const output = this.handlers.get(job.taskType)(
      job.taskInput ?? {},
      context
    );
    return {
      resultId: `job_result_${job.jobId}_${job.runCount + 1}`,
      taskType: job.taskType,
      completedAt: context.now,
      output
    };
  }
};
function requiredPermission(taskType) {
  if (taskType === "event_query" || taskType === "aggregation" || taskType === "service_monitor")
    return "events:read";
  if (taskType === "sandbox_analysis") return "sandbox:read";
  if (taskType === "operation_monitor") return "operations:read";
  if (taskType === "merchant_report" || taskType === "settlement_report")
    return "payments:read";
  return void 0;
}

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

// src/economy/billing-periods.ts
var BillingPeriodService = class {
  constructor(now = () => Date.now(), store, key = "billing-periods") {
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "periods", /* @__PURE__ */ new Map());
    for (const period of store?.get(key) ?? [])
      this.periods.set(period.periodId, { ...period });
  }
  ensure(periodId = this.currentPeriodId()) {
    const existing = this.periods.get(periodId);
    if (existing) return { ...existing };
    const period = {
      periodId,
      startsAt: this.now(),
      endsAt: this.now() + 30 * 24 * 60 * 60 * 1e3,
      status: "open"
    };
    this.periods.set(periodId, period);
    this.persist();
    return { ...period };
  }
  close(periodId) {
    const period = this.ensure(periodId);
    period.status = "closed";
    this.periods.set(periodId, period);
    this.persist();
    return { ...period };
  }
  get(periodId) {
    const period = this.periods.get(periodId);
    return period ? { ...period } : void 0;
  }
  list() {
    return [...this.periods.values()].map((period) => ({ ...period }));
  }
  currentPeriodId() {
    return `period_${Math.floor(this.now() / (30 * 24 * 60 * 60 * 1e3))}`;
  }
  ensureCurrent() {
    return this.ensure(this.currentPeriodId());
  }
  persist() {
    this.store?.set(this.key, this.list());
  }
};

// src/economy/chart-of-accounts.ts
var DEFAULT_CHART_OF_ACCOUNTS = [
  {
    accountId: "treasury.operating_cash",
    name: "Operating Cash",
    category: "operating_cash",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.merchant_payables",
    name: "Merchant Payables",
    category: "merchant_payables",
    normalBalance: "credit"
  },
  {
    accountId: "treasury.settlement_clearing",
    name: "Settlement Clearing",
    category: "settlement_clearing",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.fee_revenue",
    name: "Fee Revenue",
    category: "fee_revenue",
    normalBalance: "credit"
  },
  {
    accountId: "treasury.refund_liabilities",
    name: "Refund Liabilities",
    category: "refund_liabilities",
    normalBalance: "credit"
  },
  {
    accountId: "treasury.operating_expenses",
    name: "Operating Expenses",
    category: "operating_expenses",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.security_expenses",
    name: "Security Expenses",
    category: "security_expenses",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.infrastructure_expenses",
    name: "Infrastructure Expenses",
    category: "infrastructure_expenses",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.payroll_expenses",
    name: "Payroll Expenses",
    category: "payroll_expenses",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.risk_reserves",
    name: "Risk Reserves",
    category: "risk_reserves",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.gameplay_reward_reserves",
    name: "Gameplay Reward Reserves",
    category: "gameplay_reward_reserves",
    normalBalance: "debit"
  },
  {
    accountId: "treasury.retained_earnings",
    name: "Retained Earnings",
    category: "retained_earnings",
    normalBalance: "credit"
  }
];

// src/economy/treasury.ts
var EnterpriseTreasury = class {
  constructor(now = () => Date.now(), store, key = "treasury") {
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "accounts", /* @__PURE__ */ new Map());
    __publicField(this, "entries", /* @__PURE__ */ new Map());
    __publicField(this, "references", /* @__PURE__ */ new Map());
    __publicField(this, "reservations", /* @__PURE__ */ new Map());
    __publicField(this, "maxEntries", 1e3);
    for (const definition of DEFAULT_CHART_OF_ACCOUNTS) {
      this.accounts.set(definition.accountId, {
        ...definition,
        balance: 0,
        reserved: 0
      });
    }
    const raw = store?.get(key);
    if (raw) {
      try {
        const snapshot = migrateState(
          raw,
          this.exportState(),
          this.now()
        ).data;
        this.restore(snapshot);
      } catch {
        store?.remove(key);
      }
    }
  }
  fund(amount, reference, periodId, description = "Enterprise startup funding") {
    return this.post({
      reference,
      periodId,
      description,
      debitAccountId: "treasury.operating_cash",
      creditAccountId: "treasury.retained_earnings",
      amount
    });
  }
  post(input) {
    const existing = this.references.get(input.reference);
    if (existing) return { ...existing };
    if (input.debitAccountId === input.creditAccountId)
      throw new Error("Treasury accounts must differ");
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Treasury amount must be a positive integer");
    const debit = this.requireAccount(input.debitAccountId);
    const credit = this.requireAccount(input.creditAccountId);
    const entry = {
      entryId: `te_${Random.id(12)}`,
      reference: input.reference,
      description: input.description,
      debitAccountId: debit.accountId,
      creditAccountId: credit.accountId,
      amount: input.amount,
      periodId: input.periodId,
      sourceEventId: input.sourceEventId,
      createdAt: this.now()
    };
    debit.balance += input.amount;
    credit.balance -= input.amount;
    this.entries.set(entry.entryId, entry);
    this.references.set(entry.reference, entry);
    while (this.entries.size > this.maxEntries) {
      const first = this.entries.keys().next().value;
      const old = this.entries.get(first);
      if (old) this.references.delete(old.reference);
      this.entries.delete(first);
    }
    this.persist();
    return { ...entry };
  }
  reserve(accountId, amount, reference) {
    if (this.reservations.has(reference)) return;
    if (!Number.isSafeInteger(amount) || amount <= 0)
      throw new Error("Reservation amount must be a positive integer");
    const account = this.requireAccount(accountId);
    if (this.available(accountId) < amount)
      throw new Error("Treasury liquidity is insufficient");
    account.reserved += amount;
    this.reservations.set(reference, { accountId, amount });
    this.persist();
  }
  release(reference) {
    const reservation = this.reservations.get(reference);
    if (!reservation) return;
    const account = this.requireAccount(reservation.accountId);
    account.reserved = Math.max(0, account.reserved - reservation.amount);
    this.reservations.delete(reference);
    this.persist();
  }
  available(accountId) {
    const account = this.requireAccount(accountId);
    return account.balance - account.reserved;
  }
  getLiquidity() {
    const cash = this.accounts.get("treasury.operating_cash");
    const clearing = this.accounts.get("treasury.settlement_clearing");
    const payables = this.accounts.get("treasury.merchant_payables");
    const reserves = this.accounts.get("treasury.risk_reserves");
    return {
      availableCash: this.available(cash.accountId),
      reservedCash: cash.reserved,
      settlementClearing: clearing.balance,
      merchantPayables: Math.abs(payables.balance),
      riskReserves: reserves.balance
    };
  }
  getAccount(accountId) {
    const account = this.accounts.get(accountId);
    return account ? { ...account } : void 0;
  }
  listAccounts(category) {
    return [...this.accounts.values()].filter((account) => !category || account.category === category).map((account) => ({ ...account }));
  }
  listEntries(periodId) {
    return [...this.entries.values()].filter((entry) => !periodId || entry.periodId === periodId).map((entry) => ({ ...entry }));
  }
  reconcile() {
    const debitTotal = this.listEntries().reduce(
      (sum, entry) => sum + entry.amount,
      0
    );
    const creditTotal = debitTotal;
    return {
      balanced: debitTotal === creditTotal,
      debitTotal,
      creditTotal,
      entryCount: this.entries.size
    };
  }
  exportState() {
    return {
      accounts: this.listAccounts(),
      entries: this.listEntries(),
      reservations: [...this.reservations.entries()].map(
        ([reference, value]) => ({ reference, ...value })
      )
    };
  }
  restore(snapshot) {
    if (!snapshot || !Array.isArray(snapshot.accounts) || !Array.isArray(snapshot.entries))
      return;
    for (const account of snapshot.accounts) {
      if (this.accounts.has(account.accountId) && Number.isSafeInteger(account.balance) && Number.isSafeInteger(account.reserved)) {
        this.accounts.set(account.accountId, { ...account });
      }
    }
    this.entries.clear();
    this.references.clear();
    for (const entry of snapshot.entries.slice(-this.maxEntries)) {
      if (entry.reference && Number.isSafeInteger(entry.amount)) {
        this.entries.set(entry.entryId, { ...entry });
        this.references.set(entry.reference, { ...entry });
      }
    }
    this.reservations.clear();
    for (const reservation of snapshot.reservations ?? []) {
      if (this.accounts.has(reservation.accountId) && Number.isSafeInteger(reservation.amount)) {
        this.reservations.set(reservation.reference, {
          accountId: reservation.accountId,
          amount: reservation.amount
        });
      }
    }
  }
  requireAccount(accountId) {
    const account = this.accounts.get(accountId);
    if (!account) throw new Error(`Unknown treasury account: ${accountId}`);
    return account;
  }
  persist() {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.exportState()
    });
  }
};

// src/economy/budgets.ts
var BudgetService = class {
  constructor(now = () => Date.now(), store, key = "budgets") {
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "budgets", /* @__PURE__ */ new Map());
    __publicField(this, "references", /* @__PURE__ */ new Map());
    for (const budget of store?.get(key) ?? []) {
      this.budgets.set(budget.budgetId, clone(budget));
      this.references.set(budget.budgetId, new Set(budget.references));
    }
  }
  ensure(input, budgetId) {
    const existing = this.budgets.get(budgetId);
    if (existing) return clone(existing);
    if (!Number.isSafeInteger(input.allocated) || input.allocated < 0)
      throw new Error("Budget allocation must be a non-negative integer");
    const budget = {
      ...input,
      budgetId,
      reserved: 0,
      spent: 0,
      status: "approved",
      references: []
    };
    this.budgets.set(budgetId, budget);
    this.references.set(budgetId, /* @__PURE__ */ new Set());
    this.persist();
    return clone(budget);
  }
  create(input) {
    if (!Number.isSafeInteger(input.allocated) || input.allocated < 0)
      throw new Error("Budget allocation must be a non-negative integer");
    const budget = {
      ...input,
      budgetId: `budget_${Random.id(10)}`,
      reserved: 0,
      spent: 0,
      status: "draft",
      references: []
    };
    this.budgets.set(budget.budgetId, budget);
    this.references.set(budget.budgetId, /* @__PURE__ */ new Set());
    this.persist();
    return clone(budget);
  }
  approve(budgetId) {
    const budget = this.require(budgetId);
    if (budget.status !== "draft")
      throw new Error("Only draft budgets can be approved");
    budget.status = "approved";
    this.persist();
    return clone(budget);
  }
  reserve(budgetId, amount, reference) {
    const budget = this.require(budgetId);
    if (budget.status !== "approved") throw new Error("Budget is not approved");
    if (!Number.isSafeInteger(amount) || amount <= 0 || this.available(budgetId) < amount)
      throw new Error("Budget limit exceeded");
    const references = this.references.get(budgetId);
    if (!references.has(reference)) {
      budget.reserved += amount;
      budget.references.push(reference);
      references.add(reference);
    }
    this.persist();
    return clone(budget);
  }
  spend(budgetId, amount, reference) {
    const budget = this.require(budgetId);
    if (budget.status !== "approved") throw new Error("Budget is not approved");
    if (!Number.isSafeInteger(amount) || amount <= 0 || this.available(budgetId) < amount)
      throw new Error("Budget limit exceeded");
    const references = this.references.get(budgetId);
    if (!references.has(reference)) {
      budget.spent += amount;
      budget.reserved = Math.max(0, budget.reserved - amount);
      budget.references.push(reference);
      references.add(reference);
    }
    this.persist();
    return clone(budget);
  }
  available(budgetId) {
    const budget = this.require(budgetId);
    return budget.allocated - budget.reserved - budget.spent;
  }
  list() {
    return [...this.budgets.values()].map(clone);
  }
  require(budgetId) {
    const budget = this.budgets.get(budgetId);
    if (!budget) throw new Error(`Unknown budget: ${budgetId}`);
    return budget;
  }
  persist() {
    this.store?.set(this.key, this.list());
  }
};
function clone(budget) {
  return { ...budget, references: [...budget.references] };
}

// src/economy/fee-engine.ts
var FeeEngine = class {
  calculate(amount, model, volume = 0) {
    if (!Number.isSafeInteger(amount) || amount <= 0)
      throw new Error("Fee basis must be a positive integer");
    let fee = 0;
    if (model.kind === "fixed") fee = model.fixed;
    if (model.kind === "percentage")
      fee = percentage(amount, model.basisPoints);
    if (model.kind === "combined")
      fee = model.fixed + percentage(amount, model.basisPoints);
    if (model.kind === "monthly") fee = model.monthly;
    if (model.kind === "volume") {
      const tier = [...model.tiers].sort((a, b) => b.minimumVolume - a.minimumVolume).find((candidate) => volume >= candidate.minimumVolume);
      fee = percentage(amount, tier?.basisPoints ?? 0);
    }
    if (!Number.isSafeInteger(fee) || fee < 0 || fee > amount)
      throw new Error("Fee is outside the valid amount range");
    return { amount, fee, net: amount - fee, model: model.kind, basis: amount };
  }
};
function percentage(amount, basisPoints) {
  if (!Number.isSafeInteger(basisPoints) || basisPoints < 0 || basisPoints > 1e4)
    throw new Error("Basis points must be between 0 and 10000");
  return Math.floor(amount * basisPoints / 1e4);
}

// src/economy/merchant-economy.ts
var MerchantEconomyService = class {
  constructor(store, key = "merchant-contracts") {
    this.store = store;
    this.key = key;
    __publicField(this, "contracts", /* @__PURE__ */ new Map());
    __publicField(this, "fees", new FeeEngine());
    for (const contract of store?.get(key) ?? []) {
      if (contract?.merchantId)
        this.contracts.set(contract.merchantId, {
          ...contract,
          feeModel: cloneFee(contract.feeModel)
        });
    }
  }
  register(merchant, periodId, feeModel = { kind: "combined", fixed: 2, basisPoints: 150 }) {
    const existing = this.contracts.get(merchant.merchantId);
    if (existing) return { ...existing, feeModel: cloneFee(existing.feeModel) };
    const contract = {
      merchantId: merchant.merchantId,
      status: "active",
      category: "general-commerce",
      feeModel: cloneFee(feeModel),
      riskClass: "medium",
      contractVersion: 1,
      billingPeriodId: periodId,
      monthlyServiceFee: 0
    };
    this.contracts.set(merchant.merchantId, contract);
    this.persist();
    return { ...contract, feeModel: cloneFee(contract.feeModel) };
  }
  update(merchantId, patch) {
    const contract = this.require(merchantId);
    Object.assign(contract, patch, {
      contractVersion: contract.contractVersion + 1
    });
    this.persist();
    return { ...contract, feeModel: cloneFee(contract.feeModel) };
  }
  get(merchantId) {
    const contract = this.contracts.get(merchantId);
    return contract ? { ...contract, feeModel: cloneFee(contract.feeModel) } : void 0;
  }
  list() {
    return [...this.contracts.values()].map((contract) => ({
      ...contract,
      feeModel: cloneFee(contract.feeModel)
    }));
  }
  report(merchant, payments, periodId) {
    const contract = this.contracts.get(merchant.merchantId) ?? this.register(merchant, periodId);
    const merchantPayments = payments.filter(
      (payment) => payment.merchantId === merchant.merchantId
    );
    const gross = merchantPayments.filter(
      (payment) => payment.status === "paid" || payment.status === "refunded"
    ).reduce((sum, payment) => sum + payment.amount, 0);
    const refunded = merchantPayments.filter((payment) => payment.status === "refunded").reduce((sum, payment) => sum + payment.amount, 0);
    const fee = merchantPayments.filter((payment) => payment.status === "paid").reduce(
      (sum, payment) => sum + this.fees.calculate(payment.amount, contract.feeModel, gross).fee,
      0
    );
    return {
      merchantId: merchant.merchantId,
      periodId,
      gross,
      refunded,
      fee,
      net: gross - refunded - fee,
      transactionCount: merchantPayments.length,
      contractVersion: contract.contractVersion
    };
  }
  require(merchantId) {
    const contract = this.contracts.get(merchantId);
    if (!contract) throw new Error(`Unknown merchant contract: ${merchantId}`);
    return contract;
  }
  persist() {
    this.store?.set(this.key, this.list());
  }
};
function cloneFee(fee) {
  return fee.kind === "volume" ? { ...fee, tiers: fee.tiers.map((tier) => ({ ...tier })) } : { ...fee };
}

// src/economy/settlement.ts
var SettlementEngine = class {
  constructor(treasury, merchants, now = () => Date.now(), store, key = "settlement-batches") {
    this.treasury = treasury;
    this.merchants = merchants;
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "batches", /* @__PURE__ */ new Map());
    const raw = store?.get(key);
    if (raw) {
      const state = migrateState(
        raw,
        { batches: [] },
        this.now()
      ).data;
      for (const batch of state.batches)
        this.batches.set(batch.batchId, clone2(batch));
    }
  }
  createBatch(merchantId, periodId, payments) {
    const existing = [...this.batches.values()].find(
      (batch2) => batch2.merchantId === merchantId && batch2.periodId === periodId
    );
    if (existing) return clone2(existing);
    const candidates = payments.filter(
      (payment) => payment.merchantId === merchantId && payment.status === "paid"
    );
    const report = this.merchants.report(
      {
        merchantId,
        name: "",
        settlementAccountId: "",
        apiKey: "",
        createdAt: 0
      },
      candidates,
      periodId
    );
    const batch = {
      batchId: `batch_${Random.id(10)}`,
      periodId,
      merchantId,
      paymentIds: candidates.map((payment) => payment.paymentId),
      gross: report.gross,
      fees: report.fee,
      net: report.net,
      status: "open",
      attempts: 0,
      createdAt: this.now()
    };
    this.batches.set(batch.batchId, batch);
    this.persist();
    return clone2(batch);
  }
  process(batchId) {
    const batch = this.require(batchId);
    if (batch.status === "settled") {
      this.finalizePayout(batch);
      return clone2(batch);
    }
    batch.status = "processing";
    batch.attempts += 1;
    try {
      this.treasury.post({
        reference: `settlement:${batch.batchId}`,
        description: `Settlement clearing for ${batch.merchantId}`,
        debitAccountId: "treasury.settlement_clearing",
        creditAccountId: "treasury.merchant_payables",
        amount: batch.gross,
        periodId: batch.periodId
      });
      if (batch.fees > 0)
        this.treasury.post({
          reference: `fees:${batch.batchId}`,
          description: `HackPay fees for ${batch.merchantId}`,
          debitAccountId: "treasury.merchant_payables",
          creditAccountId: "treasury.fee_revenue",
          amount: batch.fees,
          periodId: batch.periodId
        });
      this.finalizePayout(batch);
      batch.status = "settled";
      batch.settledAt = this.now();
      batch.failureReason = void 0;
    } catch (error) {
      batch.status = "failed";
      batch.failureReason = error instanceof Error ? error.message : "Settlement failed";
    }
    this.persist();
    return clone2(batch);
  }
  finalizePayout(batch) {
    if (batch.net > 0)
      this.treasury.post({
        reference: `payout:${batch.batchId}`,
        description: `Merchant payout for ${batch.merchantId}`,
        debitAccountId: "treasury.merchant_payables",
        creditAccountId: "treasury.settlement_clearing",
        amount: batch.net,
        periodId: batch.periodId
      });
    if (batch.fees > 0)
      this.treasury.post({
        reference: `fee-settlement:${batch.batchId}`,
        description: `Settlement fee transfer for ${batch.merchantId}`,
        debitAccountId: "treasury.operating_cash",
        creditAccountId: "treasury.settlement_clearing",
        amount: batch.fees,
        periodId: batch.periodId
      });
  }
  reconcile(payments) {
    return [...this.batches.values()].map((batch) => {
      const actual = batch.paymentIds.map((id) => payments.find((payment) => payment.paymentId === id)).filter(Boolean);
      const valid = actual.every(
        (payment) => payment.status === "paid" || payment.status === "refunded"
      );
      return {
        batchId: batch.batchId,
        balanced: valid && batch.status === "settled",
        reason: valid ? void 0 : "payment status changed after batch creation"
      };
    });
  }
  list() {
    return [...this.batches.values()].map(clone2);
  }
  require(batchId) {
    const batch = this.batches.get(batchId);
    if (!batch) throw new Error(`Unknown settlement batch: ${batchId}`);
    return batch;
  }
  persist() {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: { batches: this.list() }
    });
  }
};
function clone2(batch) {
  return { ...batch, paymentIds: [...batch.paymentIds] };
}

// src/economy/liquidity.ts
var LiquidityService = class {
  constructor(treasury) {
    this.treasury = treasury;
  }
  forecast(input) {
    if (![input.expectedRevenue, input.expectedExpenses].every(
      Number.isSafeInteger
    ) || input.expectedRevenue < 0 || input.expectedExpenses < 0)
      throw new Error(
        "Liquidity forecast values must be non-negative integers"
      );
    const liquidity = this.treasury.getLiquidity();
    const projectedBalance = liquidity.availableCash + input.expectedRevenue - liquidity.merchantPayables - input.expectedExpenses - liquidity.riskReserves;
    return {
      availableCash: liquidity.availableCash,
      reservedCash: liquidity.reservedCash,
      openPayables: liquidity.merchantPayables,
      expectedRevenue: input.expectedRevenue,
      expectedExpenses: input.expectedExpenses,
      securityReserve: liquidity.riskReserves,
      projectedBalance,
      constrained: projectedBalance < 0
    };
  }
};

// src/economy/economic-events.ts
var EconomicImpactService = class {
  constructor(treasury, now = () => Date.now(), store, key = "economic-events") {
    this.treasury = treasury;
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "events", /* @__PURE__ */ new Map());
    const raw = store?.get(key);
    if (raw) {
      const state = migrateState(
        raw,
        { events: [] },
        this.now()
      ).data;
      for (const event of state.events)
        this.events.set(event.eventId, { ...event });
    }
  }
  record(input) {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Economic cost must be a positive integer");
    const reference = `economic:${input.type}:${input.sourceId}:${input.periodId}`;
    const existing = [...this.events.values()].find(
      (event2) => event2.reference === reference
    );
    if (existing) return { ...existing };
    this.treasury.post({
      reference,
      description: `${input.type} for ${input.sourceId}`,
      debitAccountId: expenseAccount(input.type),
      creditAccountId: "treasury.operating_cash",
      amount: input.amount,
      periodId: input.periodId,
      sourceEventId: input.sourceId
    });
    const event = {
      ...input,
      eventId: `econ_${Random.id(10)}`,
      reference,
      createdAt: this.now()
    };
    this.events.set(event.eventId, event);
    this.persist();
    return { ...event };
  }
  list() {
    return [...this.events.values()].map((event) => ({ ...event }));
  }
  persist() {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: { events: this.list() }
    });
  }
};
function expenseAccount(type) {
  if (type === "security_cost" || type === "recovery_cost")
    return "treasury.security_expenses";
  if (type === "infrastructure_cost") return "treasury.infrastructure_expenses";
  if (type === "payroll") return "treasury.payroll_expenses";
  return "treasury.operating_expenses";
}

// src/economy/bounty-platform.ts
var BountyPlatform = class {
  constructor(budgets, rewards, now = () => Date.now()) {
    this.budgets = budgets;
    this.rewards = rewards;
    this.now = now;
    __publicField(this, "bounties", /* @__PURE__ */ new Map());
    __publicField(this, "reports", /* @__PURE__ */ new Map());
  }
  create(input) {
    const bounty = {
      ...input,
      bountyId: `bounty_${Random.id(10)}`,
      status: "open",
      scope: {
        resourceIds: [...input.scope.resourceIds],
        allowedEvidence: [...input.scope.allowedEvidence]
      }
    };
    const sourceBudget = this.budgets.list().find((budget) => budget.budgetId === bounty.budgetId);
    if (!sourceBudget)
      throw new Error(`Unknown bounty budget: ${bounty.budgetId}`);
    if (sourceBudget.periodId !== bounty.periodId)
      throw new Error("Bounty budget period mismatch");
    if (sourceBudget.allocated - sourceBudget.spent < bounty.rewardAmount)
      throw new Error("Bounty budget is insufficient");
    if (!this.rewards.getBudget(bounty.budgetId))
      this.rewards.registerBudget({
        budgetId: bounty.budgetId,
        periodId: bounty.periodId,
        allocated: sourceBudget.allocated,
        startsAt: this.now(),
        endsAt: this.now() + 30 * 24 * 60 * 60 * 1e3
      });
    this.bounties.set(bounty.bountyId, bounty);
    return cloneBounty(bounty);
  }
  submit(input) {
    const bounty = this.require(input.bountyId);
    if (bounty.status !== "open") throw new Error("Bounty is closed");
    const duplicate = [...this.reports.values()].find(
      (report2) => report2.bountyId === input.bountyId && sameEvidence(report2.evidenceIds, input.evidenceIds)
    );
    const report = {
      reportId: `report_${Random.id(10)}`,
      bountyId: input.bountyId,
      playerIdentityId: input.playerIdentityId,
      evidenceIds: [...new Set(input.evidenceIds)],
      completeness: clamp(input.completeness),
      quality: clamp(input.quality),
      status: duplicate ? "duplicate" : "submitted",
      createdAt: this.now()
    };
    this.reports.set(report.reportId, report);
    return { ...report, evidenceIds: [...report.evidenceIds] };
  }
  validate(reportId) {
    const report = this.requireReport(reportId);
    const bounty = this.require(report.bountyId);
    if (report.status !== "submitted")
      throw new Error("Only submitted reports can be validated");
    if (report.completeness < 60 || report.quality < 60 || !report.evidenceIds.length) {
      report.status = "rejected";
      return cloneReport(report);
    }
    this.budgets.reserve(
      bounty.budgetId,
      bounty.rewardAmount,
      `bounty:${report.reportId}`
    );
    report.status = "validated";
    return cloneReport(report);
  }
  pay(reportId) {
    const report = this.requireReport(reportId);
    const bounty = this.require(report.bountyId);
    if (report.status !== "validated")
      throw new Error("Bounty report is not validated");
    this.budgets.spend(
      bounty.budgetId,
      bounty.rewardAmount,
      `bounty:${report.reportId}`
    );
    const reward = this.rewards.claimValidated({
      rewardType: "bug_bounty",
      operationId: report.reportId,
      playerIdentityId: report.playerIdentityId,
      budgetId: bounty.budgetId,
      periodId: bounty.periodId,
      basis: `quality:${report.quality}`,
      amount: bounty.rewardAmount
    });
    report.rewardId = reward.rewardId;
    report.status = "paid";
    return cloneReport(report);
  }
  listBounties() {
    return [...this.bounties.values()].map(cloneBounty);
  }
  listReports() {
    return [...this.reports.values()].map(cloneReport);
  }
  require(bountyId) {
    const bounty = this.bounties.get(bountyId);
    if (!bounty) throw new Error(`Unknown bounty: ${bountyId}`);
    return bounty;
  }
  requireReport(reportId) {
    const report = this.reports.get(reportId);
    if (!report) throw new Error(`Unknown bounty report: ${reportId}`);
    return report;
  }
};
function clamp(value) {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, Math.floor(value))) : 0;
}
function sameEvidence(left, right) {
  return [...left].sort().join("|") === [...right].sort().join("|");
}
function cloneBounty(bounty) {
  return {
    ...bounty,
    scope: {
      resourceIds: [...bounty.scope.resourceIds],
      allowedEvidence: [...bounty.scope.allowedEvidence]
    }
  };
}
function cloneReport(report) {
  return { ...report, evidenceIds: [...report.evidenceIds] };
}

// src/online/authoritative-contract.ts
var IntegrationModeController = class {
  constructor() {
    __publicField(this, "mode", "OFFLINE_LOCAL");
    __publicField(this, "negotiation");
  }
  getMode() {
    return this.mode;
  }
  getNegotiation() {
    return this.negotiation ? clone3(this.negotiation) : void 0;
  }
  useIntegrationTest() {
    this.mode = "INTEGRATION_TEST";
    this.negotiation = void 0;
  }
  async activateCreator(provider, requested) {
    const negotiation = await provider.negotiate(
      "hackpay.authoritative.v1",
      requested
    );
    const required = [
      "identity",
      "payments",
      "ledger",
      "persistence"
    ];
    if (negotiation.mode !== "CREATOR_AUTHORITATIVE" || required.some(
      (capability) => !negotiation.capabilities.find(
        (entry) => entry.capability === capability
      )?.supported
    ))
      throw new Error("Creator capability negotiation failed");
    this.negotiation = clone3(negotiation);
    this.mode = "CREATOR_AUTHORITATIVE";
    return clone3(negotiation);
  }
  disableCreator() {
    this.mode = "OFFLINE_LOCAL";
    this.negotiation = void 0;
  }
};
function clone3(value) {
  return {
    ...value,
    capabilities: value.capabilities.map((entry) => ({ ...entry }))
  };
}

// src/gameplay/expert-scenarios.ts
var DEFINITIONS = [
  {
    scenarioId: "payment-infrastructure-investigation",
    title: "Payment Infrastructure Investigation",
    summary: "Correlate gateway, risk, payment, settlement and monitoring evidence.",
    systems: ["gateway", "risk", "payments", "settlement", "monitor"],
    evidence: [
      {
        evidenceId: "gateway-correlation",
        label: "Gateway correlation trail",
        source: "gateway"
      },
      {
        evidenceId: "risk-decision",
        label: "Risk decision record",
        source: "risk"
      },
      {
        evidenceId: "settlement-delay",
        label: "Settlement delay record",
        source: "settlement"
      }
    ],
    findings: [
      {
        findingId: "processing-order",
        label: "Processing order reconstructed",
        requiredEvidence: ["gateway-correlation", "risk-decision"]
      },
      {
        findingId: "settlement-cause",
        label: "Settlement cause isolated",
        requiredEvidence: ["risk-decision", "settlement-delay"]
      }
    ],
    economicConsequences: [
      "review queue increases",
      "settlement remains quarantined until reconciliation"
    ]
  },
  {
    scenarioId: "enterprise-security-research",
    title: "Enterprise Security Research",
    summary: "Compare service versions, permissions and policy evidence in an isolated scope.",
    systems: ["identity", "firewall", "siem", "service-registry"],
    evidence: [
      {
        evidenceId: "service-version",
        label: "Service version inventory",
        source: "service-registry"
      },
      {
        evidenceId: "permission-boundary",
        label: "Permission boundary",
        source: "identity"
      },
      {
        evidenceId: "policy-history",
        label: "Policy version history",
        source: "firewall"
      }
    ],
    findings: [
      {
        findingId: "exposure-path",
        label: "Exposure path documented",
        requiredEvidence: ["service-version", "permission-boundary"]
      },
      {
        findingId: "policy-gap",
        label: "Policy gap reproduced in the sandbox",
        requiredEvidence: ["permission-boundary", "policy-history"]
      }
    ],
    economicConsequences: [
      "security review budget is reserved",
      "a validated report can enter the bounty workflow"
    ]
  },
  {
    scenarioId: "financial-reconciliation",
    title: "Financial Reconciliation",
    summary: "Reconcile synthetic payments, ledger references, queue state and settlement records.",
    systems: ["payments", "ledger", "queue", "settlement", "treasury"],
    evidence: [
      {
        evidenceId: "payment-reference",
        label: "Payment booking reference",
        source: "payments"
      },
      {
        evidenceId: "ledger-postings",
        label: "Balanced ledger postings",
        source: "ledger"
      },
      {
        evidenceId: "batch-state",
        label: "Settlement batch state",
        source: "settlement"
      }
    ],
    findings: [
      {
        findingId: "ledger-balanced",
        label: "Debit and credit totals reconcile",
        requiredEvidence: ["payment-reference", "ledger-postings"]
      },
      {
        findingId: "batch-reconciled",
        label: "Settlement batch reconciled",
        requiredEvidence: ["ledger-postings", "batch-state"]
      }
    ],
    economicConsequences: [
      "unreconciled funds remain reserved",
      "a duplicate payout is prevented"
    ]
  },
  {
    scenarioId: "long-term-monitoring",
    title: "Long-Term Monitoring Operation",
    summary: "Build a repeatable, allowlisted observation workflow over virtual services.",
    systems: ["monitor", "event-query", "operations", "jobs"],
    evidence: [
      {
        evidenceId: "baseline-snapshot",
        label: "Baseline service snapshot",
        source: "monitor"
      },
      {
        evidenceId: "change-event",
        label: "Version or availability change",
        source: "event-query"
      },
      {
        evidenceId: "correlation-report",
        label: "Correlated observation report",
        source: "jobs"
      }
    ],
    findings: [
      {
        findingId: "baseline-established",
        label: "Baseline established",
        requiredEvidence: ["baseline-snapshot"]
      },
      {
        findingId: "change-correlated",
        label: "Change correlated without guessing",
        requiredEvidence: [
          "baseline-snapshot",
          "change-event",
          "correlation-report"
        ]
      }
    ],
    economicConsequences: [
      "monitoring capacity is consumed",
      "periodic reward eligibility is evaluated by the server"
    ]
  },
  {
    scenarioId: "enterprise-incident",
    title: "Enterprise Incident",
    summary: "Contain and recover a multi-service incident using evidence and authorized workflows.",
    systems: [
      "siem",
      "incident-response",
      "identity",
      "service-mesh",
      "treasury"
    ],
    evidence: [
      {
        evidenceId: "correlated-alert",
        label: "Correlated security alert",
        source: "siem"
      },
      {
        evidenceId: "affected-service",
        label: "Affected service state",
        source: "service-mesh"
      },
      {
        evidenceId: "recovery-check",
        label: "Recovery consistency check",
        source: "incident-response"
      }
    ],
    findings: [
      {
        findingId: "incident-scoped",
        label: "Incident scope confirmed",
        requiredEvidence: ["correlated-alert", "affected-service"]
      },
      {
        findingId: "recovery-safe",
        label: "Recovery is safe to resume",
        requiredEvidence: ["affected-service", "recovery-check"]
      }
    ],
    economicConsequences: [
      "incident response costs are recorded",
      "quarantined services require recovery approval"
    ]
  }
];
var ExpertScenarioService = class {
  constructor(now = () => Date.now(), store, key = "expert-scenarios") {
    this.now = now;
    this.store = store;
    this.key = key;
    __publicField(this, "instances", /* @__PURE__ */ new Map());
    __publicField(this, "maxActive", 100);
    const raw = store?.get(key);
    if (!raw) return;
    try {
      const state = migrateState(raw, [], this.now());
      for (const instance of state.data.slice(-250)) {
        if (isInstance(instance))
          this.instances.set(instance.instanceId, clone4(instance));
      }
    } catch {
      store?.remove(key);
    }
  }
  definitions() {
    return DEFINITIONS.map(cloneDefinition);
  }
  start(input) {
    const definition = this.requireDefinition(input.scenarioId);
    const active = [...this.instances.values()].filter(
      (instance2) => instance2.state === "active" && instance2.playerIdentityId === input.playerIdentityId
    ).length;
    if (active >= this.maxActive)
      throw new Error("Active scenario limit exceeded");
    const at = this.now();
    const instance = {
      instanceId: `scenario_${Random.id(12)}`,
      scenarioId: definition.scenarioId,
      playerIdentityId: input.playerIdentityId,
      operationId: input.operationId,
      state: "active",
      stateVersion: 1,
      startedAt: at,
      updatedAt: at,
      observedEvidence: [],
      acceptedFindings: [],
      consequences: []
    };
    this.instances.set(instance.instanceId, instance);
    this.persist();
    return clone4(instance);
  }
  observe(instanceId, evidenceId) {
    const instance = this.requireActive(instanceId);
    const definition = this.requireDefinition(instance.scenarioId);
    if (!definition.evidence.some(
      (evidence) => evidence.evidenceId === evidenceId
    ))
      throw new Error("Evidence is not available in this scenario");
    if (!instance.observedEvidence.includes(evidenceId))
      instance.observedEvidence.push(evidenceId);
    this.touch(instance);
    return clone4(instance);
  }
  analyze(instanceId, findingId) {
    const instance = this.requireActive(instanceId);
    const definition = this.requireDefinition(instance.scenarioId);
    const finding = definition.findings.find(
      (candidate) => candidate.findingId === findingId
    );
    if (!finding) throw new Error("Finding is not available in this scenario");
    if (!finding.requiredEvidence.every(
      (id) => instance.observedEvidence.includes(id)
    ))
      throw new Error("Required evidence is incomplete");
    if (!instance.acceptedFindings.includes(findingId))
      instance.acceptedFindings.push(findingId);
    this.touch(instance);
    return clone4(instance);
  }
  complete(instanceId) {
    const instance = this.requireActive(instanceId);
    const definition = this.requireDefinition(instance.scenarioId);
    if (!definition.findings.every(
      (finding) => instance.acceptedFindings.includes(finding.findingId)
    ))
      throw new Error("Scenario findings are incomplete");
    instance.state = "completed";
    instance.consequences = [...definition.economicConsequences];
    this.touch(instance);
    return clone4(instance);
  }
  fail(instanceId, reason) {
    const instance = this.requireActive(instanceId);
    instance.state = "failed";
    instance.lastError = reason.slice(0, 240);
    this.touch(instance);
    return clone4(instance);
  }
  abandon(instanceId) {
    const instance = this.requireActive(instanceId);
    instance.state = "abandoned";
    this.touch(instance);
    return clone4(instance);
  }
  list(playerIdentityId) {
    return [...this.instances.values()].filter(
      (instance) => !playerIdentityId || instance.playerIdentityId === playerIdentityId
    ).map(clone4);
  }
  get(instanceId) {
    const instance = this.instances.get(instanceId);
    return instance ? clone4(instance) : void 0;
  }
  requireActive(instanceId) {
    const instance = this.instances.get(instanceId);
    if (!instance) throw new Error(`Unknown scenario: ${instanceId}`);
    if (instance.state !== "active")
      throw new Error(`Scenario is ${instance.state}`);
    return instance;
  }
  requireDefinition(scenarioId) {
    const definition = DEFINITIONS.find(
      (candidate) => candidate.scenarioId === scenarioId
    );
    if (!definition) throw new Error(`Unknown expert scenario: ${scenarioId}`);
    return definition;
  }
  touch(instance) {
    instance.updatedAt = this.now();
    instance.stateVersion += 1;
    this.persist();
  }
  persist() {
    this.trimHistory();
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: [...this.instances.values()]
    });
  }
  trimHistory() {
    if (this.instances.size <= 250) return;
    for (const [instanceId, instance] of this.instances) {
      if (this.instances.size <= 250) break;
      if (instance.state !== "active") this.instances.delete(instanceId);
    }
    while (this.instances.size > 250)
      this.instances.delete(this.instances.keys().next().value);
  }
};
function isInstance(value) {
  if (!value || typeof value !== "object") return false;
  const instance = value;
  return typeof instance.instanceId === "string" && typeof instance.scenarioId === "string" && typeof instance.playerIdentityId === "string" && typeof instance.operationId === "string" && Array.isArray(instance.observedEvidence) && Array.isArray(instance.acceptedFindings);
}
function clone4(instance) {
  return {
    ...instance,
    observedEvidence: [...instance.observedEvidence],
    acceptedFindings: [...instance.acceptedFindings],
    consequences: [...instance.consequences]
  };
}
function cloneDefinition(definition) {
  return {
    ...definition,
    systems: [...definition.systems],
    evidence: definition.evidence.map((evidence) => ({ ...evidence })),
    findings: definition.findings.map((finding) => ({
      ...finding,
      requiredEvidence: [...finding.requiredEvidence]
    })),
    economicConsequences: [...definition.economicConsequences]
  };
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
    __publicField(this, "billingPeriods");
    __publicField(this, "treasury");
    __publicField(this, "budgets");
    __publicField(this, "merchants");
    __publicField(this, "settlements");
    __publicField(this, "liquidity");
    __publicField(this, "economicImpacts");
    __publicField(this, "bounties");
    __publicField(this, "jobHandlers");
    __publicField(this, "integrationMode");
    __publicField(this, "expertScenarios");
    __publicField(this, "now");
    __publicField(this, "adminKey");
    __publicField(this, "stateStore");
    __publicField(this, "seenAlertIds", /* @__PURE__ */ new Set());
    this.now = options.now ?? (() => Date.now());
    this.adminKey = options.adminKey ?? "hackpay-local-admin";
    this.integrationMode = new IntegrationModeController();
    this.expertScenarios = new ExpertScenarioService(
      this.now,
      options.stateStore
    );
    this.stateStore = options.stateStore;
    this.registry = new EnterpriseRegistry(this.now);
    this.tickets = new SupportTicketService(this.now);
    this.maintenance = new MaintenanceService(this.now);
    this.operations = new OperationService(
      this.now,
      options.stateStore ? new OperationStore(options.stateStore, "operations", this.now) : void 0
    );
    this.jobs = new VirtualJobManager(this.now, options.stateStore, "jobs");
    this.jobHandlers = new PlayerJobHandlerRegistry();
    this.jobHandlers.registerBuiltIns();
    this.jobScheduler = new PlayerJobScheduler(this.jobs, this.jobHandlers);
    this.assets = new VirtualAssetRegistry(this.now);
    this.billingPeriods = new BillingPeriodService(
      this.now,
      options.stateStore
    );
    const period = this.billingPeriods.ensureCurrent();
    this.treasury = new EnterpriseTreasury(this.now, options.stateStore);
    this.treasury.fund(
      1e5,
      "enterprise:phase6:opening-capital",
      period.periodId
    );
    this.rewards = new GameplayRewardLedger(
      this.now,
      options.stateStore,
      "rewards",
      this.treasury
    );
    this.budgets = new BudgetService(this.now, options.stateStore);
    const departmentBudgets = [
      ["Engineering", 15e3],
      ["Infrastructure", 2e4],
      ["Security", 25e3],
      ["Finance", 12e3],
      ["Support", 8e3],
      ["Compliance", 9e3],
      ["Operations", 14e3],
      ["Research", 1e4]
    ];
    for (const [department, allocated] of departmentBudgets)
      this.budgets.ensure(
        { department, periodId: period.periodId, allocated },
        `budget:${period.periodId}:${department.toLowerCase()}`
      );
    this.merchants = new MerchantEconomyService(options.stateStore);
    for (const merchant of options.payments.getMerchants())
      this.merchants.register(merchant, period.periodId);
    this.settlements = new SettlementEngine(
      this.treasury,
      this.merchants,
      this.now,
      options.stateStore
    );
    this.liquidity = new LiquidityService(this.treasury);
    this.economicImpacts = new EconomicImpactService(
      this.treasury,
      this.now,
      options.stateStore
    );
    this.bounties = new BountyPlatform(this.budgets, this.rewards, this.now);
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
  registerMerchant(merchant) {
    return this.merchants.register(
      merchant,
      this.billingPeriods.ensureCurrent().periodId
    );
  }
  recordPaymentCapture(payment) {
    if (payment.status !== "paid") return void 0;
    this.registerMerchant(
      this.options.payments.getMerchant(payment.merchantId) ?? {
        merchantId: payment.merchantId,
        name: "Unknown merchant",
        settlementAccountId: payment.settlementAccountId ?? "",
        apiKey: "",
        createdAt: payment.createdAt
      }
    );
    const periodId = this.billingPeriods.ensureCurrent().periodId;
    return this.settlements.createBatch(
      payment.merchantId,
      periodId,
      this.options.payments.getPayments().filter((candidate) => candidate.merchantId === payment.merchantId)
    );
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
        "POST /v1/payments/{id}/refund",
        "GET /v1/player/scenarios",
        "POST /v1/player/scenarios",
        "POST /v1/player/scenarios/{id}/observe",
        "POST /v1/player/scenarios/{id}/analyze",
        "POST /v1/player/scenarios/{id}/complete",
        "GET /v1/admin/economy",
        "GET /v1/admin/settlements"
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
  getIdentityPortal(adminKey) {
    const authorized = adminKey === this.adminKey;
    if (!authorized) {
      return {
        access: "restricted",
        message: "Administrative identity details require authorized access.",
        identities: this.options.security.identities.list().map((identity) => ({
          identityId: identity.identityId,
          kind: identity.kind,
          displayName: identity.displayName,
          zone: identity.zone
        })),
        sessions: [],
        policies: []
      };
    }
    return {
      access: "authorized",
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
      rewards: this.rewards.list(),
      economy: this.getFinancialOperationsData(),
      budgets: this.budgets.list(),
      bounties: {
        bounties: this.bounties.listBounties(),
        reports: this.bounties.listReports()
      },
      integration: {
        mode: this.integrationMode.getMode(),
        negotiation: this.integrationMode.getNegotiation()
      }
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
  getSentinelData(options = {}) {
    const limit = boundedPageSize(options.pageSize);
    const query = this.eventQueries.query({ pageSize: limit });
    return {
      status: this.options.security.soc.getStatus(),
      events: options.compact ? query.events : this.options.security.soc.listEvents(),
      alerts: options.compact ? this.options.security.soc.listAlerts().slice(-limit) : this.options.security.soc.listAlerts(),
      incidents: options.compact ? this.options.security.incidents.list().slice(-limit) : this.options.security.incidents.list(),
      query
    };
  }
  getNetworkManagerData(options = {}) {
    const limit = boundedPageSize(options.pageSize);
    this.syncFromMesh();
    return {
      services: this.registry.listServices(),
      topology: this.options.mesh.getTopology(),
      exchanges: options.compact ? this.options.mesh.getExchanges().slice(-limit) : this.options.mesh.getExchanges(),
      policies: this.options.security.policies.list(),
      firewall: this.options.security.firewall.getStatus(),
      ...options.compact ? {} : {
        serviceHistory: Object.fromEntries(
          this.registry.listServices().map((service2) => [
            service2.serviceId,
            this.registry.getHistory(service2.serviceId)
          ])
        )
      }
    };
  }
  getFinancialOperationsData(options = {}) {
    const limit = boundedPageSize(options.pageSize);
    const payments = this.options.payments.getPayments();
    const period = this.billingPeriods.ensureCurrent();
    return {
      payments: options.compact ? payments.slice(-limit) : payments,
      checkoutSessions: options.compact ? this.options.payments.getCheckoutSessions().slice(-limit) : this.options.payments.getCheckoutSessions(),
      ledger: options.compact ? this.options.backend.getLedgerTransactions().slice(-limit) : this.options.backend.getLedgerTransactions(),
      accounts: ["player-demo", "merchant-demo"].map((accountId) => this.options.backend.getAccount(accountId)).filter(Boolean),
      treasury: {
        accounts: this.treasury.listAccounts(),
        entries: options.compact ? this.treasury.listEntries().slice(-limit) : this.treasury.listEntries(),
        reconciliation: this.treasury.reconcile()
      },
      budgets: this.budgets.list(),
      merchantContracts: this.merchants.list(),
      settlements: options.compact ? this.settlements.list().slice(-limit) : this.settlements.list(),
      liquidity: this.liquidity.forecast({
        expectedRevenue: 0,
        expectedExpenses: 0
      }),
      billingPeriod: period,
      economicEvents: this.economicImpacts.list()
    };
  }
  getForensicsData(options = {}) {
    const limit = boundedPageSize(options.pageSize);
    const eventQuery = this.eventQueries.query({
      source: "security",
      pageSize: limit
    });
    return {
      cases: this.options.security.forensics.listCases(),
      events: options.compact ? eventQuery.events : this.options.security.soc.listEvents(),
      incidents: options.compact ? this.options.security.incidents.list().slice(-limit) : this.options.security.incidents.list(),
      eventQuery
    };
  }
  getOperationsData() {
    return {
      operations: this.operations.refresh(),
      sandboxPayments: this.paymentSandbox.list(),
      jobs: this.jobs.list(),
      virtualAssets: this.assets.list(),
      rewards: this.rewards.list(),
      bounties: {
        bounties: this.bounties.listBounties(),
        reports: this.bounties.listReports()
      },
      expertScenarios: {
        definitions: this.expertScenarios.definitions(),
        instances: this.expertScenarios.list()
      }
    };
  }
  startExpertScenario(input) {
    this.capabilities.require(input.playerIdentityId, "operations:create");
    const operation = this.operations.list().find((candidate) => candidate.operationId === input.operationId);
    if (!operation || operation.playerIdentityId !== input.playerIdentityId)
      throw new Error("Operation is not owned by the player");
    return this.expertScenarios.start(input);
  }
  observeExpertScenario(instanceId, playerIdentityId, evidenceId) {
    const instance = this.expertScenarios.get(instanceId);
    if (!instance || instance.playerIdentityId !== playerIdentityId)
      throw new Error("Scenario is not owned by the player");
    this.capabilities.require(playerIdentityId, "events:read");
    return this.expertScenarios.observe(instanceId, evidenceId);
  }
  analyzeExpertScenario(instanceId, playerIdentityId, findingId) {
    const instance = this.expertScenarios.get(instanceId);
    if (!instance || instance.playerIdentityId !== playerIdentityId)
      throw new Error("Scenario is not owned by the player");
    this.capabilities.require(playerIdentityId, "events:read");
    return this.expertScenarios.analyze(instanceId, findingId);
  }
  completeExpertScenario(instanceId, playerIdentityId) {
    const instance = this.expertScenarios.get(instanceId);
    if (!instance || instance.playerIdentityId !== playerIdentityId)
      throw new Error("Scenario is not owned by the player");
    this.capabilities.require(playerIdentityId, "operations:create");
    return this.expertScenarios.complete(instanceId);
  }
  runDailyOperations() {
    this.syncFromMesh();
    this.maintenance.refresh();
    this.operations.refresh();
    const jobRun = this.jobScheduler.runDue(this, this.now());
    const period = this.billingPeriods.ensureCurrent();
    for (const alert of this.options.security.soc.listAlerts().filter((candidate) => candidate.status !== "closed")) {
      const amount = alert.severity === "critical" ? 250 : alert.severity === "high" ? 100 : 25;
      this.economicImpacts.record({
        type: "security_cost",
        sourceId: alert.alertId,
        amount,
        periodId: period.periodId,
        budgetId: `budget:${period.periodId}:security`
      });
    }
    this.saveState();
    return {
      tickets: this.syncSecurityTickets(),
      serviceCount: this.registry.listServices().length,
      operations: this.operations.list().length,
      dueJobs: jobRun.processed,
      completedJobs: jobRun.completed,
      failedJobs: jobRun.failed,
      economy: this.liquidity.forecast({
        expectedRevenue: 0,
        expectedExpenses: 0
      })
    };
  }
  runEventJobs(eventType) {
    return this.jobScheduler.triggerEvent(this, eventType, this.now());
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
    return this.jobs.listByOwner(identityId);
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
function boundedPageSize(value) {
  return Math.min(50, Math.max(1, Math.floor(value ?? 25)));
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
var portal_default = `<!doctype html>\r
<html><head><meta charset="utf-8"><style>\r
:root{color-scheme:dark;font:14px Inter,Arial,sans-serif;background:#0d1424;color:#edf2ff}body{margin:0;padding:24px;background:linear-gradient(135deg,#101a2d,#1b1630);min-height:100vh}header{border-bottom:1px solid #3c4d72;padding-bottom:14px;margin-bottom:16px}.brand{color:#8fe0c0;font-size:12px;letter-spacing:.12em}.title{font-size:25px;margin:6px 0}.subtitle{color:#aab8d6}.toolbar{display:flex;gap:8px;flex-wrap:wrap;margin:14px 0}button{background:#5268d8;color:#fff;border:0;border-radius:6px;padding:9px 13px;cursor:pointer}button.secondary{background:#263451}.summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.metric,.panel{background:#17243d;border:1px solid #304369;border-radius:9px;padding:12px}.metric small{display:block;color:#9eafd0;text-transform:uppercase;font-size:11px}.metric strong{display:block;font-size:22px;margin-top:5px}.panel{margin-top:12px}.panel h2{margin:0 0 9px;color:#cbd6ff;font-size:16px}.list{display:grid;gap:7px}.row{display:flex;justify-content:space-between;gap:10px;border-bottom:1px solid #293a5d;padding:7px 0}.row:last-child{border-bottom:0}.key{color:#9eafd0}.value{text-align:right;overflow-wrap:anywhere}.raw{display:none;white-space:pre-wrap;background:#080d18;padding:12px;border-radius:8px;max-height:45vh;overflow:auto}input{background:#0b1220;border:1px solid #405277;color:#fff;border-radius:5px;padding:8px}\r
</style></head>\r
<body><header><div class="brand">HACKPAY / ENTERPRISE FINANCE</div><div class="title" id="title">Corporate Portal</div><div class="subtitle">Operational data from the local HackPay runtime.</div></header><div class="toolbar"><input id="access" type="password" placeholder="Admin key, if required"><button id="refresh">Refresh</button><button id="rotate" class="secondary">Rotate merchant key</button><button id="ticket" class="secondary">Create support ticket</button><button id="rawToggle" class="secondary">Developer JSON</button></div><main id="content">Loading\u2026</main><pre id="raw" class="raw"></pre>\r
<script>\r
const el=(tag,props={})=>{const node=document.createElement(tag);Object.entries(props).forEach(([key,value])=>{if(key==='text')node.textContent=String(value);else if(key==='className')node.className=String(value);else node.setAttribute(key,String(value))});return node};\r
const show=(v)=>v===null||v===undefined?'\u2014':typeof v==='object'?JSON.stringify(v):String(v);\r
function render(data){const root=document.getElementById('content');root.replaceChildren();if(!data||typeof data!=='object'){root.textContent=show(data);return}const entries=Object.entries(data);const summary=el('div',{className:'summary'});entries.filter(([,v])=>typeof v!=='object').slice(0,6).forEach(([key,value])=>{const metric=el('div',{className:'metric'});metric.append(el('small',{text:key}),el('strong',{text:show(value)}));summary.append(metric)});root.append(summary);entries.filter(([,v])=>Array.isArray(v)||typeof v==='object').slice(0,8).forEach(([key,value])=>{const panel=el('section',{className:'panel'});panel.append(el('h2',{text:key}));const list=el('div',{className:'list'});if(Array.isArray(value)){value.slice(0,20).forEach((item,index)=>{const row=el('div',{className:'row'});row.append(el('span',{className:'key',text:\`\${index+1}\`}),el('span',{className:'value',text:show(item)}));list.append(row)})}else Object.entries(value||{}).slice(0,20).forEach(([child,val])=>{const row=el('div',{className:'row'});row.append(el('span',{className:'key',text:child}),el('span',{className:'value',text:show(val)}));list.append(row)});panel.append(list);root.append(panel)})}\r
function refresh(){try{const data=typeof getPortalData==='function'?getPortalData(document.getElementById('access').value):{error:'Portal export unavailable'};render(data);document.getElementById('raw').textContent=JSON.stringify(data,null,2)}catch(error){render({error:String(error)})}}\r
function rotate(){try{const data=typeof rotateMerchantKey==='function'?rotateMerchantKey():{error:'Key rotation is only available in the merchant portal'};render(data)}catch(error){render({error:String(error)})}}\r
function ticket(){try{const data=typeof createTicket==='function'?createTicket():{error:'Ticket creation is only available in the support portal'};render(data)}catch(error){render({error:String(error)})}}\r
document.getElementById('refresh').addEventListener('click',refresh);document.getElementById('rotate').addEventListener('click',rotate);document.getElementById('ticket').addEventListener('click',ticket);document.getElementById('rawToggle').addEventListener('click',()=>{const raw=document.getElementById('raw');raw.style.display=raw.style.display==='block'?'none':'block'});refresh();\r
</script></body></html>\r
`;

// src/applications/pages/developer.html
var developer_default = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#0f1729;color:#edf2ff;font:14px Arial}h1{color:#9eb0ff}.toolbar{display:flex;gap:8px;flex-wrap:wrap}button{padding:9px 13px;background:#5268d8;color:#fff;border:0;border-radius:6px}section{margin-top:14px;padding:14px;background:#182641;border:1px solid #33476f;border-radius:8px}li{margin:7px 0;color:#d4def9}pre{display:none;white-space:pre-wrap;background:#080d18;padding:12px;border-radius:8px}</style></head><body><h1>HackPay Developer Portal</h1><p>Build against the versioned checkout, payment, webhook and player-tool contracts.</p><div class="toolbar"><button id="load">Load reference</button><button id="rawToggle">Developer JSON</button></div><main id="view">Loading\u2026</main><pre id="raw"></pre><script>\r
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n};function render(data){const root=document.getElementById('view');root.replaceChildren();if(!data||typeof data!=='object'){root.append(el('p',data));return}const intro=el('section');intro.append(el('h2',\`API version: \${data.version||'unknown'}\`),el('p',data.baseUrl||'Local contract'));root.append(intro);['endpoints','authentication','permissions','errorCodes','changelog'].forEach(key=>{if(!data[key])return;const section=el('section');section.append(el('h2',key));const list=el('ul');(Array.isArray(data[key])?data[key]:[data[key]]).slice(0,40).forEach(item=>list.append(el('li',typeof item==='object'?JSON.stringify(item):item)));section.append(list);root.append(section)})}function load(){try{const data=typeof getDeveloperDocs==='function'?getDeveloperDocs():{error:'Developer export unavailable'};render(data);document.getElementById('raw').textContent=JSON.stringify(data,null,2)}catch(error){render({error:String(error)})}}document.getElementById('load').addEventListener('click',load);document.getElementById('rawToggle').addEventListener('click',()=>{const raw=document.getElementById('raw');raw.style.display=raw.style.display==='block'?'none':'block'});load();\r
</script></body></html>\r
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
var app_default = `<!doctype html>\r
<html><head><meta charset="utf-8"><style>\r
body{margin:0;padding:18px;background:#101528;color:#eef2ff;font:14px Arial,sans-serif}h2{color:#a7b5ff;margin:0 0 4px}p{color:#9aa8c7}.toolbar,.nav{display:flex;gap:6px;margin:12px 0;flex-wrap:wrap}button{padding:8px 12px;background:#5268d8;color:#fff;border:0;border-radius:6px;cursor:pointer}button.secondary{background:#283451}.nav button{background:#18233b;border:1px solid #3b4d79}.nav button.selected{background:#5b74e6}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin:10px 0}.card,.section{background:#19223b;border:1px solid #2d3b61;border-radius:8px;padding:10px}.label{font-size:11px;text-transform:uppercase;color:#92a3ce}.value{font-size:20px;margin-top:5px}.section{margin-top:10px}.section h3{margin:0 0 6px;color:#cbd5ff}table{width:100%;border-collapse:collapse;background:#0b1020}th,td{text-align:left;padding:7px;border-bottom:1px solid #273351;font-size:12px;vertical-align:top}th{color:#9eaff0}pre{white-space:pre-wrap;background:#090c15;padding:12px;border-radius:8px;max-height:50vh;overflow:auto;display:none}\r
</style></head>\r
<body><h2 id="title">HackPay Enterprise Application</h2><p id="subtitle">Loading application profile\u2026</p><nav id="nav" class="nav"></nav><div class="toolbar"><button id="refresh">Refresh data</button><button id="action" hidden>Run operation</button><button class="secondary" id="rawToggle">Show raw JSON</button></div><div id="view">Loading\u2026</div><pre id="raw"></pre>\r
<script>\r
const el=(tag,props={})=>{const node=document.createElement(tag);Object.entries(props).forEach(([key,value])=>{if(key==='text')node.textContent=String(value);else if(key==='className')node.className=String(value);else node.setAttribute(key,String(value))});return node};const display=value=>value===null||value===undefined?'\u2014':typeof value==='object'?JSON.stringify(value):String(value);let currentData={};let selectedSection='';\r
function render(value){currentData=value||{};const root=document.getElementById('view');root.replaceChildren();if(!value||typeof value!=='object'){root.textContent=display(value);return}const entries=Object.entries(value).filter(([key])=>!selectedSection||key===selectedSection);const grid=el('div',{className:'grid'});entries.filter(([,item])=>typeof item!=='object').slice(0,8).forEach(([key,item])=>{const card=el('div',{className:'card'});card.append(el('div',{className:'label',text:key}),el('div',{className:'value',text:display(item)}));grid.append(card)});if(grid.childElementCount)root.append(grid);entries.filter(([,item])=>Array.isArray(item)||typeof item==='object').slice(0,8).forEach(([key,item])=>{const section=el('section',{className:'section'});section.append(el('h3',{text:key}));if(Array.isArray(item)&&item.length&&typeof item[0]==='object'){const table=el('table');const row=el('tr');const keys=[...new Set(item.flatMap(object=>Object.keys(object)))].slice(0,7);keys.forEach(column=>row.append(el('th',{text:column})));const head=el('thead');head.append(row);const body=el('tbody');item.slice(0,40).forEach(object=>{const dataRow=el('tr');keys.forEach(column=>dataRow.append(el('td',{text:display(object[column])})));body.append(dataRow)});table.append(head,body);section.append(table)}else{const detail=el('pre',{text:JSON.stringify(item,null,2)});detail.style.display='block';section.append(detail)}root.append(section)})}\r
function renderNav(profile){document.getElementById('title').textContent=profile?.title||'HackPay Enterprise Application';document.getElementById('subtitle').textContent=profile?.subtitle||'Runtime data';const nav=document.getElementById('nav');nav.replaceChildren();(profile?.sections||[]).forEach(section=>{const button=el('button',{text:section});button.addEventListener('click',()=>{selectedSection=selectedSection===section?'':section;renderNav(profile);render(currentData)});if(selectedSection===section)button.className='selected';nav.append(button)});const action=document.getElementById('action');action.hidden=typeof runAppAction!=='function';if(profile?.actionLabel)action.textContent=profile.actionLabel}\r
function refresh(){try{const profile=typeof getAppProfile==='function'?getAppProfile():{};renderNav(profile);const value=typeof getAppData==='function'?getAppData():{error:'App export unavailable'};render(value);document.getElementById('raw').textContent=JSON.stringify(value,null,2)}catch(error){render({error:String(error)})}}\r
function action(){try{const value=typeof runAppAction==='function'?runAppAction():{error:'No authorized action configured'};render(value);document.getElementById('raw').textContent=JSON.stringify(value,null,2)}catch(error){render({error:String(error)})}}\r
document.getElementById('refresh').addEventListener('click',refresh);document.getElementById('action').addEventListener('click',action);document.getElementById('rawToggle').addEventListener('click',()=>{const raw=document.getElementById('raw');raw.style.display=raw.style.display==='block'?'none':'block'});refresh();\r
</script></body></html>\r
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
      getAppData: () => getEnterpriseRuntime().getSentinelData({ compact: true }),
      runAppAction: () => getEnterpriseRuntime().runDailyOperations(),
      getAppProfile: () => ({
        title: "HackPay Sentinel",
        subtitle: "Security operations, incidents and evidence correlation",
        sections: ["status", "events", "alerts", "incidents", "query"],
        actionLabel: "Run authorized daily checks"
      })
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
      getAppData: () => getEnterpriseRuntime().getNetworkManagerData({ compact: true }),
      getAppProfile: () => ({
        title: "HackPay Network Manager",
        subtitle: "Service topology, zones, dependencies and capacity",
        sections: ["services", "topology", "exchanges", "policies", "firewall"]
      })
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
      getAppData: () => getEnterpriseRuntime().getFinancialOperationsData({ compact: true }),
      getAppProfile: () => ({
        title: "HackPay Financial Operations",
        subtitle: "Ledger, treasury, liquidity, budgets and settlements",
        sections: ["payments", "ledger", "treasury", "budgets", "settlements"]
      })
    });
  }
};
HackPayFinancialOperations = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayFinancialOperations);
var HackPayIdentityManager = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Identity Manager");
    __publicField(this, "Title", "HackPay Identity Manager");
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getIdentityPortal("hackpay-local-admin"),
      getAppProfile: () => ({
        title: "HackPay Identity Manager",
        subtitle: "Authorized identities, sessions, policies and key versions",
        sections: ["identities", "sessions", "policies"]
      })
    });
  }
};
HackPayIdentityManager = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayIdentityManager);
var HackPayForensics = class extends HackPayDesktopApp {
  constructor() {
    super(...arguments);
    __publicField(this, "AppName", "HackPay Forensics");
    __publicField(this, "Title", "HackPay Forensics");
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getForensicsData({ compact: true }),
      getAppProfile: () => ({
        title: "HackPay Forensics Workbench",
        subtitle: "Evidence integrity, event timelines and investigation cases",
        sections: ["cases", "events", "incidents", "eventQuery"]
      })
    });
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
      runAppAction: () => getEnterpriseRuntime().runDailyOperations(),
      getAppProfile: () => ({
        title: "HackPay Enterprise Control",
        subtitle: "Company state, budgets, maintenance and integration mode",
        sections: [
          "services",
          "employees",
          "maintenance",
          "economy",
          "integration"
        ],
        actionLabel: "Run authorized enterprise checks"
      })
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
    __publicField(this, "Exports", {
      getAppData: () => getEnterpriseRuntime().getSupportPortal(),
      getAppProfile: () => ({
        title: "HackPay Service Desk",
        subtitle: "Support tickets, ownership and operational follow-up",
        sections: ["tickets", "employees"]
      })
    });
  }
};
HackPayServiceDesk = __decorateClass([
  import_hackhub_content_sdk4.RegisterApp
], HackPayServiceDesk);

// src/applications/phone-apps.ts
var import_hackhub_content_sdk5 = require("@hotbunny/hackhub-content-sdk");

// src/applications/pages/mobile.html
var mobile_default = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:18px;background:#10131d;color:#eef2ff;font:14px Arial}h2{color:#9eb0ff}.toolbar{display:flex;gap:6px}button{padding:9px;background:#5268d8;color:#fff;border:0;border-radius:6px}.cards{display:grid;gap:8px;margin-top:12px}.card{padding:12px;background:#1a2740;border:1px solid #354970;border-radius:8px}.label{color:#9eb0d0;font-size:11px;text-transform:uppercase}.value{margin-top:5px;font-size:18px}pre{display:none;white-space:pre-wrap;background:#080b13;padding:12px;border-radius:8px}</style></head><body><h2 id="title">HackPay Mobile</h2><div class="toolbar"><button id="refresh">Refresh</button><button id="notify">Notify</button><button id="rawToggle">Developer JSON</button></div><main id="view">Loading\u2026</main><pre id="raw"></pre><script>\r
const el=(tag,props={})=>{const n=document.createElement(tag);Object.entries(props).forEach(([key,value])=>{if(key==='text')n.textContent=String(value);else if(key==='className')n.className=String(value)});return n};function render(data){const root=document.getElementById('view');root.replaceChildren();const cards=el('div',{className:'cards'});if(data&&typeof data==='object')Object.entries(data).slice(0,16).forEach(([key,value])=>{const card=el('div',{className:'card'});card.append(el('div',{className:'label',text:key}),el('div',{className:'value',text:typeof value==='object'?JSON.stringify(value):value}));cards.append(card)});else cards.append(el('div',{className:'card',text:data}));root.append(cards)}function refresh(){try{const data=typeof getMobileData==='function'?getMobileData():{error:'Mobile export unavailable'};render(data);document.getElementById('raw').textContent=JSON.stringify(data,null,2)}catch(error){render({error:String(error)})}}document.getElementById('refresh').addEventListener('click',refresh);document.getElementById('notify').addEventListener('click',()=>{if(window.HackhubSDK&&HackhubSDK.Phone)HackhubSDK.Phone.alert({title:'HackPay',message:'Security state refreshed.'})});document.getElementById('rawToggle').addEventListener('click',()=>{const raw=document.getElementById('raw');raw.style.display=raw.style.display==='block'?'none':'block'});refresh();\r
</script></body></html>\r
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
    __publicField(this, "Exports", {
      getMobileData: () => getEnterpriseRuntime().getSentinelData({ compact: true })
    });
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
function ensureAccount(backend, account) {
  if (!backend.getAccount(account.accountId)) backend.createAccount(account);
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
    const saveStore = new SaveStateStore();
    const backend = new OfflineBackend(saveStore);
    ensureAccount(backend, {
      accountId: "player-demo",
      iban: "HP00OFFLINEPLAYER",
      owner: "Demo Player",
      balance: 1e4
    });
    ensureAccount(backend, {
      accountId: "merchant-demo",
      iban: "HP00OFFLINEMERCHANT",
      owner: "Demo Merchant",
      balance: 0
    });
    const extensions = new ExtensionHost();
    extensions.register(createTransactionLabExtension());
    const service2 = new PaymentService(
      backend,
      () => Date.now(),
      extensions,
      saveStore
    );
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
    const demoMerchant = service2.getMerchants().find((merchant) => merchant.name === "Demo Shop") ?? service2.registerMerchant({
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
      stateStore: saveStore,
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
      enterprise.developerApi,
      enterprise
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
        enterprise.runEventJobs("payment.created");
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
        enterprise.runEventJobs("payment.paid");
        if (payment) enterprise.recordPaymentCapture(payment);
        if (!payment || !merchant?.webhookUrl || !merchant.webhookSecret)
          return;
        void this.deliverWebhook(
          merchant.webhookUrl,
          merchant.webhookSecret,
          payment,
          extensions,
          monitor
        );
      }),
      extensions.on("payment.refunded", () => {
        enterprise.runEventJobs("payment.refunded");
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
