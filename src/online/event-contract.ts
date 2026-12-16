export interface DistributedEvent<T = Record<string, unknown>> {
  eventId: string;
  eventType: string;
  schemaVersion: number;
  at: number;
  source: string;
  correlationId: string;
  causationId?: string;
  resourceId?: string;
  stateVersion?: number;
  visibility: "public" | "player" | "merchant" | "service" | "admin";
  data: T;
}

export class EventInbox {
  private readonly seen = new Set<string>();
  private readonly events: DistributedEvent[] = [];
  constructor(private readonly maxEvents = 500) {}
  append<T>(event: DistributedEvent<T>): boolean {
    if (this.seen.has(event.eventId)) return false;
    this.seen.add(event.eventId);
    this.events.push({
      ...event,
      data: { ...(event.data as Record<string, unknown>) },
    });
    while (this.events.length > this.maxEvents) {
      const removed = this.events.shift()!;
      this.seen.delete(removed.eventId);
    }
    return true;
  }
  list(): DistributedEvent[] {
    return this.events.map((event) => ({ ...event, data: { ...event.data } }));
  }
}
