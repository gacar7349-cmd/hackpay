import { Random } from "../core/random.js";
import type { StateStore } from "../persistence/state-store.js";

export type BudgetDepartment =
  | "Engineering"
  | "Infrastructure"
  | "Security"
  | "Finance"
  | "Support"
  | "Compliance"
  | "Operations"
  | "Research";
export type BudgetStatus = "draft" | "approved" | "frozen" | "closed";

export interface EnterpriseBudget {
  budgetId: string;
  department: BudgetDepartment;
  periodId: string;
  allocated: number;
  reserved: number;
  spent: number;
  status: BudgetStatus;
  references: string[];
}

export class BudgetService {
  private readonly budgets = new Map<string, EnterpriseBudget>();
  private readonly references = new Map<string, Set<string>>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "budgets",
  ) {
    for (const budget of store?.get<EnterpriseBudget[]>(key) ?? []) {
      this.budgets.set(budget.budgetId, clone(budget));
      this.references.set(budget.budgetId, new Set(budget.references));
    }
  }

  ensure(
    input: Omit<
      EnterpriseBudget,
      "budgetId" | "reserved" | "spent" | "status" | "references"
    >,
    budgetId: string,
  ): EnterpriseBudget {
    const existing = this.budgets.get(budgetId);
    if (existing) return clone(existing);
    if (!Number.isSafeInteger(input.allocated) || input.allocated < 0)
      throw new Error("Budget allocation must be a non-negative integer");
    const budget: EnterpriseBudget = {
      ...input,
      budgetId,
      reserved: 0,
      spent: 0,
      status: "approved",
      references: [],
    };
    this.budgets.set(budgetId, budget);
    this.references.set(budgetId, new Set());
    this.persist();
    return clone(budget);
  }

  create(
    input: Omit<
      EnterpriseBudget,
      "budgetId" | "reserved" | "spent" | "status" | "references"
    >,
  ): EnterpriseBudget {
    if (!Number.isSafeInteger(input.allocated) || input.allocated < 0)
      throw new Error("Budget allocation must be a non-negative integer");
    const budget: EnterpriseBudget = {
      ...input,
      budgetId: `budget_${Random.id(10)}`,
      reserved: 0,
      spent: 0,
      status: "draft",
      references: [],
    };
    this.budgets.set(budget.budgetId, budget);
    this.references.set(budget.budgetId, new Set());
    this.persist();
    return clone(budget);
  }

  approve(budgetId: string): EnterpriseBudget {
    const budget = this.require(budgetId);
    if (budget.status !== "draft")
      throw new Error("Only draft budgets can be approved");
    budget.status = "approved";
    this.persist();
    return clone(budget);
  }

  reserve(
    budgetId: string,
    amount: number,
    reference: string,
  ): EnterpriseBudget {
    const budget = this.require(budgetId);
    if (budget.status !== "approved") throw new Error("Budget is not approved");
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      this.available(budgetId) < amount
    )
      throw new Error("Budget limit exceeded");
    const references = this.references.get(budgetId)!;
    if (!references.has(reference)) {
      budget.reserved += amount;
      budget.references.push(reference);
      references.add(reference);
    }
    this.persist();
    return clone(budget);
  }

  spend(budgetId: string, amount: number, reference: string): EnterpriseBudget {
    const budget = this.require(budgetId);
    if (budget.status !== "approved") throw new Error("Budget is not approved");
    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      this.available(budgetId) < amount
    )
      throw new Error("Budget limit exceeded");
    const references = this.references.get(budgetId)!;
    if (!references.has(reference)) {
      budget.spent += amount;
      budget.reserved = Math.max(0, budget.reserved - amount);
      budget.references.push(reference);
      references.add(reference);
    }
    this.persist();
    return clone(budget);
  }

  available(budgetId: string): number {
    const budget = this.require(budgetId);
    return budget.allocated - budget.reserved - budget.spent;
  }

  list(): EnterpriseBudget[] {
    return [...this.budgets.values()].map(clone);
  }

  private require(budgetId: string): EnterpriseBudget {
    const budget = this.budgets.get(budgetId);
    if (!budget) throw new Error(`Unknown budget: ${budgetId}`);
    return budget;
  }

  private persist(): void {
    this.store?.set(this.key, this.list());
  }
}

function clone(budget: EnterpriseBudget): EnterpriseBudget {
  return { ...budget, references: [...budget.references] };
}
