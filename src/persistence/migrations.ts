export const CURRENT_STATE_SCHEMA = 1;

export interface VersionedState<T> {
  schemaVersion: number;
  savedAt: number;
  data: T;
}

/**
 * Migrations are deliberately explicit. Unknown future versions are rejected
 * instead of being silently interpreted as valid gameplay state.
 */
export function migrateState<T>(
  value: unknown,
  fallback: T,
  now: number,
): VersionedState<T> {
  if (!value || typeof value !== "object") {
    return {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: now,
      data: fallback,
    };
  }
  const candidate = value as Partial<VersionedState<T>>;
  if (candidate.schemaVersion === undefined) {
    return {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: now,
      data: (candidate.data ?? value) as T,
    };
  }
  if (candidate.schemaVersion !== CURRENT_STATE_SCHEMA) {
    throw new Error(
      `Unsupported HackPay state schema: ${candidate.schemaVersion}`,
    );
  }
  return {
    schemaVersion: CURRENT_STATE_SCHEMA,
    savedAt: typeof candidate.savedAt === "number" ? candidate.savedAt : now,
    data: (candidate.data ?? fallback) as T,
  };
}
