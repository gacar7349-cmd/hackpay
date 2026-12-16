export interface WorldStateEnvelope<T> {
  stateId: string;
  schemaVersion: number;
  version: number;
  at: number;
  visibility: "public" | "player" | "merchant" | "service" | "admin";
  data: T;
}
export interface WorldStateDelta<T> {
  stateId: string;
  baseVersion: number;
  nextVersion: number;
  eventIds: string[];
  changes: T;
}
export type WorldStateApplyResult =
  | { applied: true; version: number }
  | {
      applied: false;
      reason: "stale" | "conflict" | "forbidden";
      version: number;
    };

export class VersionedWorldState<T extends Record<string, unknown>> {
  private state: WorldStateEnvelope<T>;
  constructor(
    stateId: string,
    initial: T,
    now: () => number = () => Date.now(),
  ) {
    this.state = {
      stateId,
      schemaVersion: 1,
      version: 1,
      at: now(),
      visibility: "player",
      data: { ...initial },
    };
  }
  snapshot(): WorldStateEnvelope<T> {
    return { ...this.state, data: { ...this.state.data } };
  }
  apply(
    delta: WorldStateDelta<Partial<T>>,
    canWrite: boolean,
    now = Date.now(),
  ): WorldStateApplyResult {
    if (!canWrite)
      return {
        applied: false,
        reason: "forbidden",
        version: this.state.version,
      };
    if (delta.baseVersion !== this.state.version)
      return {
        applied: false,
        reason: delta.baseVersion < this.state.version ? "stale" : "conflict",
        version: this.state.version,
      };
    this.state = {
      ...this.state,
      version: delta.nextVersion,
      at: now,
      data: { ...this.state.data, ...delta.changes },
    };
    return { applied: true, version: this.state.version };
  }
}
