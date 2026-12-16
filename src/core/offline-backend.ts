import { Random } from "./random.js";
import { DoubleEntryLedger, type LedgerTransaction } from "./ledger.js";
import type { Account, PaymentBackend, TransferReceipt } from "./types.js";

export class OfflineBackend implements PaymentBackend {
  private readonly accounts = new Map<string, Account>();
  private readonly transfers = new Map<string, TransferReceipt>();
  private readonly ledger = new DoubleEntryLedger();

  createAccount(account: Account): void {
    if (this.accounts.has(account.accountId)) {
      throw new Error(`Account already exists: ${account.accountId}`);
    }
    if (!Number.isSafeInteger(account.balance) || account.balance < 0) {
      throw new Error(
        "Account balance must be a non-negative integer in the smallest currency unit",
      );
    }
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
        { accountId: to.accountId, direction: "credit", amount },
      ],
    });

    from.balance = roundMoney(from.balance - amount);
    to.balance = roundMoney(to.balance + amount);

    const receipt = {
      transferId: `tr_${Random.id(12)}`,
      fromAccountId: from.accountId,
      toAccountId: to.accountId,
      amount,
      description: input.description,
      createdAt: Date.now(),
    };
    if (input.idempotencyKey) this.transfers.set(input.idempotencyKey, receipt);
    return { ...receipt };
  }

  getLedgerTransactions(): LedgerTransaction[] {
    return this.ledger.getTransactions();
  }
}

export function roundMoney(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new Error("Money must be an integer in the smallest currency unit");
  }
  return value;
}

function receiptId(input: {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
}): string {
  return `${input.fromAccountId}:${input.toAccountId}:${input.amount}`;
}
