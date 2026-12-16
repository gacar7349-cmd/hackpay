import type { OfflineBackend } from "../core/offline-backend.js";
import type { PaymentService } from "../core/payment-service.js";
import type { ServiceDefinition, ServiceMesh } from "../core/service-mesh.js";
import type { SecurityControlPlane } from "../security/control-plane.js";
import { MaintenanceService } from "./maintenance.js";
import { EnterpriseRegistry } from "./company.js";
import { SupportTicketService } from "./tickets.js";
import { OperationService } from "../gameplay/operations.js";
import { PaymentSandboxService } from "../gameplay/payment-sandbox.js";
import { GameplayRewardLedger } from "../gameplay/rewards.js";
import { VirtualAssetRegistry } from "../gameplay/virtual-assets.js";
import { OperationStore } from "../gameplay/operation-store.js";
import { VirtualJobManager } from "../player-tools/job-manager.js";
import { PlayerJobScheduler } from "../player-tools/job-scheduler.js";
import { PlayerCapabilityService } from "../player-tools/permissions.js";
import { PlayerDeveloperApi } from "../player-tools/developer-api.js";
import { EventQueryEngine } from "../observability/event-query.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";

export interface EnterpriseRuntimeOptions {
  backend: OfflineBackend;
  payments: PaymentService;
  mesh: ServiceMesh;
  security: SecurityControlPlane;
  serviceDefinitions: ServiceDefinition[];
  adminKey?: string;
  stateStore?: StateStore;
  now?: () => number;
}

export class EnterpriseRuntime {
  readonly registry: EnterpriseRegistry;
  readonly tickets: SupportTicketService;
  readonly maintenance: MaintenanceService;
  readonly operations: OperationService;
  readonly paymentSandbox: PaymentSandboxService;
  readonly jobs: VirtualJobManager;
  readonly jobScheduler: PlayerJobScheduler;
  readonly assets: VirtualAssetRegistry;
  readonly rewards: GameplayRewardLedger;
  readonly capabilities: PlayerCapabilityService;
  readonly eventQueries: EventQueryEngine;
  readonly developerApi: PlayerDeveloperApi;
  private readonly now: () => number;
  private readonly adminKey: string;
  private readonly stateStore?: StateStore;
  private readonly seenAlertIds = new Set<string>();

  constructor(private readonly options: EnterpriseRuntimeOptions) {
    this.now = options.now ?? (() => Date.now());
    this.adminKey = options.adminKey ?? "hackpay-local-admin";
    this.stateStore = options.stateStore;
    this.registry = new EnterpriseRegistry(this.now);
    this.tickets = new SupportTicketService(this.now);
    this.maintenance = new MaintenanceService(this.now);
    this.operations = new OperationService(
      this.now,
      options.stateStore
        ? new OperationStore(options.stateStore, "operations", this.now)
        : undefined,
    );
    this.jobs = new VirtualJobManager(this.now, options.stateStore, "jobs");
    this.jobScheduler = new PlayerJobScheduler(this.jobs);
    this.assets = new VirtualAssetRegistry(this.now);
    this.rewards = new GameplayRewardLedger(this.now, options.stateStore);
    this.capabilities = new PlayerCapabilityService();
    this.capabilities.register({
      identityId: "player-demo",
      capabilities: [
        "events:read",
        "operations:read",
        "operations:create",
        "sandbox:read",
      ],
      maxPageSize: 25,
      maxJobs: 10,
      maxOperationBudget: 100,
    });
    this.paymentSandbox = new PaymentSandboxService(
      this.now,
      options.security.soc,
    );
    for (const definition of options.serviceDefinitions) {
      this.registry.registerService(definition);
    }
    this.restoreState();
    this.eventQueries = new EventQueryEngine(
      () => options.security.soc.listEvents(),
      () => options.mesh.getExchanges(),
      () => true,
    );
    this.developerApi = new PlayerDeveloperApi(
      this,
      this.eventQueries,
      this.capabilities,
    );
  }

