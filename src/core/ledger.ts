import { Random } from "./random.js";

export type PostingDirection = "debit" | "credit";

export interface LedgerPosting {
  accountId: string;
  direction: PostingDirection;
  amount: number;
}

export interface LedgerTransaction {
  transactionId: string;
  reference: string;
  description: string;
  postings: LedgerPosting[];
  createdAt: number;
}

/**
 * Small, deterministic double-entry journal used by the offline backend.
 * Every transaction must balance before it can be committed.
 */
export class DoubleEntryLedger {
  private readonly transactions: LedgerTransaction[] = [];

  constructor(private readonly now: () => number = () => Date.now()) {}

  post(input: {
    reference: string;
    description: string;
    postings: LedgerPosting[];
  }): LedgerTransaction {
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

    const transaction: LedgerTransaction = {
      transactionId: `ledger_${Random.id(14)}`,
      reference: input.reference,
      description: input.description,
      postings: input.postings.map((posting) => ({ ...posting })),
      createdAt: this.now(),
    };
    this.transactions.push(transaction);
    return cloneTransaction(transaction);
  }

  getTransactions(): LedgerTransaction[] {
    return this.transactions.map(cloneTransaction);
  }

  getTransactionByReference(reference: string): LedgerTransaction | undefined {
    const transaction = this.transactions.find(
      (candidate) => candidate.reference === reference,
    );
    return transaction ? cloneTransaction(transaction) : undefined;
  }

  exportState(): LedgerTransaction[] {
    return this.getTransactions();
  }

  restoreState(transactions: LedgerTransaction[]): void {
    this.transactions.length = 0;
    for (const transaction of transactions.slice(-1000)) {
      if (
        transaction.transactionId &&
        transaction.reference &&
        transaction.postings?.length >= 2
      ) {
        this.transactions.push(cloneTransaction(transaction));
      }
    }
  }
}

function cloneTransaction(transaction: LedgerTransaction): LedgerTransaction {
  return {
    ...transaction,
    postings: transaction.postings.map((posting) => ({ ...posting })),
  };
}
