import type {
  Account,
  PaymentBackend,
  Payment,
  TransferReceipt,
} from "../core/types.js";

export interface OnlinePaymentCreateInput {
  merchantId: string;
  buyerAccountId: string;
  merchantAccountId: string;
  orderId: string;
  amount: number;
  description: string;
  idempotencyKey: string;
}

export interface OnlinePaymentState extends Payment {
  version: number;
}

/**
 * Contract for the creator-side authoritative multiplayer implementation.
 * The community mod uses OfflineBackend today; the creator can provide this
 * adapter without changing the public HackPay API or transaction engine.
 */
export interface OnlinePaymentTransport {
  createAccount(account: Account): void;
  getAccount(accountId: string): Account | undefined;
  transfer(input: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    description: string;
    idempotencyKey?: string;
  }): TransferReceipt;
}

export class CreatorOnlineBackend implements PaymentBackend {
  constructor(private readonly transport: OnlinePaymentTransport) {}

  createAccount(account: Account): void {
    this.transport.createAccount(account);
  }

  getAccount(accountId: string): Account | undefined {
    return this.transport.getAccount(accountId);
  }

  transfer(input: {
    fromAccountId: string;
    toAccountId: string;
    amount: number;
    description: string;
    idempotencyKey?: string;
  }): TransferReceipt {
    return this.transport.transfer(input);
  }
}

export interface CreatorOnlineFinanceTransport extends OnlinePaymentTransport {
  createPayment(input: OnlinePaymentCreateInput): {
    paymentId: string;
    status: "pending";
    version: number;
  };
  getPayment(paymentId: string): OnlinePaymentState | undefined;
  authorizePayment(input: {
    paymentId: string;
    playerIdentityId: string;
    requestId: string;
  }): { paymentId: string; status: "authorized"; version: number };
  capturePayment(input: { paymentId: string; requestId: string }): {
    paymentId: string;
    status: "paid";
    transferId: string;
    version: number;
  };
  refundPayment(input: { paymentId: string; requestId: string }): {
    paymentId: string;
    status: "refunded";
    transferId: string;
    version: number;
  };
  reserveBudget(input: {
    budgetId: string;
    amount: number;
    requestId: string;
  }): { reservationId: string; version: number };
  claimReward(input: {
    idempotencyKey: string;
    playerIdentityId: string;
    operationId: string;
    amount: number;
    budgetId: string;
  }): { rewardId: string; amount: number; version: number };
}

/**
 * Extended creator contract. It only forwards server-owned operations; it is
 * not used by the offline mod and does not make a client authoritative.
 */
export class CreatorOnlineFinanceBackend extends CreatorOnlineBackend {
  constructor(
    private readonly financeTransport: CreatorOnlineFinanceTransport,
  ) {
    super(financeTransport);
  }

  createPayment(input: OnlinePaymentCreateInput) {
    return this.financeTransport.createPayment(input);
  }
  getPayment(paymentId: string) {
    return this.financeTransport.getPayment(paymentId);
  }

  authorizePayment(
    input: Parameters<CreatorOnlineFinanceTransport["authorizePayment"]>[0],
  ) {
    return this.financeTransport.authorizePayment(input);
  }

  capturePayment(
    input: Parameters<CreatorOnlineFinanceTransport["capturePayment"]>[0],
  ) {
    return this.financeTransport.capturePayment(input);
  }

  refundPayment(
    input: Parameters<CreatorOnlineFinanceTransport["refundPayment"]>[0],
  ) {
    return this.financeTransport.refundPayment(input);
  }

  reserveBudget(
    input: Parameters<CreatorOnlineFinanceTransport["reserveBudget"]>[0],
  ) {
    return this.financeTransport.reserveBudget(input);
  }

  claimReward(
    input: Parameters<CreatorOnlineFinanceTransport["claimReward"]>[0],
  ) {
    return this.financeTransport.claimReward(input);
  }
}
