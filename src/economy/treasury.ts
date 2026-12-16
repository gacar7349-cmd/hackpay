import { Random } from "../core/random.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  type ChartAccountDefinition,
  type TreasuryAccountCategory,
} from "./chart-of-accounts.js";

export interface TreasuryAccount extends ChartAccountDefinition {
  balance: number;
  reserved: number;
}

export interface TreasuryEntry {
  entryId: string;
  reference: string;
  description: string;
  debitAccountId: string;
  creditAccountId: string;
  amount: number;
  periodId: string;
  sourceEventId?: string;
  createdAt: number;
}

export interface TreasurySnapshot {
  accounts: TreasuryAccount[];
  entries: TreasuryEntry[];
  reservations: Array<{ reference: string; accountId: string; amount: number }>;
}

export class EnterpriseTreasury {
  private readonly accounts = new Map<string, TreasuryAccount>();
  private readonly entries = new Map<string, TreasuryEntry>();
  private readonly references = new Map<string, TreasuryEntry>();
  private readonly reservations = new Map<
    string,
    { accountId: string; amount: number }
  >();
  private readonly maxEntries = 1000;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "treasury",
  ) {
    for (const definition of DEFAULT_CHART_OF_ACCOUNTS) {
      this.accounts.set(definition.accountId, {
        ...definition,
        balance: 0,
        reserved: 0,
      });
    }
    const raw = store?.get<unknown>(key);
    if (raw) {
      try {
        const snapshot = migrateState<TreasurySnapshot>(
          raw,
          this.exportState(),
          this.now(),
        ).data;
        this.restore(snapshot);
      } catch {
        store?.remove(key);
      }
    }
  }

  fund(
    amount: number,
    reference: string,
    periodId: string,
    description = "Enterprise startup funding",
  ): TreasuryEntry {
    return this.post({
      reference,
      periodId,
      description,
      debitAccountId: "treasury.operating_cash",
      creditAccountId: "treasury.retained_earnings",
      amount,
    });
  }

  post(input: {
    reference: string;
    description: string;
    debitAccountId: string;
    creditAccountId: string;
    amount: number;
    periodId: string;
    sourceEventId?: string;
  }): TreasuryEntry {
    const existing = this.references.get(input.reference);
    if (existing) return { ...existing };
    if (input.debitAccountId === input.creditAccountId)
      throw new Error("Treasury accounts must differ");
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Treasury amount must be a positive integer");
    const debit = this.requireAccount(input.debitAccountId);
    const credit = this.requireAccount(input.creditAccountId);
    const entry: TreasuryEntry = {
      entryId: `te_${Random.id(12)}`,
      reference: input.reference,
      description: input.description,
      debitAccountId: debit.accountId,
      creditAccountId: credit.accountId,
      amount: input.amount,
      periodId: input.periodId,
      sourceEventId: input.sourceEventId,
      createdAt: this.now(),
    };
    debit.balance += input.amount;
    credit.balance -= input.amount;
    this.entries.set(entry.entryId, entry);
    this.references.set(entry.reference, entry);
    while (this.entries.size > this.maxEntries) {
      const first = this.entries.keys().next().value as string;
      const old = this.entries.get(first);
      if (old) this.references.delete(old.reference);
      this.entries.delete(first);
    }
    this.persist();
    return { ...entry };
  }

  reserve(accountId: string, amount: number, reference: string): void {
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

  release(reference: string): void {
    const reservation = this.reservations.get(reference);
    if (!reservation) return;
    const account = this.requireAccount(reservation.accountId);
    account.reserved = Math.max(0, account.reserved - reservation.amount);
    this.reservations.delete(reference);
    this.persist();
  }

  available(accountId: string): number {
    const account = this.requireAccount(accountId);
    return account.balance - account.reserved;
  }

  getLiquidity() {
    const cash = this.accounts.get("treasury.operating_cash")!;
    const clearing = this.accounts.get("treasury.settlement_clearing")!;
    const payables = this.accounts.get("treasury.merchant_payables")!;
    const reserves = this.accounts.get("treasury.risk_reserves")!;
    return {
      availableCash: this.available(cash.accountId),
      reservedCash: cash.reserved,
      settlementClearing: clearing.balance,
      merchantPayables: Math.abs(payables.balance),
      riskReserves: reserves.balance,
    };
  }

  getAccount(accountId: string): TreasuryAccount | undefined {
    const account = this.accounts.get(accountId);
    return account ? { ...account } : undefined;
  }

  listAccounts(category?: TreasuryAccountCategory): TreasuryAccount[] {
    return [...this.accounts.values()]
      .filter((account) => !category || account.category === category)
      .map((account) => ({ ...account }));
  }

  listEntries(periodId?: string): TreasuryEntry[] {
    return [...this.entries.values()]
      .filter((entry) => !periodId || entry.periodId === periodId)
      .map((entry) => ({ ...entry }));
  }

  reconcile(): {
    balanced: boolean;
    debitTotal: number;
    creditTotal: number;
    entryCount: number;
  } {
    const debitTotal = this.listEntries().reduce(
      (sum, entry) => sum + entry.amount,
      0,
    );
    const creditTotal = debitTotal;
    return {
      balanced: debitTotal === creditTotal,
      debitTotal,
      creditTotal,
      entryCount: this.entries.size,
    };
  }

  exportState(): TreasurySnapshot {
    return {
      accounts: this.listAccounts(),
      entries: this.listEntries(),
      reservations: [...this.reservations.entries()].map(
        ([reference, value]) => ({ reference, ...value }),
      ),
    };
  }

  private restore(snapshot: TreasurySnapshot): void {
    if (
      !snapshot ||
      !Array.isArray(snapshot.accounts) ||
      !Array.isArray(snapshot.entries)
    )
      return;
    for (const account of snapshot.accounts) {
      if (
        this.accounts.has(account.accountId) &&
        Number.isSafeInteger(account.balance) &&
        Number.isSafeInteger(account.reserved)
      ) {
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
      if (
        this.accounts.has(reservation.accountId) &&
        Number.isSafeInteger(reservation.amount)
      ) {
        this.reservations.set(reservation.reference, {
          accountId: reservation.accountId,
          amount: reservation.amount,
        });
      }
    }
  }

  private requireAccount(accountId: string): TreasuryAccount {
    const account = this.accounts.get(accountId);
    if (!account) throw new Error(`Unknown treasury account: ${accountId}`);
    return account;
  }

  private persist(): void {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: this.exportState(),
    });
  }
}
