import { Random } from "../core/random.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";

export type VirtualJobState =
  | "scheduled"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled"
  | "restored"
  | "expired";
export type VirtualJobKind = "once" | "periodic" | "event";

export interface VirtualJob {
  jobId: string;
  ownerIdentityId: string;
  permissions: string[];
  operationId?: string;
  kind: VirtualJobKind;
  state: VirtualJobState;
  createdAt: number;
  startedAt?: number;
  lastRunAt?: number;
  nextRunAt?: number;
  intervalMs?: number;
  runtimeBudget: number;
  runtimeConsumed: number;
  maxRuns?: number;
  runCount: number;
  expiresAt?: number;
  eventType?: string;
  taskType?: string;
  taskInput?: Record<string, unknown>;
  results: JobResult[];
  failures: string[];
}

export interface JobResult {
  resultId: string;
  taskType: string;
  completedAt: number;
  output: Record<string, unknown>;
}

export interface JobManagerState {
  schemaVersion: number;
  savedAt: number;
  data: { jobs: VirtualJob[] };
}

/**
 * Stores scheduling metadata only. It never evaluates source strings or
 * executes arbitrary player code inside the mod process.
 */
export class VirtualJobManager {
  private readonly jobs = new Map<string, VirtualJob>();
  private readonly maxJobs = 250;
  private batchDepth = 0;
  private batchDirty = false;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "jobs",
  ) {
    const raw = store?.get<unknown>(key);
    const state = raw
      ? migrateState<{ jobs: VirtualJob[] }>(raw, { jobs: [] }, this.now())
      : undefined;
    for (const job of state?.data.jobs ?? []) {
      if (isJob(job)) this.jobs.set(job.jobId, cloneJob(job));
    }
  }

  create(input: {
    ownerIdentityId: string;
    permissions: string[];
    operationId?: string;
    kind: VirtualJobKind;
    firstRunAt: number;
    intervalMs?: number;
    runtimeBudget: number;
    maxRuns?: number;
    expiresAt?: number;
    eventType?: string;
    taskType?: string;
    taskInput?: Record<string, unknown>;
  }): VirtualJob {
    if (input.firstRunAt <= this.now())
      throw new Error("Job must start in the future");
    if (
      !Number.isSafeInteger(input.runtimeBudget) ||
      input.runtimeBudget <= 0
    ) {
      throw new Error("Job runtime budget must be positive");
    }
    if (
      input.kind === "periodic" &&
      (!input.intervalMs || input.intervalMs <= 0)
    ) {
      throw new Error("Periodic jobs require a positive interval");
    }
    const job: VirtualJob = {
      jobId: `job_${Random.id(12)}`,
      ownerIdentityId: input.ownerIdentityId,
      permissions: [...new Set(input.permissions)],
      operationId: input.operationId,
      kind: input.kind,
      state: "scheduled",
      createdAt: this.now(),
      nextRunAt: input.firstRunAt,
      intervalMs: input.intervalMs,
      runtimeBudget: input.runtimeBudget,
      runtimeConsumed: 0,
      maxRuns: input.maxRuns,
      runCount: 0,
      expiresAt: input.expiresAt,
      eventType: input.eventType,
      taskType: input.taskType,
      taskInput: input.taskInput ? { ...input.taskInput } : undefined,
      results: [],
      failures: [],
    };
    this.jobs.set(job.jobId, job);
    this.trimAndPersist();
    return cloneJob(job);
  }

  due(at = this.now()): VirtualJob[] {
    const due: VirtualJob[] = [];
    for (const job of this.jobs.values()) {
      if (job.state !== "scheduled" && job.state !== "restored") continue;
      if (job.expiresAt !== undefined && job.expiresAt <= at) {
        job.state = "expired";
        continue;
      }
      if (job.nextRunAt !== undefined && job.nextRunAt <= at) {
        job.state = "running";
        job.startedAt ??= at;
        due.push(cloneJob(job));
      }
    }
    this.persist();
    return due;
  }

  batch<T>(work: () => T): T {
    this.batchDepth += 1;
    try {
      return work();
    } finally {
      this.batchDepth -= 1;
      if (this.batchDepth === 0 && this.batchDirty) {
        this.batchDirty = false;
        this.persistNow();
      }
    }
  }

  complete(jobId: string, runtimeUnits: number, at = this.now()): VirtualJob {
    const job = this.require(jobId);
    if (job.state !== "running")
      throw new Error("Only running jobs can complete");
    if (
      !Number.isSafeInteger(runtimeUnits) ||
      runtimeUnits <= 0 ||
      job.runtimeConsumed + runtimeUnits > job.runtimeBudget
    ) {
      throw new Error("Job runtime budget exceeded");
    }
    job.runtimeConsumed += runtimeUnits;
    job.runCount += 1;
    job.lastRunAt = at;
    if (job.maxRuns !== undefined && job.runCount >= job.maxRuns) {
      job.state = "completed";
      job.nextRunAt = undefined;
    } else if (job.kind === "periodic") {
      job.state = "scheduled";
      job.nextRunAt = at + job.intervalMs!;
    } else {
      job.state = "completed";
      job.nextRunAt = undefined;
    }
    this.persist();
    return cloneJob(job);
  }

  fail(jobId: string, reason: string, at = this.now()): VirtualJob {
    const job = this.require(jobId);
    if (job.state !== "running") throw new Error("Only running jobs can fail");
    job.state = "failed";
    job.lastRunAt = at;
    job.failures.push(reason);
    if (job.failures.length > 10) job.failures.shift();
    this.persist();
    return cloneJob(job);
  }

  addResult(jobId: string, result: JobResult): VirtualJob {
    const job = this.require(jobId);
    if (job.state !== "running")
      throw new Error("Only running jobs can receive a result");
    job.results.push({ ...result, output: { ...result.output } });
    if (job.results.length > 10) job.results.shift();
    this.persist();
    return cloneJob(job);
  }

  pause(jobId: string): VirtualJob {
    const job = this.require(jobId);
    if (job.state !== "scheduled" && job.state !== "restored")
      throw new Error("Only scheduled jobs can pause");
    job.state = "paused";
    this.persist();
    return cloneJob(job);
  }

  restore(jobId: string): VirtualJob {
    const job = this.require(jobId);
    if (job.state !== "failed" && job.state !== "paused")
      throw new Error("Job cannot be restored from its current state");
    job.state = "restored";
    job.nextRunAt ??= this.now();
    this.persist();
    return cloneJob(job);
  }

  cancel(jobId: string): VirtualJob {
    const job = this.require(jobId);
    if (job.state === "completed" || job.state === "cancelled")
      throw new Error("Job is already terminal");
    job.state = "cancelled";
    this.persist();
    return cloneJob(job);
  }

  trigger(eventType: string, at = this.now()): VirtualJob[] {
    const jobs: VirtualJob[] = [];
    for (const job of this.jobs.values()) {
      if (
        job.kind !== "event" ||
        job.eventType !== eventType ||
        job.state !== "scheduled"
      )
        continue;
      job.state = "running";
      job.startedAt ??= at;
      jobs.push(cloneJob(job));
    }
    this.persist();
    return jobs;
  }

  list(): VirtualJob[] {
    return [...this.jobs.values()].map(cloneJob);
  }

  get(jobId: string): VirtualJob | undefined {
    const job = this.jobs.get(jobId);
    return job ? cloneJob(job) : undefined;
  }

  defer(jobId: string, at = this.now()): VirtualJob {
    const job = this.require(jobId);
    if (job.state !== "running") throw new Error("Only running jobs can defer");
    job.state = "scheduled";
    job.startedAt = undefined;
    job.nextRunAt = job.kind === "event" ? Number.MAX_SAFE_INTEGER : at;
    this.persist();
    return cloneJob(job);
  }

  listByOwner(ownerIdentityId: string): VirtualJob[] {
    const jobs: VirtualJob[] = [];
    for (const job of this.jobs.values()) {
      if (job.ownerIdentityId === ownerIdentityId) jobs.push(cloneJob(job));
    }
    return jobs;
  }

  exportState(): JobManagerState {
    return {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: { jobs: this.list() },
    };
  }

  private require(jobId: string): VirtualJob {
    const job = this.jobs.get(jobId);
    if (!job) throw new Error(`Unknown virtual job: ${jobId}`);
    return job;
  }

  private trimAndPersist(): void {
    while (this.jobs.size > this.maxJobs) {
      const first = this.jobs.keys().next().value as string;
      this.jobs.delete(first);
    }
    this.persist();
  }

  private persist(): void {
    if (!this.store) return;
    if (this.batchDepth > 0) {
      this.batchDirty = true;
      return;
    }
    this.persistNow();
  }

  private persistNow(): void {
    this.store?.set(this.key, this.exportState());
  }
}

function isJob(value: unknown): value is VirtualJob {
  if (!value || typeof value !== "object") return false;
  const job = value as Partial<VirtualJob>;
  return (
    typeof job.jobId === "string" &&
    typeof job.ownerIdentityId === "string" &&
    typeof job.state === "string" &&
    typeof job.runtimeBudget === "number"
  );
}

function cloneJob(job: VirtualJob): VirtualJob {
  return {
    ...job,
    permissions: [...job.permissions],
    taskInput: job.taskInput ? { ...job.taskInput } : undefined,
    results: (job.results ?? []).map((result) => ({
      ...result,
      output: { ...result.output },
    })),
    failures: [...job.failures],
  };
}
