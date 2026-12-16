export type BillingPeriodStatus = "open" | "closed";

export interface BillingPeriod {
  periodId: string;
  startsAt: number;
  endsAt: number;
  status: BillingPeriodStatus;
}

import type { StateStore } from "../persistence/state-store.js";

export class BillingPeriodService {
  private readonly periods = new Map<string, BillingPeriod>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "billing-periods",
  ) {
    for (const period of store?.get<BillingPeriod[]>(key) ?? [])
      this.periods.set(period.periodId, { ...period });
  }

  ensure(periodId = this.currentPeriodId()): BillingPeriod {
    const existing = this.periods.get(periodId);
    if (existing) return { ...existing };
    const period: BillingPeriod = {
      periodId,
      startsAt: this.now(),
      endsAt: this.now() + 30 * 24 * 60 * 60 * 1000,
      status: "open",
    };
    this.periods.set(periodId, period);
    this.persist();
    return { ...period };
  }

  close(periodId: string): BillingPeriod {
    const period = this.ensure(periodId);
    period.status = "closed";
    this.periods.set(periodId, period);
    this.persist();
    return { ...period };
  }

  get(periodId: string): BillingPeriod | undefined {
    const period = this.periods.get(periodId);
    return period ? { ...period } : undefined;
  }

  list(): BillingPeriod[] {
    return [...this.periods.values()].map((period) => ({ ...period }));
  }

  currentPeriodId(): string {
    return `period_${Math.floor(this.now() / (30 * 24 * 60 * 60 * 1000))}`;
  }

  ensureCurrent(): BillingPeriod {
    return this.ensure(this.currentPeriodId());
  }

  private persist(): void {
    this.store?.set(this.key, this.list());
  }
}
