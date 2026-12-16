import { Random } from "../core/random.js";
import type { Account, TransferReceipt } from "../core/types.js";
import type { CreatorOnlineFinanceTransport } from "./online-backend.js";

/** Deterministic local mock of the creator contract; never used as multiplayer. */
export class MockOnlineFinanceTransport implements CreatorOnlineFinanceTransport {
  private readonly accounts = new Map<string, Account>();
  private readonly transfers = new Map<string, TransferReceipt>();
  private readonly requests = new Map<string, unknown>();
  private version = 0;

  createAccount(account: Account): void {
    if (this.accounts.has(account.accountId))
      throw new Error("Account already exists");
    this.accounts.set(account.accountId, { ...account });
  }
  getAccount(accountId: string): Account | undefined {
    const account = this.accounts.get(accountId);
    return account ? { ...account } : undefined;
  }
  transfer(input: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    description: string;
    idempotencyKey?: string;
  }): TransferReceipt {
    if (input.idempotencyKey && this.transfers.has(input.idempotencyKey))
      return { ...this.transfers.get(input.idempotencyKey)! };
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Mock transfer amount is invalid");
    const from = this.accounts.get(input.fromAccountId);
    const to = this.accounts.get(input.toAccountId);
    if (!from || !to || from.balance < input.amount)
      throw new Error("Mock transfer rejected");
    from.balance -= input.amount;
    to.balance += input.amount;
    const receipt = {
      transferId: `mock_tr_${Random.id(10)}`,
      fromAccountId: from.accountId,
      toAccountId: to.accountId,
      amount: input.amount,
      description: input.description,
      createdAt: Date.now(),
    };
    if (input.idempotencyKey) this.transfers.set(input.idempotencyKey, receipt);
    this.version += 1;
    return { ...receipt };
  }
  authorizePayment(input: {
    paymentId: string;
    playerIdentityId: string;
    requestId: string;
  }) {
    return this.once(input.requestId, () => {
      this.version += 1;
      return {
        paymentId: input.paymentId,
        status: "authorized" as const,
        version: this.version,
      };
    });
  }
  capturePayment(input: { paymentId: string; requestId: string }) {
    return this.once(input.requestId, () => {
      this.version += 1;
      return {
        paymentId: input.paymentId,
        status: "paid" as const,
        transferId: `mock_tr_${Random.id(10)}`,
        version: this.version,
      };
    });
  }
  refundPayment(input: { paymentId: string; requestId: string }) {
    return this.once(input.requestId, () => {
      this.version += 1;
      return {
        paymentId: input.paymentId,
        status: "refunded" as const,
        transferId: `mock_tr_${Random.id(10)}`,
        version: this.version,
      };
    });
  }
  reserveBudget(input: {
    budgetId: string;
    amount: number;
    requestId: string;
  }) {
    return this.once(input.requestId, () => {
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
      this.version += 1;
      return {
        rewardId: `mock_reward_${Random.id(10)}`,
        amount: input.amount,
        version: this.version,
      };
    });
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
