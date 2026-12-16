import type { OfflineBackend } from "../core/offline-backend.js";
import type { PaymentService } from "../core/payment-service.js";
import type { Merchant, Payment } from "../core/types.js";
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
import { PlayerJobHandlerRegistry } from "../player-tools/job-handlers.js";
import { PlayerCapabilityService } from "../player-tools/permissions.js";
import { PlayerDeveloperApi } from "../player-tools/developer-api.js";
import { EventQueryEngine } from "../observability/event-query.js";
import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";
import { BillingPeriodService } from "../economy/billing-periods.js";
import { EnterpriseTreasury } from "../economy/treasury.js";
import { BudgetService, type BudgetDepartment } from "../economy/budgets.js";
import { MerchantEconomyService } from "../economy/merchant-economy.js";
import { SettlementEngine } from "../economy/settlement.js";
import { LiquidityService } from "../economy/liquidity.js";
import { EconomicImpactService } from "../economy/economic-events.js";
import { BountyPlatform } from "../economy/bounty-platform.js";
import { IntegrationModeController } from "../online/authoritative-contract.js";
import {
  ExpertScenarioService,
  type ExpertScenarioId,
} from "../gameplay/expert-scenarios.js";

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

export interface ApplicationDataOptions {
  compact?: boolean;
  pageSize?: number;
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
  readonly billingPeriods: BillingPeriodService;
  readonly treasury: EnterpriseTreasury;
  readonly budgets: BudgetService;
  readonly merchants: MerchantEconomyService;
  readonly settlements: SettlementEngine;
  readonly liquidity: LiquidityService;
  readonly economicImpacts: EconomicImpactService;
  readonly bounties: BountyPlatform;
  readonly jobHandlers: PlayerJobHandlerRegistry;
  readonly integrationMode: IntegrationModeController;
  readonly expertScenarios: ExpertScenarioService;
  private readonly now: () => number;
  private readonly adminKey: string;
  private readonly stateStore?: StateStore;
  private readonly seenAlertIds = new Set<string>();

