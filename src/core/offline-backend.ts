import { Random } from "./random.js";
import { DoubleEntryLedger, type LedgerTransaction } from "./ledger.js";
import type { Account, PaymentBackend, TransferReceipt } from "./types.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";

interface OfflineBackendSnapshot {
  accounts: Account[];
  transfers: Array<{ key: string; receipt: TransferReceipt }>;
  ledger: LedgerTransaction[];
}

export class OfflineBackend implements PaymentBackend {
  private readonly accounts = new Map<string, Account>();
  private readonly transfers = new Map<string, TransferReceipt>();
  private readonly ledger = new DoubleEntryLedger();

  constructor(
    private readonly store?: StateStore,
    private readonly now: () => number = () => Date.now(),
  ) {
    const raw = store?.get<unknown>("offline-backend");
    if (!raw) return;
    try {
      this.restore(
        migrateState<OfflineBackendSnapshot>(
          raw,
          { accounts: [], transfers: [], ledger: [] },
          this.now(),
        ).data,
      );
    } catch {
      store?.remove("offline-backend");
    }
  }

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
    this.persist();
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
      createdAt: this.now(),
    };
    if (input.idempotencyKey) this.transfers.set(input.idempotencyKey, receipt);
    this.persist();
    return { ...receipt };
  }

  getLedgerTransactions(): LedgerTransaction[] {
    return this.ledger.getTransactions();
  }

  getAccounts(): Account[] {
    return [...this.accounts.values()].map((account) => ({ ...account }));
  }

  exportState(): OfflineBackendSnapshot {
    return {
      accounts: this.getAccounts(),
      transfers: [...this.transfers.entries()].map(([key, receipt]) => ({
        key,
        receipt: { ...receipt },
      })),
      ledger: this.ledger.exportState(),
    };
  }

  private restore(snapshot: OfflineBackendSnapshot): void {
    for (const account of snapshot.accounts ?? []) {
      if (
        account.accountId &&
        Number.isSafeInteger(account.balance) &&
        account.balance >= 0
      ) {
        this.accounts.set(account.accountId, { ...account });
      }
    }
    for (const transfer of snapshot.transfers ?? []) {
      if (
        transfer.key &&
        transfer.receipt?.transferId &&
        Number.isSafeInteger(transfer.receipt.amount)
      ) {
        this.transfers.set(transfer.key, { ...transfer.receipt });
      }
    }
    this.ledger.restoreState(snapshot.ledger ?? []);
  }

  private persist(): void {
    this.store?.set("offline-backend", {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.exportState(),
    });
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
