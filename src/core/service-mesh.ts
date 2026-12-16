import { Random } from "./random.js";
import type { SecurityZone } from "./scenario-engine.js";
import type { LogicalFirewall } from "../security/firewall.js";

export type ServiceStatus = "online" | "degraded" | "maintenance" | "offline";
export type ServiceHttpMethod =
  "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";

export interface ServiceDefinition {
  serviceId: string;
  hostname: string;
  ip: string;
  zone: SecurityZone;
  public: boolean;
  version: string;
  capacity: number;
  queueLimit: number;
  timeoutMs: number;
  retryLimit: number;
  dependencies: string[];
  allowedCallers: string[];
}

export interface ServiceExchange {
  correlationId: string;
  source: string;
  target: string;
  path: string;
  attempt: number;
  status: number | "timeout" | "rejected";
  at: number;
  durationMs?: number;
}

export interface ServiceHttpClient {
  fetch(
    url: string,
    init: {
      method: ServiceHttpMethod;
      headers: Record<string, string>;
      body: string;
      origin: "server";
    },
  ): Promise<{ status: number; body: string }>;
}

export class ServiceUnavailableError extends Error {
  constructor(
    public readonly serviceId: string,
    message: string,
    public readonly reason:
      | "offline"
      | "capacity"
      | "timeout"
      | "http_error"
      | "rejected"
      | "unknown",
  ) {
    super(message);
    this.name = "ServiceUnavailableError";
  }
}

export class ServiceMesh {
  private readonly definitions = new Map<string, ServiceDefinition>();
  private readonly statuses = new Map<string, ServiceStatus>();
  private readonly active = new Map<string, number>();
  private readonly queued = new Map<string, number>();
  private readonly waiters = new Map<string, Array<() => void>>();
  private readonly exchanges: ServiceExchange[] = [];
  private readonly maxExchanges = 250;

  constructor(
    private readonly client: ServiceHttpClient,
    private readonly now: () => number = () => Date.now(),
    private readonly serviceTokens: ReadonlyMap<string, string> = new Map(),
    private readonly firewall?: LogicalFirewall,
  ) {}

  register(definition: ServiceDefinition): void {
    if (this.definitions.has(definition.serviceId)) {
      throw new Error(`Service already registered: ${definition.serviceId}`);
    }
    if (definition.capacity < 1 || definition.queueLimit < 0) {
      throw new Error(`Invalid capacity for service: ${definition.serviceId}`);
    }
    this.definitions.set(definition.serviceId, {
      ...definition,
      dependencies: [...definition.dependencies],
      allowedCallers: [...definition.allowedCallers],
    });
    this.statuses.set(definition.serviceId, "online");
    this.active.set(definition.serviceId, 0);
    this.queued.set(definition.serviceId, 0);
    this.waiters.set(definition.serviceId, []);
  }

  setStatus(serviceId: string, status: ServiceStatus): void {
    this.requireDefinition(serviceId);
    this.statuses.set(serviceId, status);
  }

  getStatus(serviceId: string): ServiceStatus {
    this.requireDefinition(serviceId);
    return this.statuses.get(serviceId)!;
  }

