import type { VirtualJob, VirtualJobState } from "./job-manager.js";
import { VirtualJobManager } from "./job-manager.js";
import { PlayerJobHandlerRegistry } from "./job-handlers.js";
import type { EnterpriseRuntime } from "../enterprise/runtime.js";

export interface JobRunSummary {
  processed: number;
  completed: number;
  failed: number;
  deferred: number;
  runtimeUnits: number;
  jobIds: string[];
}

export interface JobSchedulerOptions {
  maxBatchSize?: number;
  maxRuntimeUnits?: number;
}

/** Convenience facade for compatible player programs; it schedules metadata only. */
export class PlayerJobScheduler {
  constructor(
    private readonly jobs: VirtualJobManager,
    private readonly handlers?: PlayerJobHandlerRegistry,
    options: JobSchedulerOptions = {},
  ) {
    this.maxBatchSize = positiveLimit(options.maxBatchSize, 50);
    this.maxRuntimeUnits = positiveLimit(options.maxRuntimeUnits, 50);
  }

  private readonly maxBatchSize: number;
  private readonly maxRuntimeUnits: number;
  private ownerCursor = 0;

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
    return this.execute(runtime, this.jobs.due(at), at);
  }

  triggerEvent(
    runtime: EnterpriseRuntime,
    eventType: string,
    at = Date.now(),
  ): JobRunSummary {
    return this.execute(runtime, this.jobs.trigger(eventType, at), at);
  }

  private execute(
    runtime: EnterpriseRuntime,
    due: VirtualJob[],
    at: number,
  ): JobRunSummary {
    const selected = this.selectFairBatch(due);
    const selectedIds = new Set(selected.map((job) => job.jobId));
    const summary: JobRunSummary = {
      processed: selected.length,
      completed: 0,
      failed: 0,
      deferred: due.length - selected.length,
      runtimeUnits: 0,
      jobIds: selected.map((job) => job.jobId),
    };
    this.jobs.batch(() => {
      for (const job of due) {
        if (!selectedIds.has(job.jobId)) {
          this.jobs.defer(job.jobId, at);
          continue;
        }
        try {
          if (!this.handlers)
            throw new Error("No player job handler registry configured");
          const result = this.handlers.run(job, { runtime, now: at });
          this.jobs.addResult(job.jobId, result);
          this.jobs.complete(job.jobId, 1, at);
          summary.completed += 1;
          summary.runtimeUnits += 1;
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

  private selectFairBatch(due: VirtualJob[]): VirtualJob[] {
    const limit = Math.min(this.maxBatchSize, this.maxRuntimeUnits);
    if (due.length <= limit) return due;
    const owners = [...new Set(due.map((job) => job.ownerIdentityId))].sort();
    const selected: VirtualJob[] = [];
    let offset = owners.length ? this.ownerCursor % owners.length : 0;
    while (selected.length < limit) {
      let added = false;
      for (
        let index = 0;
        index < owners.length && selected.length < limit;
        index += 1
      ) {
        const owner = owners[(offset + index) % owners.length];
        const job = due.find(
          (candidate) =>
            candidate.ownerIdentityId === owner &&
            !selected.some((entry) => entry.jobId === candidate.jobId),
        );
        if (job) {
          selected.push(job);
          added = true;
        }
      }
      if (!added) break;
      offset = (offset + 1) % Math.max(owners.length, 1);
    }
    this.ownerCursor = offset;
    return selected;
  }

  state(jobId: string): VirtualJobState | undefined {
    return this.jobs.get(jobId)?.state;
  }
}

function positiveLimit(value: number | undefined, fallback: number): number {
  return Number.isSafeInteger(value) && value! > 0 ? value! : fallback;
}
