import { Random } from "../core/random.js";
import { BudgetService } from "./budgets.js";
import { GameplayRewardLedger } from "../gameplay/rewards.js";

export type BountyStatus =
  "open" | "submitted" | "duplicate" | "validated" | "rejected" | "paid";

export interface BountyScope {
  resourceIds: string[];
  allowedEvidence: string[];
}
export interface BountyReport {
  reportId: string;
  bountyId: string;
  playerIdentityId: string;
  evidenceIds: string[];
  completeness: number;
  quality: number;
  status: BountyStatus;
  createdAt: number;
  rewardId?: string;
}
export interface VirtualBounty {
  bountyId: string;
  title: string;
  budgetId: string;
  periodId: string;
  scope: BountyScope;
  rewardAmount: number;
  status: "open" | "closed";
}

export class BountyPlatform {
  private readonly bounties = new Map<string, VirtualBounty>();
  private readonly reports = new Map<string, BountyReport>();

  constructor(
    private readonly budgets: BudgetService,
    private readonly rewards: GameplayRewardLedger,
    private readonly now: () => number = () => Date.now(),
  ) {}

  create(input: Omit<VirtualBounty, "bountyId" | "status">): VirtualBounty {
    const bounty: VirtualBounty = {
      ...input,
      bountyId: `bounty_${Random.id(10)}`,
      status: "open",
      scope: {
        resourceIds: [...input.scope.resourceIds],
        allowedEvidence: [...input.scope.allowedEvidence],
      },
    };
    const sourceBudget = this.budgets
      .list()
      .find((budget) => budget.budgetId === bounty.budgetId);
    if (!sourceBudget)
      throw new Error(`Unknown bounty budget: ${bounty.budgetId}`);
    if (sourceBudget.periodId !== bounty.periodId)
      throw new Error("Bounty budget period mismatch");
    if (sourceBudget.allocated - sourceBudget.spent < bounty.rewardAmount)
      throw new Error("Bounty budget is insufficient");
    if (!this.rewards.getBudget(bounty.budgetId))
      this.rewards.registerBudget({
        budgetId: bounty.budgetId,
        periodId: bounty.periodId,
        allocated: sourceBudget.allocated,
        startsAt: this.now(),
        endsAt: this.now() + 30 * 24 * 60 * 60 * 1000,
      });
    this.bounties.set(bounty.bountyId, bounty);
    return cloneBounty(bounty);
  }

  submit(input: {
    bountyId: string;
    playerIdentityId: string;
    evidenceIds: string[];
    completeness: number;
    quality: number;
  }): BountyReport {
    const bounty = this.require(input.bountyId);
    if (bounty.status !== "open") throw new Error("Bounty is closed");
    const duplicate = [...this.reports.values()].find(
      (report) =>
        report.bountyId === input.bountyId &&
        sameEvidence(report.evidenceIds, input.evidenceIds),
    );
    const report: BountyReport = {
      reportId: `report_${Random.id(10)}`,
      bountyId: input.bountyId,
      playerIdentityId: input.playerIdentityId,
      evidenceIds: [...new Set(input.evidenceIds)],
      completeness: clamp(input.completeness),
      quality: clamp(input.quality),
      status: duplicate ? "duplicate" : "submitted",
      createdAt: this.now(),
    };
    this.reports.set(report.reportId, report);
    return { ...report, evidenceIds: [...report.evidenceIds] };
  }

  validate(reportId: string): BountyReport {
    const report = this.requireReport(reportId);
    const bounty = this.require(report.bountyId);
    if (report.status !== "submitted")
      throw new Error("Only submitted reports can be validated");
    if (
      report.completeness < 60 ||
      report.quality < 60 ||
      !report.evidenceIds.length
    ) {
      report.status = "rejected";
      return cloneReport(report);
    }
    this.budgets.reserve(
      bounty.budgetId,
      bounty.rewardAmount,
      `bounty:${report.reportId}`,
    );
    report.status = "validated";
    return cloneReport(report);
  }

  pay(reportId: string): BountyReport {
    const report = this.requireReport(reportId);
    const bounty = this.require(report.bountyId);
    if (report.status !== "validated")
      throw new Error("Bounty report is not validated");
    this.budgets.spend(
      bounty.budgetId,
      bounty.rewardAmount,
      `bounty:${report.reportId}`,
    );
    const reward = this.rewards.claimValidated({
      rewardType: "bug_bounty",
      operationId: report.reportId,
      playerIdentityId: report.playerIdentityId,
      budgetId: bounty.budgetId,
      periodId: bounty.periodId,
      basis: `quality:${report.quality}`,
      amount: bounty.rewardAmount,
    });
    report.rewardId = reward.rewardId;
    report.status = "paid";
    return cloneReport(report);
  }

  listBounties(): VirtualBounty[] {
    return [...this.bounties.values()].map(cloneBounty);
  }
  listReports(): BountyReport[] {
    return [...this.reports.values()].map(cloneReport);
  }

  private require(bountyId: string): VirtualBounty {
    const bounty = this.bounties.get(bountyId);
    if (!bounty) throw new Error(`Unknown bounty: ${bountyId}`);
    return bounty;
  }
  private requireReport(reportId: string): BountyReport {
    const report = this.reports.get(reportId);
    if (!report) throw new Error(`Unknown bounty report: ${reportId}`);
    return report;
  }
}

function clamp(value: number): number {
  return Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.floor(value)))
    : 0;
}
function sameEvidence(left: string[], right: string[]): boolean {
  return [...left].sort().join("|") === [...right].sort().join("|");
}
function cloneBounty(bounty: VirtualBounty): VirtualBounty {
  return {
    ...bounty,
    scope: {
      resourceIds: [...bounty.scope.resourceIds],
      allowedEvidence: [...bounty.scope.allowedEvidence],
    },
  };
}
function cloneReport(report: BountyReport): BountyReport {
  return { ...report, evidenceIds: [...report.evidenceIds] };
}