  async request(input: {
    source: string;
    target: string;
    path: string;
    method?: ServiceHttpMethod;
    payload?: Record<string, unknown>;
    correlationId?: string;
  }): Promise<{ correlationId: string; status: number; body: string }> {
    const target = this.requireDefinition(input.target);
    const source = this.requireDefinition(input.source);
    const correlationId = input.correlationId ?? `corr_${Random.id(14)}`;
    this.assertReachable(source, target);

    const policy = this.firewall?.evaluate({
      serviceId: target.serviceId,
      sourceZone: source.zone,
      destinationZone: target.zone,
      sourceService: source.serviceId,
      destinationService: target.serviceId,
      port: 443,
      at: this.now(),
    });
    if (policy && !policy.allowed) {
      this.record({
        correlationId,
        source: source.serviceId,
        target: target.serviceId,
        path: input.path,
        attempt: 0,
        status: "rejected",
        at: this.now(),
      });
      throw new ServiceUnavailableError(
        target.serviceId,
        `Service policy denied ${source.serviceId} -> ${target.serviceId}: ${policy.reason}`,
        "rejected",
      );
    }

    const status = this.statuses.get(target.serviceId);
    if (status === "offline" || status === "maintenance") {
      throw new ServiceUnavailableError(
        target.serviceId,
        `Service ${target.serviceId} is ${status}`,
        "offline",
      );
    }
    await this.acquire(target, source.serviceId, input.path, correlationId);
    try {
      let lastError: ServiceUnavailableError | undefined;
      for (let attempt = 1; attempt <= target.retryLimit + 1; attempt += 1) {
        const startedAt = this.now();
        try {
          const response = await withTimeout(
            this.client.fetch(`https://${target.hostname}${input.path}`, {
              method: input.method ?? "POST",
              origin: "server",
              headers: {
                "content-type": "application/json",
                "x-hackpay-correlation-id": correlationId,
                "x-hackpay-operation-id": correlationId,
                "x-hackpay-attempt": String(attempt),
                "x-hackpay-source": source.serviceId,
                "x-hackpay-target": target.serviceId,
                ...(this.serviceTokens.has(target.serviceId)
                  ? {
                      "x-hackpay-service-token": this.serviceTokens.get(
                        target.serviceId,
                      )!,
                    }
                  : {}),
              },
              body: JSON.stringify(input.payload ?? {}),
            }),
            target.timeoutMs,
          );
          this.record({
            correlationId,
            source: source.serviceId,
            target: target.serviceId,
            path: input.path,
            attempt,
            status: response.status,
            at: this.now(),
            durationMs: Math.max(0, this.now() - startedAt),
          });
          if (response.status >= 400) {
            lastError = new ServiceUnavailableError(
              target.serviceId,
              `Service ${target.serviceId} returned ${response.status}`,
              "http_error",
            );
            if (response.status >= 500) continue;
            break;
          }
          return { correlationId, ...response };
        } catch (error) {
          lastError =
            error instanceof ServiceUnavailableError
              ? error
              : new ServiceUnavailableError(
                  target.serviceId,
                  `Service ${target.serviceId} request timed out`,
                  "timeout",
                );
          this.record({
            correlationId,
            source: source.serviceId,
            target: target.serviceId,
            path: input.path,
            attempt,
            status: "timeout",
            at: this.now(),
            durationMs: Math.max(0, this.now() - startedAt),
          });
        }
      }
      throw (
        lastError ??
        new ServiceUnavailableError(
          target.serviceId,
          "Service request failed",
          "unknown",
        )
      );
    } finally {
      this.release(target.serviceId);
    }
  }

  getTopology(): Array<
    ServiceDefinition & {
      status: ServiceStatus;
      active: number;
      queued: number;
    }
  > {
    return [...this.definitions.values()].map((definition) => ({
      ...definition,
      dependencies: [...definition.dependencies],
      allowedCallers: [...definition.allowedCallers],
      status: this.statuses.get(definition.serviceId)!,
      active: this.active.get(definition.serviceId)!,
      queued: this.queued.get(definition.serviceId)!,
    }));
  }

  getExchanges(): ServiceExchange[] {
    return this.exchanges.map((exchange) => ({ ...exchange }));
  }

  clearExchanges(): void {
    this.exchanges.length = 0;
  }

  rotateServiceToken(serviceId: string): void {
    this.requireDefinition(serviceId);
    if (!(this.serviceTokens instanceof Map)) {
      throw new Error("Service token store is not mutable");
    }
    this.serviceTokens.set(serviceId, Random.id(24));
  }

  private assertReachable(
    source: ServiceDefinition,
    target: ServiceDefinition,
  ): void {
    if (
      target.allowedCallers.length &&
      !target.allowedCallers.includes(source.serviceId)
    ) {
      throw new ServiceUnavailableError(
        target.serviceId,
        `${source.serviceId} is not an allowed dependency of ${target.serviceId}`,
        "rejected",
      );
    }
  }

  private requireDefinition(serviceId: string): ServiceDefinition {
    const definition = this.definitions.get(serviceId);
    if (!definition) throw new Error(`Unknown service: ${serviceId}`);
    return definition;
  }

  private async acquire(
    target: ServiceDefinition,
    source: string,
    path: string,
    correlationId: string,
  ): Promise<void> {
    const current = this.active.get(target.serviceId)!;
    if (current < target.capacity) {
      this.active.set(target.serviceId, current + 1);
      return;
    }

    const waiting = this.queued.get(target.serviceId)!;
    if (waiting >= target.queueLimit) {
      this.record({
        correlationId,
        source,
        target: target.serviceId,
        path,
        attempt: 0,
        status: "rejected",
        at: this.now(),
      });
      throw new ServiceUnavailableError(
        target.serviceId,
        `Service ${target.serviceId} queue is full`,
        "capacity",
      );
    }

    this.queued.set(target.serviceId, waiting + 1);
    await new Promise<void>((resolve) => {
      this.waiters.get(target.serviceId)!.push(resolve);
    });
  }

  private release(serviceId: string): void {
    this.active.set(serviceId, Math.max(0, this.active.get(serviceId)! - 1));
    const waiter = this.waiters.get(serviceId)!.shift();
    if (!waiter) return;
    this.queued.set(serviceId, Math.max(0, this.queued.get(serviceId)! - 1));
    this.active.set(serviceId, this.active.get(serviceId)! + 1);
    waiter();
  }

  private record(exchange: ServiceExchange): void {
    this.exchanges.push(exchange);
    if (this.exchanges.length > this.maxExchanges) this.exchanges.shift();
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new ServiceUnavailableError(
                "unknown",
                "Request timed out",
                "timeout",
              ),
            ),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
