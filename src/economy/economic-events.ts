import { Random } from "../core/random.js";
import { EnterpriseTreasury } from "./treasury.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";

export type EconomicEventType =
  | "security_cost"
  | "infrastructure_cost"
  | "payroll"
  | "support_cost"
  | "recovery_cost";

export interface EconomicEvent {
  eventId: string;
  type: EconomicEventType;
  sourceId: string;
  amount: number;
  budgetId?: string;
  periodId: string;
  reference: string;
  createdAt: number;
}

export class EconomicImpactService {
  private readonly events = new Map<string, EconomicEvent>();

  constructor(
    private readonly treasury: EnterpriseTreasury,
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "economic-events",
  ) {
    const raw = store?.get<unknown>(key);
    if (raw) {
      const state = migrateState<{ events: EconomicEvent[] }>(
        raw,
        { events: [] },
        this.now(),
      ).data;
      for (const event of state.events)
        this.events.set(event.eventId, { ...event });
    }
  }

  record(
    input: Omit<EconomicEvent, "eventId" | "reference" | "createdAt">,
  ): EconomicEvent {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0)
      throw new Error("Economic cost must be a positive integer");
    const reference = `economic:${input.type}:${input.sourceId}:${input.periodId}`;
    const existing = [...this.events.values()].find(
      (event) => event.reference === reference,
    );
    if (existing) return { ...existing };
    this.treasury.post({
      reference,
      description: `${input.type} for ${input.sourceId}`,
      debitAccountId: expenseAccount(input.type),
      creditAccountId: "treasury.operating_cash",
      amount: input.amount,
      periodId: input.periodId,
      sourceEventId: input.sourceId,
    });
    const event: EconomicEvent = {
      ...input,
      eventId: `econ_${Random.id(10)}`,
      reference,
      createdAt: this.now(),
    };
    this.events.set(event.eventId, event);
    this.persist();
    return { ...event };
  }

  list(): EconomicEvent[] {
    return [...this.events.values()].map((event) => ({ ...event }));
  }

  private persist(): void {
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: { events: this.list() },
    });
  }
}

function expenseAccount(type: EconomicEventType): string {
  if (type === "security_cost" || type === "recovery_cost")
    return "treasury.security_expenses";
  if (type === "infrastructure_cost") return "treasury.infrastructure_expenses";
  if (type === "payroll") return "treasury.payroll_expenses";
  return "treasury.operating_expenses";
}
