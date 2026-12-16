import type { VirtualJob, VirtualJobState } from "./job-manager.js";
import { VirtualJobManager } from "./job-manager.js";

/** Convenience facade for compatible player programs; it schedules metadata only. */
export class PlayerJobScheduler {
  constructor(private readonly jobs: VirtualJobManager) {}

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

  state(jobId: string): VirtualJobState | undefined {
    return this.jobs.list().find((job) => job.jobId === jobId)?.state;
  }
}