  constructor(private readonly options: EnterpriseRuntimeOptions) {
    this.now = options.now ?? (() => Date.now());
    this.adminKey = options.adminKey ?? "hackpay-local-admin";
    this.integrationMode = new IntegrationModeController();
    this.expertScenarios = new ExpertScenarioService(
      this.now,
      options.stateStore,
    );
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
    this.jobHandlers = new PlayerJobHandlerRegistry();
    this.jobHandlers.registerBuiltIns();
    this.jobScheduler = new PlayerJobScheduler(this.jobs, this.jobHandlers);
    this.assets = new VirtualAssetRegistry(this.now);
    this.billingPeriods = new BillingPeriodService(
      this.now,
      options.stateStore,
    );
    const period = this.billingPeriods.ensureCurrent();
    this.treasury = new EnterpriseTreasury(this.now, options.stateStore);
    this.treasury.fund(
      100000,
      "enterprise:phase6:opening-capital",
      period.periodId,
    );
    this.rewards = new GameplayRewardLedger(
      this.now,
      options.stateStore,
      "rewards",
      this.treasury,
    );
    this.budgets = new BudgetService(this.now, options.stateStore);
    const departmentBudgets: Array<[BudgetDepartment, number]> = [
      ["Engineering", 15000],
      ["Infrastructure", 20000],
      ["Security", 25000],
      ["Finance", 12000],
      ["Support", 8000],
      ["Compliance", 9000],
      ["Operations", 14000],
      ["Research", 10000],
    ];
    for (const [department, allocated] of departmentBudgets)
      this.budgets.ensure(
        { department, periodId: period.periodId, allocated },
        `budget:${period.periodId}:${department.toLowerCase()}`,
      );
    this.merchants = new MerchantEconomyService(options.stateStore);
    for (const merchant of options.payments.getMerchants())
      this.merchants.register(merchant, period.periodId);
    this.settlements = new SettlementEngine(
      this.treasury,
      this.merchants,
      this.now,
      options.stateStore,
    );
    this.liquidity = new LiquidityService(this.treasury);
    this.economicImpacts = new EconomicImpactService(
      this.treasury,
      this.now,
      options.stateStore,
    );
    this.bounties = new BountyPlatform(this.budgets, this.rewards, this.now);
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

  registerMerchant(merchant: Merchant) {
    return this.merchants.register(
      merchant,
      this.billingPeriods.ensureCurrent().periodId,
    );
  }

  recordPaymentCapture(payment: Payment) {
    if (payment.status !== "paid") return undefined;
    this.registerMerchant(
      this.options.payments.getMerchant(payment.merchantId) ?? {
        merchantId: payment.merchantId,
        name: "Unknown merchant",
        settlementAccountId: payment.settlementAccountId ?? "",
        apiKey: "",
        createdAt: payment.createdAt,
      },
    );
    const periodId = this.billingPeriods.ensureCurrent().periodId;
    return this.settlements.createBatch(
      payment.merchantId,
      periodId,
      this.options.payments
        .getPayments()
        .filter((candidate) => candidate.merchantId === payment.merchantId),
    );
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
        "GET /v1/player/scenarios",
        "POST /v1/player/scenarios",
        "POST /v1/player/scenarios/{id}/observe",
        "POST /v1/player/scenarios/{id}/analyze",
        "POST /v1/player/scenarios/{id}/complete",
        "GET /v1/admin/economy",
        "GET /v1/admin/settlements",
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

  getIdentityPortal(adminKey?: string) {
    const authorized = adminKey === this.adminKey;
    if (!authorized) {
      return {
        access: "restricted",
        message: "Administrative identity details require authorized access.",
        identities: this.options.security.identities.list().map((identity) => ({
          identityId: identity.identityId,
          kind: identity.kind,
          displayName: identity.displayName,
          zone: identity.zone,
        })),
        sessions: [],
        policies: [],
      };
    }
    return {
      access: "authorized",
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
      economy: this.getFinancialOperationsData(),
      budgets: this.budgets.list(),
      bounties: {
        bounties: this.bounties.listBounties(),
        reports: this.bounties.listReports(),
      },
      integration: {
        mode: this.integrationMode.getMode(),
        negotiation: this.integrationMode.getNegotiation(),
      },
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

  getSentinelData(options: ApplicationDataOptions = {}) {
    const limit = boundedPageSize(options.pageSize);
    const query = this.eventQueries.query({ pageSize: limit });
    return {
      status: this.options.security.soc.getStatus(),
      events: options.compact
        ? query.events
        : this.options.security.soc.listEvents(),
      alerts: options.compact
        ? this.options.security.soc.listAlerts().slice(-limit)
        : this.options.security.soc.listAlerts(),
      incidents: options.compact
        ? this.options.security.incidents.list().slice(-limit)
        : this.options.security.incidents.list(),
      query,
    };
  }

  getNetworkManagerData(options: ApplicationDataOptions = {}) {
    const limit = boundedPageSize(options.pageSize);
    this.syncFromMesh();
    return {
      services: this.registry.listServices(),
      topology: this.options.mesh.getTopology(),
      exchanges: options.compact
        ? this.options.mesh.getExchanges().slice(-limit)
        : this.options.mesh.getExchanges(),
      policies: this.options.security.policies.list(),
      firewall: this.options.security.firewall.getStatus(),
      ...(options.compact
        ? {}
        : {
            serviceHistory: Object.fromEntries(
              this.registry
                .listServices()
                .map((service) => [
                  service.serviceId,
                  this.registry.getHistory(service.serviceId),
                ]),
            ),
          }),
    };
  }

  getFinancialOperationsData(options: ApplicationDataOptions = {}) {
    const limit = boundedPageSize(options.pageSize);
    const payments = this.options.payments.getPayments();
    const period = this.billingPeriods.ensureCurrent();
    return {
      payments: options.compact ? payments.slice(-limit) : payments,
      checkoutSessions: options.compact
        ? this.options.payments.getCheckoutSessions().slice(-limit)
        : this.options.payments.getCheckoutSessions(),
      ledger: options.compact
        ? this.options.backend.getLedgerTransactions().slice(-limit)
        : this.options.backend.getLedgerTransactions(),
      accounts: ["player-demo", "merchant-demo"]
        .map((accountId) => this.options.backend.getAccount(accountId))
        .filter(Boolean),
      treasury: {
        accounts: this.treasury.listAccounts(),
        entries: options.compact
          ? this.treasury.listEntries().slice(-limit)
          : this.treasury.listEntries(),
        reconciliation: this.treasury.reconcile(),
      },
      budgets: this.budgets.list(),
      merchantContracts: this.merchants.list(),
      settlements: options.compact
        ? this.settlements.list().slice(-limit)
        : this.settlements.list(),
      liquidity: this.liquidity.forecast({
        expectedRevenue: 0,
        expectedExpenses: 0,
      }),
      billingPeriod: period,
      economicEvents: this.economicImpacts.list(),
    };
  }

  getForensicsData(options: ApplicationDataOptions = {}) {
    const limit = boundedPageSize(options.pageSize);
    const eventQuery = this.eventQueries.query({
      source: "security",
      pageSize: limit,
    });
    return {
      cases: this.options.security.forensics.listCases(),
      events: options.compact
        ? eventQuery.events
        : this.options.security.soc.listEvents(),
      incidents: options.compact
        ? this.options.security.incidents.list().slice(-limit)
        : this.options.security.incidents.list(),
      eventQuery,
    };
  }

  getOperationsData() {
    return {
      operations: this.operations.refresh(),
      sandboxPayments: this.paymentSandbox.list(),
      jobs: this.jobs.list(),
      virtualAssets: this.assets.list(),
      rewards: this.rewards.list(),
      bounties: {
        bounties: this.bounties.listBounties(),
        reports: this.bounties.listReports(),
      },
      expertScenarios: {
        definitions: this.expertScenarios.definitions(),
        instances: this.expertScenarios.list(),
      },
    };
  }

  startExpertScenario(input: {
    scenarioId: ExpertScenarioId;
    playerIdentityId: string;
    operationId: string;
  }) {
    this.capabilities.require(input.playerIdentityId, "operations:create");
    const operation = this.operations
      .list()
      .find((candidate) => candidate.operationId === input.operationId);
    if (!operation || operation.playerIdentityId !== input.playerIdentityId)
      throw new Error("Operation is not owned by the player");
    return this.expertScenarios.start(input);
  }

  observeExpertScenario(
    instanceId: string,
    playerIdentityId: string,
    evidenceId: string,
  ) {
    const instance = this.expertScenarios.get(instanceId);
    if (!instance || instance.playerIdentityId !== playerIdentityId)
      throw new Error("Scenario is not owned by the player");
    this.capabilities.require(playerIdentityId, "events:read");
    return this.expertScenarios.observe(instanceId, evidenceId);
  }

  analyzeExpertScenario(
    instanceId: string,
    playerIdentityId: string,
    findingId: string,
  ) {
    const instance = this.expertScenarios.get(instanceId);
    if (!instance || instance.playerIdentityId !== playerIdentityId)
      throw new Error("Scenario is not owned by the player");
    this.capabilities.require(playerIdentityId, "events:read");
    return this.expertScenarios.analyze(instanceId, findingId);
  }

  completeExpertScenario(instanceId: string, playerIdentityId: string) {
    const instance = this.expertScenarios.get(instanceId);
    if (!instance || instance.playerIdentityId !== playerIdentityId)
      throw new Error("Scenario is not owned by the player");
    this.capabilities.require(playerIdentityId, "operations:create");
    return this.expertScenarios.complete(instanceId);
  }

  runDailyOperations() {
    this.syncFromMesh();
    this.maintenance.refresh();
    this.operations.refresh();
    const jobRun = this.jobScheduler.runDue(this, this.now());
    const period = this.billingPeriods.ensureCurrent();
    for (const alert of this.options.security.soc
      .listAlerts()
      .filter((candidate) => candidate.status !== "closed")) {
      const amount =
        alert.severity === "critical"
          ? 250
          : alert.severity === "high"
            ? 100
            : 25;
      this.economicImpacts.record({
        type: "security_cost",
        sourceId: alert.alertId,
        amount,
        periodId: period.periodId,
        budgetId: `budget:${period.periodId}:security`,
      });
    }
    this.saveState();
    return {
      tickets: this.syncSecurityTickets(),
      serviceCount: this.registry.listServices().length,
      operations: this.operations.list().length,
      dueJobs: jobRun.processed,
      completedJobs: jobRun.completed,
      failedJobs: jobRun.failed,
      economy: this.liquidity.forecast({
        expectedRevenue: 0,
        expectedExpenses: 0,
      }),
    };
  }

  runEventJobs(eventType: string) {
    return this.jobScheduler.triggerEvent(this, eventType, this.now());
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
    return this.jobs.listByOwner(identityId);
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

function boundedPageSize(value?: number): number {
  return Math.min(50, Math.max(1, Math.floor(value ?? 25)));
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
