import { Random } from "../core/random.js";
import type { Account, TransferReceipt } from "../core/types.js";
import { OfflineBackend } from "../core/offline-backend.js";
import type {
  CreatorOnlineFinanceTransport,
  OnlinePaymentCreateInput,
  OnlinePaymentState,
} from "./online-backend.js";

interface MockBudget {
  budgetId: string;
  allocated: number;
  reserved: number;
  claimed: number;
}
export interface MockFinanceSnapshot {
  accounts: Account[];
  payments: OnlinePaymentState[];
  budgets: MockBudget[];
  version: number;
}

/** Stateful local contract test double; it is never a multiplayer backend. */
export class MockOnlineFinanceTransport implements CreatorOnlineFinanceTransport {
  private readonly backend = new OfflineBackend();
  private readonly payments = new Map<string, OnlinePaymentState>();
  private readonly paymentKeys = new Map<string, string>();
  private readonly requests = new Map<string, unknown>();
  private readonly budgets = new Map<string, MockBudget>();
  private version = 0;

  createAccount(account: Account): void {
    this.backend.createAccount(account);
  }
  getAccount(accountId: string): Account | undefined {
    return this.backend.getAccount(accountId);
  }
  transfer(input: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    description: string;
    idempotencyKey?: string;
  }): TransferReceipt {
    return this.backend.transfer(input);
  }

  createPayment(input: OnlinePaymentCreateInput): {
    paymentId: string;
    status: "pending";
    version: number;
  } {
    const existingId = this.paymentKeys.get(input.idempotencyKey);
    if (existingId) {
      const existing = this.payments.get(existingId)!;
      if (
        existing.amount !== input.amount ||
        existing.merchantId !== input.merchantId
      )
        throw new Error("Payment idempotency conflict");
      return {
        paymentId: existing.paymentId,
        status: "pending",
        version: existing.version,
      };
    }
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Payment amount is invalid");
    if (
      !this.getAccount(input.buyerAccountId) ||
      !this.getAccount(input.merchantAccountId)
    )
      throw new Error("Payment account is unknown");
    const payment: OnlinePaymentState = {
      paymentId: `mock_pay_${Random.id(10)}`,
      merchantId: input.merchantId,
      orderId: input.orderId,
      amount: input.amount,
      description: input.description,
      buyerAccountId: input.buyerAccountId,
      status: "pending",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      idempotencyKey: input.idempotencyKey,
      settlementAccountId: input.merchantAccountId,
      version: ++this.version,
    };
    this.payments.set(payment.paymentId, payment);
    this.paymentKeys.set(input.idempotencyKey, payment.paymentId);
    return {
      paymentId: payment.paymentId,
      status: "pending",
      version: payment.version,
    };
  }

  getPayment(paymentId: string): OnlinePaymentState | undefined {
    const payment = this.payments.get(paymentId);
    return payment ? { ...payment } : undefined;
  }

  authorizePayment(input: {
    paymentId: string;
    playerIdentityId: string;
    requestId: string;
    expectedVersion?: number;
  }) {
    return this.once(input.requestId, () => {
      const payment = this.requirePayment(input.paymentId);
      this.checkVersion(payment, input.expectedVersion);
      if (payment.status !== "pending")
        throw new Error(`Payment cannot authorize from ${payment.status}`);
      payment.status = "authorized";
      payment.updatedAt = Date.now();
      payment.version = ++this.version;
      return {
        paymentId: payment.paymentId,
        status: "authorized" as const,
        version: payment.version,
      };
    });
  }

  capturePayment(input: {
    paymentId: string;
    requestId: string;
    expectedVersion?: number;
  }) {
    return this.once(input.requestId, () => {
      const payment = this.requirePayment(input.paymentId);
      this.checkVersion(payment, input.expectedVersion);
      if (payment.status !== "authorized")
        throw new Error(`Payment cannot capture from ${payment.status}`);
      const receipt = this.backend.transfer({
        fromAccountId: payment.buyerAccountId!,
        toAccountId: payment.settlementAccountId!,
        amount: payment.amount,
        description: `Mock capture ${payment.paymentId}`,
        idempotencyKey: `capture:${payment.paymentId}`,
      });
      payment.status = "paid";
      payment.transferId = receipt.transferId;
      payment.updatedAt = Date.now();
      payment.version = ++this.version;
      return {
        paymentId: payment.paymentId,
        status: "paid" as const,
        transferId: receipt.transferId,
        version: payment.version,
      };
    });
  }

  refundPayment(input: {
    paymentId: string;
    requestId: string;
    expectedVersion?: number;
  }) {
    return this.once(input.requestId, () => {
      const payment = this.requirePayment(input.paymentId);
      this.checkVersion(payment, input.expectedVersion);
      if (payment.status !== "paid")
        throw new Error(`Payment cannot refund from ${payment.status}`);
      const receipt = this.backend.transfer({
        fromAccountId: payment.settlementAccountId!,
        toAccountId: payment.buyerAccountId!,
        amount: payment.amount,
        description: `Mock refund ${payment.paymentId}`,
        idempotencyKey: `refund:${payment.paymentId}`,
      });
      payment.status = "refunded";
      payment.refundTransferId = receipt.transferId;
      payment.updatedAt = Date.now();
      payment.version = ++this.version;
      return {
        paymentId: payment.paymentId,
        status: "refunded" as const,
        transferId: receipt.transferId,
        version: payment.version,
      };
    });
  }

  configureBudget(budgetId: string, allocated: number): void {
    if (!Number.isSafeInteger(allocated) || allocated <= 0)
      throw new Error("Budget allocation is invalid");
    this.budgets.set(budgetId, {
      budgetId,
      allocated,
      reserved: 0,
      claimed: 0,
    });
  }
  reserveBudget(input: {
    budgetId: string;
    amount: number;
    requestId: string;
  }) {
    return this.once(input.requestId, () => {
      const budget = this.budgets.get(input.budgetId);
      if (
        !budget ||
        !Number.isSafeInteger(input.amount) ||
        input.amount <= 0 ||
        budget.allocated - budget.reserved - budget.claimed < input.amount
      )
        throw new Error("Budget limit exceeded");
      budget.reserved += input.amount;
      this.version += 1;
      return {
        reservationId: `mock_res_${Random.id(10)}`,
        version: this.version,
      };
    });
  }
  claimReward(input: {
    idempotencyKey: string;
    playerIdentityId: string;
    operationId: string;
    amount: number;
    budgetId: string;
  }) {
    return this.once(input.idempotencyKey, () => {
      const budget = this.budgets.get(input.budgetId);
      if (
        !budget ||
        !Number.isSafeInteger(input.amount) ||
        input.amount <= 0 ||
        budget.allocated - budget.reserved - budget.claimed < input.amount
      )
        throw new Error("Reward budget exceeded");
      budget.claimed += input.amount;
      this.version += 1;
      return {
        rewardId: `mock_reward_${Random.id(10)}`,
        amount: input.amount,
        version: this.version,
      };
    });
  }

  exportState(): MockFinanceSnapshot {
    return {
      accounts: this.backend.getAccounts(),
      payments: [...this.payments.values()].map((payment) => ({ ...payment })),
      budgets: [...this.budgets.values()].map((budget) => ({ ...budget })),
      version: this.version,
    };
  }
  restoreState(snapshot: MockFinanceSnapshot): void {
    for (const account of snapshot.accounts ?? []) {
      try {
        this.createAccount(account);
      } catch {
        /* restore is idempotent */
      }
    }
    for (const payment of snapshot.payments ?? []) {
      this.payments.set(payment.paymentId, { ...payment });
      if (payment.idempotencyKey)
        this.paymentKeys.set(payment.idempotencyKey, payment.paymentId);
    }
    for (const budget of snapshot.budgets ?? [])
      this.budgets.set(budget.budgetId, { ...budget });
    this.version = snapshot.version ?? this.version;
  }
  private requirePayment(paymentId: string): OnlinePaymentState {
    const payment = this.payments.get(paymentId);
    if (!payment) throw new Error("Payment not found");
    return payment;
  }
  private checkVersion(payment: OnlinePaymentState, expected?: number): void {
    if (expected !== undefined && expected !== payment.version)
      throw new Error("Payment version conflict");
  }
  private once<T>(requestId: string, create: () => T): T {
    if (!requestId) throw new Error("Mock request id is required");
    const existing = this.requests.get(requestId);
    if (existing !== undefined) return existing as T;
    const value = create();
    this.requests.set(requestId, value);
    return value;
  }
}