  getMerchantPortal(merchantId?: string) {
    const merchants = this.options.payments.getMerchants();
    const merchant = merchantId
      ? merchants.find((candidate) => candidate.merchantId === merchantId)
      : merchants[0];
    if (!merchant)
      return { merchant: null, payments: [], checkoutSessions: [] };
    return {
      merchant: {
        merchantId: merchant.merchantId,
        name: merchant.name,
        apiKey: mask(merchant.apiKey),
        webhookUrl: merchant.webhookUrl,
        createdAt: merchant.createdAt,
      },
      payments: this.options.payments
        .getPayments()
        .filter((payment) => payment.merchantId === merchant.merchantId),
      checkoutSessions: this.options.payments
        .getCheckoutSessions()
        .filter((session) => session.merchantId === merchant.merchantId),
      webhooks: {
        configured: Boolean(merchant.webhookUrl),
        url: merchant.webhookUrl,
        secret: merchant.webhookSecret
          ? mask(merchant.webhookSecret)
          : undefined,
      },
      billing: summarizeBilling(
        this.options.payments
          .getPayments()
          .filter((payment) => payment.merchantId === merchant.merchantId),
      ),
      apiUsage: {
        paymentCount: this.options.payments
          .getPayments()
          .filter((payment) => payment.merchantId === merchant.merchantId)
          .length,
        checkoutSessionCount: this.options.payments
          .getCheckoutSessions()
          .filter((session) => session.merchantId === merchant.merchantId)
          .length,
      },
      serviceStatus: this.getPublicStatus(),
    };
  }

  rotateMerchantKey(merchantId: string) {
    const merchant = this.options.payments.rotateMerchantApiKey(merchantId);
    return { merchantId: merchant.merchantId, apiKey: mask(merchant.apiKey) };
  }

  getDeveloperPortal() {
    return {
      version: "0.0.1",
      baseUrl: "https://hackpay.test",
      endpoints: [
        "POST /v1/checkout/sessions",
        "POST /v1/checkout/sessions/{id}/confirm",
        "POST /v1/checkout/sessions/{id}/capture",
        "POST /v1/payments",
        "POST /v1/payments/{id}/confirm",
        "POST /v1/payments/{id}/capture",
        "POST /v1/payments/{id}/refund",
      ],
      authentication: ["x-api-key", "x-checkout-token", "Idempotency-Key"],
      apiVersions: ["v1"],
      requestHeaders: [
        "x-request-id",
        "x-hackpay-correlation-id",
        "Idempotency-Key",
      ],
      rateLimits: { publicRequestsPerMinute: 60, playerEventPageSize: 25 },
      permissions: [
        "payments:read",
        "events:read",
        "operations:read",
        "sandbox:read",
      ],
      examples: {
        createPayment: {
          command:
            'curl -X POST https://hackpay.test/v1/payments -H "x-api-key: hp_test_..." -H "Idempotency-Key: order-1001" -d \'{"order_id":"order-1001","amount":250,"description":"Example"}\'',
          response: { success: true, payment: { status: "pending" } },
        },
        typescript:
          'await fetch("https://hackpay.test/v1/payments", { method: "POST", headers: { "x-api-key": key, "Idempotency-Key": orderId }, body: JSON.stringify({ order_id: orderId, amount: 250, description: "Example" }) });',
      },
      webhook: {
        event: "payment.paid",
        delivery: "merchant webhook URL",
        verification: "HMAC-SHA256 in the offline test backend",
      },
      compatibility: "See docs/sdk-compatibility.md",
      testEnvironment: "OfflineBackend with deterministic local accounts",
      changelog: [
        {
          version: "0.0.1",
          changes: [
            "checkout sessions",
            "correlation IDs",
            "offline test backend",
          ],
        },
        {
          version: "phase-5",
          changes: [
            "player event queries",
            "persistent virtual operations",
            "bounded jobs",
          ],
        },
      ],
      errorCodes: [
        "unauthorized",
        "forbidden",
        "not_found",
        "idempotency_conflict",
        "service_unavailable",
      ],
      sdk: "@hotbunny/hackhub-content-sdk@0.27.0",
      mode: "offline-test / creator-online-contract",
    };
  }

  getEmployeeIntranet() {
    return {
      employees: this.registry.listEmployees(),
      departments: [
        ...new Set(
          this.registry.listEmployees().map((employee) => employee.department),
        ),
      ],
      activities: this.registry.listActivities(),
      maintenance: this.maintenance.refresh(),
      documents: [
        "Payment operations handbook",
        "Incident response runbook",
        "Merchant onboarding checklist",
      ],
      notices: [
        "All production-like changes require an audit event.",
        "Sandbox anomalies never modify the financial ledger.",
      ],
    };
  }

