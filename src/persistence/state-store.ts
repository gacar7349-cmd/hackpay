/** Small synchronous storage contract used by the local engine and tests. */
export interface StateStore {
  get<T>(key: string): T | undefined;
  set(key: string, value: unknown): void;
  remove(key: string): void;
}

export class MemoryStateStore implements StateStore {
  private readonly values = new Map<string, unknown>();

  get<T>(key: string): T | undefined {
    return cloneState(this.values.get(key)) as T | undefined;
  }

  set(key: string, value: unknown): void {
    this.values.set(key, cloneState(value));
  }

  remove(key: string): void {
    this.values.delete(key);
  }
}

/**
 * Copies persisted values at the storage boundary so callers cannot mutate a
 * saved snapshot through an object reference. structuredClone is available in
 * modern runtimes and avoids the JSON round-trip for ordinary state objects;
 * the JSON path remains the compatibility fallback for the game runtime.
 */
export function cloneState<T>(value: T): T {
  if (value === undefined) return value;
  const nativeClone = (
    globalThis as typeof globalThis & {
      structuredClone?: <TValue>(input: TValue) => TValue;
    }
  ).structuredClone;
  if (nativeClone) return nativeClone(value);
  return JSON.parse(JSON.stringify(value)) as T;
}
