export type PaymentStatus =
  "pending" | "authorized" | "processing" | "paid" | "refunded" | "cancelled";

export interface Merchant {
  merchantId: string;
  name: string;
  settlementAccountId: string;
  apiKey: string;
  webhookUrl?: string;
  webhookSecret?: string;
  createdAt: number;
}

export type CheckoutStatus =
  "open" | "authorized" | "completed" | "expired" | "cancelled";

export interface CheckoutSession {
  sessionId: string;
  paymentId: string;
  merchantId: string;
  orderId: string;
  amount: number;
  description: string;
  checkoutToken: string;
  returnUrl?: string;
  status: CheckoutStatus;
  createdAt: number;
  expiresAt: number;
  authorizedAt?: number;
  completedAt?: number;
}

export interface Payment {
  paymentId: string;
  merchantId: string;
  orderId: string;
  amount: number;
  description: string;
  buyerAccountId?: string;
  status: PaymentStatus;
  createdAt: number;
  updatedAt: number;
  idempotencyKey?: string;
  settlementAccountId?: string;
  transferId?: string;
  refundTransferId?: string;
}

export interface Account {
  accountId: string;
  iban: string;
  owner: string;
  balance: number;
}

export interface TransferReceipt {
  transferId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  description: string;
  createdAt: number;
}

export interface PaymentBackend {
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

export interface ApiRequest {
  method: string;
  path: string;
  headers?: Record<string, string | undefined>;
  body?: string;
}

export interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}
