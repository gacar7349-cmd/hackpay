export interface SchedulerOwnership {
  jobId: string;
  ownerId: string;
  periodId: string;
  idempotencyKey: string;
  leaseUntil: number;
  lastRunVersion?: number;
}

export class SchedulerOwnershipService {
  private readonly leases = new Map<string, SchedulerOwnership>();
  acquire(
    input: Omit<SchedulerOwnership, "leaseUntil">,
    now: number,
    leaseMs: number,
  ): SchedulerOwnership {
    const current = this.leases.get(input.jobId);
    if (
      current &&
      current.leaseUntil > now &&
      current.ownerId !== input.ownerId
    )
      throw new Error("Scheduler ownership is held");
    const lease = { ...input, leaseUntil: now + leaseMs };
    this.leases.set(input.jobId, lease);
    return { ...lease };
  }
  renew(
    jobId: string,
    ownerId: string,
    now: number,
    leaseMs: number,
  ): SchedulerOwnership {
    const current = this.leases.get(jobId);
    if (!current || current.ownerId !== ownerId || current.leaseUntil <= now)
      throw new Error("Scheduler lease is not valid");
    current.leaseUntil = now + leaseMs;
    return { ...current };
  }
  release(jobId: string, ownerId: string): void {
    const current = this.leases.get(jobId);
    if (current?.ownerId === ownerId) this.leases.delete(jobId);
  }
  get(jobId: string): SchedulerOwnership | undefined {
    const current = this.leases.get(jobId);
    return current ? { ...current } : undefined;
  }
}
