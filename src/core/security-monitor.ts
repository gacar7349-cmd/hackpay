import type {
  AttackFinding,
  ExtensionHost,
  SecurityAlert,
} from "./extensions.js";
import { Random } from "./random.js";
import type {
  SecurityEventCategory,
  SecurityOperationsCenter,
  SecuritySeverity,
} from "../security/siem.js";

export type AuditKind =
  | "http.request"
  | "http.response"
  | "http.intercepted"
  | "network.packet"
  | "database.connected"
  | "database.changed"
  | "bank.transfer"
  | "security.scenario"
  | "wireshark.started"
  | "wireshark.stopped";

export interface AuditEvent {
  id: string;
  kind: AuditKind;
  summary: string;
  at: number;
  data?: unknown;
}

export class SecurityMonitor {
  private readonly events: AuditEvent[] = [];
  private readonly alerts: SecurityAlert[] = [];
  private readonly maxEntries = 250;

  constructor(
    private readonly extensions: ExtensionHost,
    private readonly soc?: SecurityOperationsCenter,
  ) {}

  record(kind: AuditKind, summary: string, data?: unknown): AuditEvent {
    const event: AuditEvent = {
      id: `audit_${Random.id(12)}`,
      kind,
      summary,
      at: Date.now(),
      data: safeData(data),
    };
    this.events.push(event);
    this.trim(this.events);
    const details = asRecord(event.data);
    this.soc?.ingest({
      category: auditCategory(kind),
      severity: auditSeverity(kind),
      service: readService(details),
      zone: readZone(details.zone),
      summary,
      correlationId:
        readString(details, "correlationId") ??
        readString(details, "correlation_id"),
      data: details,
      at: event.at,
    });
    return { ...event };
  }

  alert(alert: SecurityAlert): void {
    this.alerts.push({
      ...alert,
      metadata: safeData(alert.metadata) as Record<string, unknown>,
    });
    this.trim(this.alerts);
    this.extensions.emit({ name: "security.alert", alert });
  }

  finding(finding: AttackFinding): void {
    this.extensions.emit({ name: "attack.detected", attack: finding });
  }

  observeHttpRequest(request: unknown): void {
    this.record("http.request", "HTTP request observed", request);
  }

  observeHttpResponse(transaction: unknown): void {
    this.record("http.response", "HTTP response observed", transaction);
    if (isEdited(transaction)) {
      this.alert({
        code: "http_response_edited",
        message: "A payment HTTP response was edited before completion",
        severity: "high",
      });
    }
  }

  observeHttpIntercepted(request: unknown): void {
    this.record(
      "http.intercepted",
      "HTTP request intercepted by a proxy",
      request,
    );
    this.alert({
      code: "http_request_intercepted",
      message: "A payment HTTP request was intercepted",
      severity: "high",
    });
  }

  observeNetworkPacket(packet: unknown): void {
    this.record("network.packet", "Network packet transfer observed", packet);
  }

  observeDatabaseConnected(connection: unknown): void {
    this.record(
      "database.connected",
      "Database connection observed",
      connection,
    );
  }

  observeDatabaseChanged(change: unknown): void {
    this.record("database.changed", "Database content changed", change);
    this.alert({
      code: "database_changed",
      message: "Payment infrastructure database data changed",
      severity: "medium",
    });
  }

  observeBankTransfer(transfer: unknown): void {
    this.record("bank.transfer", "Bank transfer observed", transfer);
  }

  observeWiresharkStarted(data: unknown): void {
    this.record("wireshark.started", "Wireshark capture started", data);
  }

  observeWiresharkStopped(data: unknown): void {
    this.record("wireshark.stopped", "Wireshark capture stopped", data);
  }

  getEvents(): AuditEvent[] {
    return this.events.map((event) => ({ ...event }));
  }

  getAlerts(): SecurityAlert[] {
    return this.alerts.map((alert) => ({ ...alert }));
  }

  getStatus() {
    return {
      eventCount: this.events.length,
      alertCount: this.alerts.length,
      monitoredSources: [
        "HTTP",
        "NetworkPacketTransfer",
        "Database",
        "Bank",
        "Wireshark",
      ],
    };
  }

  clear(): void {
    this.events.length = 0;
    this.alerts.length = 0;
  }

  private trim<T>(items: T[]): void {
    if (items.length > this.maxEntries) {
      items.splice(0, items.length - this.maxEntries);
    }
  }
}

function isEdited(value: unknown): boolean {
  return Boolean(
    value && typeof value === "object" && "edited" in value && value.edited,
  );
}

function safeData(value: unknown): unknown {
  return sanitize(value);
}

const MAX_STRING_LENGTH = 512;
const MAX_ARRAY_ENTRIES = 50;
const MAX_OBJECT_DEPTH = 5;

function sanitize(value: unknown, key = "", depth = 0): unknown {
  if (value === undefined || value === null) return value;
  if (isSensitiveKey(key)) {
    if (key.toLowerCase() === "body" && typeof value === "string")
      return `[redacted ${value.length} bytes]`;
    return "[redacted]";
  }
  if (typeof value === "string") {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…[truncated]`
      : value;
  }
  if (typeof value !== "object") return value;
  if (depth >= MAX_OBJECT_DEPTH) return "[truncated]";
  if (Array.isArray(value))
    return value
      .slice(0, MAX_ARRAY_ENTRIES)
      .map((entry) => sanitize(entry, "", depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .slice(0, MAX_ARRAY_ENTRIES)
      .map(([entryKey, entryValue]) => [
        entryKey,
        sanitize(entryValue, entryKey, depth + 1),
      ]),
  );
}

function isSensitiveKey(key: string): boolean {
  return /^(authorization|cookie|set-cookie|x-api-key|api[_-]?key|token|secret|password|iban|account[_-]?id|body)$/i.test(
    key,
  );
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function readString(
  value: Record<string, unknown>,
  key: string,
): string | undefined {
  return typeof value[key] === "string" ? value[key] : undefined;
}

function readService(value: Record<string, unknown>): string {
  const explicit = readString(value, "service") ?? readString(value, "target");
  if (explicit) return explicit;
  const host = readString(value, "host")?.toLowerCase();
  if (!host) return "unknown";
  if (host === "hackpay.test" || host === "gateway.hackpay.test")
    return "gateway";
  if (host === "shop-demo.test") return "shop-demo";
  if (host.endsWith(".hackpay.test"))
    return host.slice(0, -".hackpay.test".length);
  return "unknown";
}

function readZone(value: unknown): import("./scenario-engine.js").SecurityZone {
  const zones = [
    "PUBLIC_EDGE",
    "DMZ",
    "APPLICATION",
    "INTERNAL_SERVICES",
    "RESTRICTED_FINANCIAL",
    "CRITICAL_INFRASTRUCTURE",
  ] as const;
  return zones.includes(value as (typeof zones)[number])
    ? (value as (typeof zones)[number])
    : "PUBLIC_EDGE";
}

function auditCategory(kind: AuditKind): SecurityEventCategory {
  if (kind === "http.intercepted") return "policy_violation";
  if (kind === "network.packet" || kind.startsWith("wireshark."))
    return "network_observation";
  if (kind === "bank.transfer" || kind.startsWith("database."))
    return "ledger_reconciliation";
  if (kind === "security.scenario") return "scenario";
  return "native_event";
}

function auditSeverity(kind: AuditKind): SecuritySeverity {
  if (kind === "http.intercepted" || kind === "database.changed") return "high";
  if (kind === "bank.transfer") return "low";
  return "low";
}
