import type { ServiceExchange } from "../core/service-mesh.js";
import type { SecurityEvent, SecuritySeverity } from "../security/siem.js";

export interface QueryEvent {
  eventId: string;
  at: number;
  type: string;
  severity?: SecuritySeverity;
  service?: string;
  resourceId?: string;
  correlationId?: string;
  operationId?: string;
  summary: string;
  source: "security" | "network";
  data?: Record<string, unknown>;
}

export interface EventQuery {
  from?: number;
  to?: number;
  type?: string;
  service?: string;
  resourceId?: string;
  severity?: SecuritySeverity;
  correlationId?: string;
  operationId?: string;
  source?: QueryEvent["source"];
  sort?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface EventQueryResult {
  events: QueryEvent[];
  page: number;
  pageSize: number;
  total: number;
  nextPage?: number;
  aggregates: {
    byType: Record<string, number>;
    byService: Record<string, number>;
    bySeverity: Record<string, number>;
  };
}

export class EventQueryEngine {
  private readonly maxPageSize = 50;
  private readonly maxResults = 500;

  constructor(
    private readonly securityEvents: () => SecurityEvent[],
    private readonly networkExchanges: () => ServiceExchange[],
    private readonly canRead: (query: EventQuery) => boolean = () => true,
  ) {}

  query(query: EventQuery = {}): EventQueryResult {
    if (!this.canRead(query)) throw new Error("Event query permission denied");
    const page = Math.max(1, Math.floor(query.page ?? 1));
    const pageSize = Math.min(
      this.maxPageSize,
      Math.max(1, Math.floor(query.pageSize ?? 25)),
    );
    const events = [
      ...this.securityEvents().map(normalizeSecurity),
      ...this.networkExchanges().map(normalizeExchange),
    ]
      .filter((event) => matches(event, query))
      .sort((left, right) =>
        query.sort === "asc" ? left.at - right.at : right.at - left.at,
      )
      .slice(0, this.maxResults);
    const start = (page - 1) * pageSize;
    const visible = events.slice(start, start + pageSize).map(redact);
    return {
      events: visible,
      page,
      pageSize,
      total: events.length,
      nextPage: start + pageSize < events.length ? page + 1 : undefined,
      aggregates: aggregate(events),
    };
  }
}

function normalizeSecurity(event: SecurityEvent): QueryEvent {
  const data = event.data;
  return {
    eventId: event.eventId,
    at: event.at,
    type: event.category,
    severity: event.severity,
    service: event.service,
    resourceId:
      typeof data?.resourceId === "string" ? data.resourceId : undefined,
    correlationId: event.correlationId,
    operationId:
      typeof data?.operationId === "string" ? data.operationId : undefined,
    summary: event.summary,
    source: "security",
    data,
  };
}

function normalizeExchange(exchange: ServiceExchange): QueryEvent {
  return {
    eventId: `network_${exchange.correlationId}_${exchange.at}_${exchange.at}`,
    at: exchange.at,
    type: "service_exchange",
    service: exchange.target,
    correlationId: exchange.correlationId,
    operationId: exchange.correlationId,
    summary: `${exchange.source} -> ${exchange.target} ${exchange.path}`,
    source: "network",
    data: {
      source: exchange.source,
      target: exchange.target,
      path: exchange.path,
      attempt: exchange.attempt,
      status: exchange.status,
      durationMs: exchange.durationMs,
    },
  };
}

function matches(event: QueryEvent, query: EventQuery): boolean {
  return (
    (query.from === undefined || event.at >= query.from) &&
    (query.to === undefined || event.at <= query.to) &&
    (!query.type || event.type === query.type) &&
    (!query.service || event.service === query.service) &&
    (!query.resourceId || event.resourceId === query.resourceId) &&
    (!query.severity || event.severity === query.severity) &&
    (!query.correlationId || event.correlationId === query.correlationId) &&
    (!query.operationId || event.operationId === query.operationId) &&
    (!query.source || event.source === query.source)
  );
}

function redact(event: QueryEvent): QueryEvent {
  if (!event.data) return { ...event };
  const data = Object.fromEntries(
    Object.entries(event.data).filter(
      ([key]) => !/(token|secret|api.?key|password)/i.test(key),
    ),
  );
  return { ...event, data };
}

function aggregate(events: QueryEvent[]): EventQueryResult["aggregates"] {
  const byType: Record<string, number> = {};
  const byService: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  for (const event of events) {
    byType[event.type] = (byType[event.type] ?? 0) + 1;
    if (event.service)
      byService[event.service] = (byService[event.service] ?? 0) + 1;
    if (event.severity)
      bySeverity[event.severity] = (bySeverity[event.severity] ?? 0) + 1;
  }
  return { byType, byService, bySeverity };
}