  getIdentityPortal() {
    return {
      identities: this.options.security.identities.list(),
      sessions: this.options.security.identities
        .listSessions()
        .map((session) => ({
          sessionId: session.sessionId,
          identityId: session.identityId,
          issuedAt: session.issuedAt,
          expiresAt: session.expiresAt,
          revoked: Boolean(session.revokedAt),
          keyVersion: session.keyVersion,
        })),
      policies: this.options.security.policies.list(),
    };
  }

  getSupportPortal() {
    return {
      tickets: this.tickets.list(),
      employees: this.registry.listEmployees(),
    };
  }

  createTicket(input: Parameters<SupportTicketService["create"]>[0]) {
    return this.tickets.create(input);
  }

  getPublicStatus() {
    this.syncFromMesh();
    return {
      generatedAt: this.now(),
      status: "operational",
      services: this.registry.listServices().map((service) => ({
        serviceId: service.serviceId,
        status: service.status,
        version: service.version,
        securityState: service.securityState,
      })),
      maintenance: this.maintenance
        .refresh()
        .filter((window) => window.status !== "cancelled"),
      knownIssues: this.tickets
        .list()
        .filter(
          (ticket) => ticket.priority === "P1" && ticket.status !== "closed",
        )
        .map((ticket) => ticket.title),
    };
  }

  getAdminPortal(adminKey?: string) {
    if (adminKey !== this.adminKey) {
      return { error: "admin authorization required" };
    }
    this.syncFromMesh();
    return {
      services: this.registry.listServices(),
      employees: this.registry.listEmployees(),
      maintenance: this.maintenance.list(),
      security: this.options.security.getStatus(),
      mesh: this.options.mesh.getTopology(),
      jobs: this.jobs.list(),
      virtualAssets: this.assets.list(),
      rewards: this.rewards.list(),
    };
  }

  getCheckoutPortal() {
    const merchant = this.options.payments.getMerchants()[0];
    return merchant
      ? {
          merchant: { merchantId: merchant.merchantId, name: merchant.name },
          sessions: this.options.payments
            .getCheckoutSessions()
            .map((session) => ({
              sessionId: session.sessionId,
              orderId: session.orderId,
              amount: session.amount,
              status: session.status,
              expiresAt: session.expiresAt,
            })),
        }
      : { merchant: null, sessions: [] };
  }

  getSentinelData() {
    return {
      status: this.options.security.soc.getStatus(),
      events: this.options.security.soc.listEvents(),
      alerts: this.options.security.soc.listAlerts(),
      incidents: this.options.security.incidents.list(),
      query: this.eventQueries.query({ pageSize: 25 }),
    };
  }

  getNetworkManagerData() {
    this.syncFromMesh();
    return {
      services: this.registry.listServices(),
      topology: this.options.mesh.getTopology(),
      exchanges: this.options.mesh.getExchanges(),
      policies: this.options.security.policies.list(),
      firewall: this.options.security.firewall.getStatus(),
      serviceHistory: Object.fromEntries(
        this.registry
          .listServices()
          .map((service) => [
            service.serviceId,
            this.registry.getHistory(service.serviceId),
          ]),
      ),
    };
  }

  getFinancialOperationsData() {
    return {
      payments: this.options.payments.getPayments(),
      checkoutSessions: this.options.payments.getCheckoutSessions(),
      ledger: this.options.backend.getLedgerTransactions(),
      accounts: ["player-demo", "merchant-demo"]
        .map((accountId) => this.options.backend.getAccount(accountId))
        .filter(Boolean),
    };
  }

  getForensicsData() {
    return {
      cases: this.options.security.forensics.listCases(),
      events: this.options.security.soc.listEvents(),
      incidents: this.options.security.incidents.list(),
      eventQuery: this.eventQueries.query({ source: "security", pageSize: 25 }),
    };
  }

  getOperationsData() {
    return {
      operations: this.operations.refresh(),
      sandboxPayments: this.paymentSandbox.list(),
      jobs: this.jobs.list(),
      virtualAssets: this.assets.list(),
      rewards: this.rewards.list(),
    };
  }

  runDailyOperations() {
    this.syncFromMesh();
    this.maintenance.refresh();
    this.operations.refresh();
    const dueJobs = this.jobs.due();
    this.saveState();
    return {
      tickets: this.syncSecurityTickets(),
      serviceCount: this.registry.listServices().length,
      operations: this.operations.list().length,
      dueJobs: dueJobs.length,
    };
  }

