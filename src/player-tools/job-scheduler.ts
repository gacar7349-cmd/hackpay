import type { VirtualJob, VirtualJobState } from "./job-manager.js";
import { VirtualJobManager } from "./job-manager.js";
import { PlayerJobHandlerRegistry } from "./job-handlers.js";
import type { EnterpriseRuntime } from "../enterprise/runtime.js";

export interface JobRunSummary {
  processed: number;
  completed: number;
  failed: number;
  jobIds: string[];
}

/** Convenience facade for compatible player programs; it schedules metadata only. */
export class PlayerJobScheduler {
  constructor(
    private readonly jobs: VirtualJobManager,
    private readonly handlers?: PlayerJobHandlerRegistry,
  ) {}

  scheduleOnce(
    input: Omit<
      Parameters<VirtualJobManager["create"]>[0],
      "kind" | "intervalMs"
    >,
  ) {
    return this.jobs.create({ ...input, kind: "once" });
  }

  schedulePeriodic(
    input: Omit<Parameters<VirtualJobManager["create"]>[0], "kind">,
  ) {
    return this.jobs.create({ ...input, kind: "periodic" });
  }

  scheduleEvent(
    input: Omit<
      Parameters<VirtualJobManager["create"]>[0],
      "kind" | "firstRunAt" | "intervalMs"
    > & { eventType: string },
  ) {
    return this.jobs.create({
      ...input,
      kind: "event",
      firstRunAt: Number.MAX_SAFE_INTEGER,
    });
  }

  tick(at?: number): VirtualJob[] {
    return this.jobs.due(at);
  }

  complete(jobId: string, units: number, at?: number): VirtualJob {
    return this.jobs.complete(jobId, units, at);
  }

  fail(jobId: string, reason: string, at?: number): VirtualJob {
    return this.jobs.fail(jobId, reason, at);
  }

  runDue(runtime: EnterpriseRuntime, at = Date.now()): JobRunSummary {
    const due = this.jobs.due(at);
    const summary: JobRunSummary = {
      processed: due.length,
      completed: 0,
      failed: 0,
      jobIds: due.map((job) => job.jobId),
    };
    this.jobs.batch(() => {
      for (const job of due) {
        try {
          if (!this.handlers)
            throw new Error("No player job handler registry configured");
          const result = this.handlers.run(job, { runtime, now: at });
          this.jobs.addResult(job.jobId, result);
          this.jobs.complete(job.jobId, 1, at);
          summary.completed += 1;
        } catch (error) {
          this.jobs.fail(
            job.jobId,
            error instanceof Error ? error.message : "Job handler failed",
            at,
          );
          summary.failed += 1;
        }
      }
    });
    return summary;
  }

  state(jobId: string): VirtualJobState | undefined {
    return this.jobs.get(jobId)?.state;
  }
}
