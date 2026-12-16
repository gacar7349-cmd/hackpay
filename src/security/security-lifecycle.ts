import type { SecurityZone } from "../core/scenario-engine.js";
import type { SecurityOperationsCenter } from "./siem.js";

export interface LifecycleCheckResult {
  checkId: string;
  at: number;
  status: "passed" | "warning" | "failed";
  summary: string;
  service: string;
  zone: SecurityZone;
}

/** Deterministic checks invoked by the SDK Scheduler adapter. */
export class SecurityLifecycle {
  private readonly results: LifecycleCheckResult[] = [];

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly soc?: SecurityOperationsCenter,
  ) {}

  runChecks(input: {
    serviceCount: number;
    policyVersion: number;
    quarantinedCount: number;
    ledgerBalanced: boolean;
  }): LifecycleCheckResult[] {
    const at = this.now();
    const results: LifecycleCheckResult[] = [
      this.result(
        "service-inventory",
        input.serviceCount >= 10,
        "Service inventory is complete",
        "monitor",
        "INTERNAL_SERVICES",
        at,
      ),
      this.result(
        "policy-version",
        input.policyVersion > 1,
        "Security policy is versioned",
        "monitor",
        "INTERNAL_SERVICES",
        at,
      ),
      this.result(
        "ledger-balance",
        input.ledgerBalanced,
        "Ledger consistency check",
        "ledger",
        "RESTRICTED_FINANCIAL",
        at,
      ),
      this.result(
        "quarantine-review",
        input.quarantinedCount === 0,
        "Quarantine queue review",
        "monitor",
        "INTERNAL_SERVICES",
        at,
      ),
    ];
    this.results.push(...results);
    if (this.results.length > 250)
      this.results.splice(0, this.results.length - 250);
    for (const result of results) {
      if (result.status !== "passed") {
        this.soc?.ingest({
          category: "configuration",
          severity: result.status === "failed" ? "high" : "medium",
          service: result.service,
          zone: result.zone,
          summary: result.summary,
          state: result.status,
        });
      }
    }
    return results.map((result) => ({ ...result }));
  }

  getResults(): LifecycleCheckResult[] {
    return this.results.map((result) => ({ ...result }));
  }

  private result(
    checkId: string,
    passed: boolean,
    summary: string,
    service: string,
    zone: SecurityZone,
    at: number,
  ): LifecycleCheckResult {
    return {
      checkId,
      at,
      status: passed ? "passed" : "failed",
      summary,
      service,
      zone,
    };
  }
}
