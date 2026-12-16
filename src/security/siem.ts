import { Random } from "../core/random.js";
import type { SecurityZone } from "../core/scenario-engine.js";

export type SecuritySeverity = "low" | "medium" | "high" | "critical";
export type SecurityEventCategory =
  | "authentication_failure"
  | "policy_violation"
  | "network_observation"
  | "payment_integrity"
  | "duplicate_payment"
  | "ledger_reconciliation"
  | "service_state"
  | "webhook"
  | "configuration"
  | "native_event"
  | "scenario";
export type SecurityProcessingStatus =
  "observed" | "suspicious" | "confirmed" | "resolved";

export interface SecurityEventInput {
  category: SecurityEventCategory;
  severity: SecuritySeverity;
  service: string;
  zone: SecurityZone;
  summary: string;
  correlationId?: string;
  state?: string;
  evidence?: string[];
  data?: Record<string, unknown>;
  at?: number;
}

export interface SecurityEvent extends SecurityEventInput {
  eventId: string;
  at: number;
  status: SecurityProcessingStatus;
  evidence: string[];
}

export interface SecurityAlert {
  alertId: string;
  code: string;
  severity: SecuritySeverity;
  message: string;
  correlationId?: string;
  eventIds: string[];
  status: "open" | "acknowledged" | "closed";
  createdAt: number;
}

export interface SecurityEventFilter {
  category?: SecurityEventCategory;
  service?: string;
  severity?: SecuritySeverity;
  status?: SecurityProcessingStatus;
  correlationId?: string;
}

/** Small deterministic SIEM/SOC core. It correlates evidence; it does not guess. */
export class SecurityOperationsCenter {
  private readonly events: SecurityEvent[] = [];
  private readonly alerts: SecurityAlert[] = [];
  private readonly maxEntries = 500;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly onAlert?: (alert: SecurityAlert) => void,
  ) {}

  ingest(input: SecurityEventInput): SecurityEvent {
    const event: SecurityEvent = {
      ...input,
      eventId: `sec_${Random.id(14)}`,
      at: input.at ?? this.now(),
      evidence: [...(input.evidence ?? [])],
      status: "observed",
      data: input.data ? cloneData(input.data) : undefined,
    };
    this.events.push(event);
    this.trim(this.events);
    this.correlate(event);
    return cloneEvent(event);
  }

  markSuspicious(eventId: string, evidence: string): SecurityEvent {
    const event = this.requireEvent(eventId);
    event.status = "suspicious";
    if (!event.evidence.includes(evidence)) event.evidence.push(evidence);
    return cloneEvent(event);
  }

  confirm(eventId: string, evidence: string): SecurityEvent {
    const event = this.requireEvent(eventId);
    event.status = "confirmed";
    if (!event.evidence.includes(evidence)) event.evidence.push(evidence);
    return cloneEvent(event);
  }

  resolve(eventId: string): SecurityEvent {
    const event = this.requireEvent(eventId);
    event.status = "resolved";
    return cloneEvent(event);
  }

  listEvents(filter: SecurityEventFilter = {}): SecurityEvent[] {
    return this.events
      .filter(
        (event) =>
          (!filter.category || event.category === filter.category) &&
          (!filter.service || event.service === filter.service) &&
          (!filter.severity || event.severity === filter.severity) &&
          (!filter.status || event.status === filter.status) &&
          (!filter.correlationId ||
            event.correlationId === filter.correlationId),
      )
      .map(cloneEvent);
  }

  listAlerts(): SecurityAlert[] {
    return this.alerts.map((alert) => ({
      ...alert,
      eventIds: [...alert.eventIds],
    }));
  }

  acknowledge(alertId: string): void {
    const alert = this.alerts.find((entry) => entry.alertId === alertId);
    if (!alert) throw new Error(`Unknown security alert: ${alertId}`);
    alert.status = "acknowledged";
  }

  closeAlert(alertId: string): void {
    const alert = this.alerts.find((entry) => entry.alertId === alertId);
    if (!alert) throw new Error(`Unknown security alert: ${alertId}`);
    alert.status = "closed";
  }

  getStatus() {
    return {
      eventCount: this.events.length,
      openAlertCount: this.alerts.filter((alert) => alert.status !== "closed")
        .length,
      categories: [...new Set(this.events.map((event) => event.category))],
    };
  }

  clear(): void {
    this.events.length = 0;
    this.alerts.length = 0;
  }

  private correlate(event: SecurityEvent): void {
    const hasStableIdentity = Boolean(
      event.correlationId || event.service !== "unknown",
    );
    const related = this.events.filter(
      (candidate) =>
        (event.correlationId &&
          candidate.correlationId === event.correlationId) ||
        (hasStableIdentity &&
          candidate.service === event.service &&
          Math.abs(candidate.at - event.at) <= 30_000),
    );
    const hasConfirmedSignal = related.some(
      (candidate) => candidate.status === "confirmed",
    );
    const shouldAlert =
      event.severity === "high" ||
      event.severity === "critical" ||
      (hasStableIdentity &&
        event.category !== "native_event" &&
        event.category !== "network_observation" &&
        related.filter((candidate) => candidate.category === event.category)
          .length >= 3);
    if (!shouldAlert) return;
    const code = hasConfirmedSignal
      ? "confirmed_security_incident"
      : `correlated_${event.category}`;
    const existing = this.alerts.find(
      (alert) =>
        alert.status !== "closed" &&
        alert.code === code &&
        alert.correlationId === event.correlationId,
    );
    if (existing) {
      for (const candidate of related) {
        if (!existing.eventIds.includes(candidate.eventId))
          existing.eventIds.push(candidate.eventId);
      }
      return;
    }
    const alert: SecurityAlert = {
      alertId: `alert_${Random.id(12)}`,
      code,
      severity: event.severity,
      message: `Security correlation detected for ${event.service}: ${event.summary}`,
      correlationId: event.correlationId,
      eventIds: related.map((candidate) => candidate.eventId),
      status: "open",
      createdAt: this.now(),
    };
    this.alerts.push(alert);
    this.trim(this.alerts);
    this.onAlert?.({ ...alert, eventIds: [...alert.eventIds] });
  }

  private requireEvent(eventId: string): SecurityEvent {
    const event = this.events.find((entry) => entry.eventId === eventId);
    if (!event) throw new Error(`Unknown security event: ${eventId}`);
    return event;
  }

  private trim<T>(items: T[]): void {
    if (items.length > this.maxEntries)
      items.splice(0, items.length - this.maxEntries);
  }
}

function cloneEvent(event: SecurityEvent): SecurityEvent {
  return {
    ...event,
    evidence: [...event.evidence],
    data: event.data ? cloneData(event.data) : undefined,
  };
}

function cloneData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}
