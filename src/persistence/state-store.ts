/** Small synchronous storage contract used by the local engine and tests. */
export interface StateStore {
  get<T>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  remove(key: string): void;
}

export class MemoryStateStore implements StateStore {
  private readonly values = new Map<string, unknown>();

  get<T>(key: string): T | undefined {
    return clone(this.values.get(key)) as T | undefined;
  }

  set(key: string, value: unknown): void {
    this.values.set(key, clone(value));
  }

  remove(key: string): void {
    this.values.delete(key);
  }
}

/** Per-save persistence backed by the official SDK SaveStorage API. */
function clone<T>(value: T): T {
  if (value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as T;
}
