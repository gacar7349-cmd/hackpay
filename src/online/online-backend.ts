import type {
  Account,
  PaymentBackend,
  TransferReceipt,
} from "../core/types.js";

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