  createPlayerOperation(input: Parameters<OperationService["create"]>[0]) {
    const capability = this.capabilities.require(
      input.playerIdentityId,
      "operations:create",
    );
    if (input.resourceBudget > capability.maxOperationBudget)
      throw new Error("Operation budget exceeds player limit");
    for (const resourceId of input.resourceIds) {
      if (!this.assets.get(resourceId) && !resourceId.startsWith("virtual-")) {
        throw new Error(`Unknown isolated gameplay resource: ${resourceId}`);
      }
    }
    return this.operations.create(input);
  }

  createPlayerJob(input: Parameters<VirtualJobManager["create"]>[0]) {
    const capability = this.capabilities.require(
      input.ownerIdentityId,
      "operations:create",
    );
    const ownedJobs = this.jobs
      .list()
      .filter((job) => job.ownerIdentityId === input.ownerIdentityId);
    if (ownedJobs.length >= capability.maxJobs)
      throw new Error("Player job limit exceeded");
    return this.jobs.create(input);
  }

  getPlayerJobs(identityId: string) {
    this.capabilities.require(identityId, "operations:read");
    return this.jobs.list().filter((job) => job.ownerIdentityId === identityId);
  }

  saveState(): void {
    if (!this.stateStore) return;
    this.stateStore.set("enterprise", {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: {
        registry: this.registry.exportState(),
        tickets: this.tickets.exportState(),
        maintenance: this.maintenance.exportState(),
        virtualAssets: this.assets.exportState(),
      },
    });
  }

  private restoreState(): void {
    const raw = this.stateStore?.get<unknown>("enterprise");
    if (!raw) return;
    try {
      const state = migrateState<{
        registry: ReturnType<EnterpriseRegistry["exportState"]>;
        tickets: ReturnType<SupportTicketService["exportState"]>;
        maintenance: ReturnType<MaintenanceService["exportState"]>;
        virtualAssets: ReturnType<VirtualAssetRegistry["exportState"]>;
      }>(
        raw,
        {
          registry: this.registry.exportState(),
          tickets: [],
          maintenance: [],
          virtualAssets: [],
        },
        this.now(),
      );
      this.registry.restoreState(state.data.registry);
      this.tickets.restoreState(state.data.tickets);
      this.maintenance.restoreState(state.data.maintenance);
      this.assets.restore(state.data.virtualAssets);
    } catch {
      this.stateStore?.remove("enterprise");
    }
  }

  private syncFromMesh(): void {
    for (const service of this.options.mesh.getTopology()) {
      const current = this.registry.getService(service.serviceId);
      if (!current) continue;
      this.registry.updateService(service.serviceId, {
        status: service.status,
        queueDepth: service.queued,
        activeRequests: service.active,
        securityState: this.options.security.firewall.isQuarantined(
          service.serviceId,
        )
          ? "quarantined"
          : this.options.security.soc.listEvents({
                service: service.serviceId,
                severity: "high",
              }).length
            ? "elevated_monitoring"
            : "normal",
      });
    }
  }

  private syncSecurityTickets(): number {
    let created = 0;
    for (const alert of this.options.security.soc.listAlerts()) {
      if (alert.status === "closed" || this.seenAlertIds.has(alert.alertId))
        continue;
      const event = this.options.security.soc
        .listEvents()
        .find((candidate) => candidate.eventId === alert.eventIds[0]);
      this.tickets.createFromSecurityAlert(
        alert.alertId,
        event?.service ?? "unknown",
        alert.correlationId,
      );
      this.seenAlertIds.add(alert.alertId);
      created += 1;
    }
    return created;
  }
}

let activeRuntime: EnterpriseRuntime | undefined;

export function setEnterpriseRuntime(runtime: EnterpriseRuntime): void {
  activeRuntime = runtime;
}

export function getEnterpriseRuntime(): EnterpriseRuntime {
  if (!activeRuntime)
    throw new Error("HackPay enterprise runtime is not loaded");
  return activeRuntime;
}

export function clearEnterpriseRuntime(): void {
  activeRuntime = undefined;
}

function mask(value: string): string {
  return value.length < 8 ? "••••" : `${value.slice(0, 7)}…${value.slice(-4)}`;
}

function summarizeBilling(payments: Array<{ amount: number; status: string }>) {
  const captured = payments
    .filter(
      (payment) => payment.status === "paid" || payment.status === "refunded",
    )
    .reduce((total, payment) => total + payment.amount, 0);
  const refunded = payments
    .filter((payment) => payment.status === "refunded")
    .reduce((total, payment) => total + payment.amount, 0);
  return { captured, refunded, net: captured - refunded };
}
