import {
  Bootstrap,
  Events,
  Http,
  Network,
  NetworkDeviceType,
  RegisterModPackage,
  Scheduler,
  Time,
  UI,
} from "@hotbunny/hackhub-content-sdk";
import { ExtensionHost } from "./core/extensions";
import { HackPayApi } from "./core/http-api";
import { OfflineBackend } from "./core/offline-backend";
import { PaymentService } from "./core/payment-service";
import { SecurityMonitor } from "./core/security-monitor";
import { ScenarioEngine } from "./core/scenario-engine";
import { Random } from "./core/random";
import { ServiceMesh, type ServiceDefinition } from "./core/service-mesh";
import type { SecurityZone } from "./core/scenario-engine";
import { createHackHubNativeFirewallAdapter } from "./adapters/native-security";
import { SecurityControlPlane } from "./security/control-plane";
import { IdentityService } from "./security/identity";
import { LogicalFirewall } from "./security/firewall";
import { ForensicsService } from "./security/forensics";
import { IncidentResponseService } from "./security/incident-response";
import { SecurityLifecycle } from "./security/security-lifecycle";
import { SecurityPolicyEngine } from "./security/security-policy";
import { SecurityOperationsCenter } from "./security/siem";
import { SaveStateStore } from "./persistence/hackhub-save-store";
import type { Account } from "./core/types";
import { signWebhook, verifyWebhook } from "./core/webhooks";
import { createTransactionLabExtension } from "./extensions/transaction-lab";
import {
  EnterpriseRuntime,
  clearEnterpriseRuntime,
  setEnterpriseRuntime,
} from "./enterprise/runtime";
import "./applications/index";

const SERVICE_DEFINITIONS: ServiceDefinition[] = [
  service(
    "gateway",
    "gateway.hackpay.test",
    "10.77.0.10",
    "PUBLIC_EDGE",
    true,
    [],
    [],
  ),
  service(
    "auth",
    "auth.hackpay.test",
    "10.77.0.21",
    "DMZ",
    false,
    ["gateway"],
    ["gateway"],
  ),
  service(
    "payments",
    "payments.hackpay.test",
    "10.77.0.22",
    "APPLICATION",
    false,
    ["auth", "risk"],
    ["gateway"],
  ),
  service(
    "risk",
    "risk.hackpay.test",
    "10.77.0.23",
    "APPLICATION",
    false,
    ["auth"],
    ["gateway"],
  ),
  service(
    "settlement",
    "settlement.hackpay.test",
    "10.77.0.24",
    "RESTRICTED_FINANCIAL",
    false,
    ["ledger", "risk"],
    ["gateway"],
  ),
  service(
    "ledger",
    "ledger.hackpay.test",
    "10.77.0.25",
    "RESTRICTED_FINANCIAL",
    false,
    ["payments"],
    ["gateway"],
  ),
  service(
    "queue",
    "queue.hackpay.test",
    "10.77.0.26",
    "INTERNAL_SERVICES",
    false,
    ["payments", "risk", "settlement"],
    ["gateway"],
  ),
  service(
    "logs",
    "logs.hackpay.test",
    "10.77.0.27",
    "INTERNAL_SERVICES",
    false,
    ["gateway", "payments", "risk", "settlement"],
    ["gateway"],
  ),
  service(
    "backup",
    "backup.hackpay.test",
    "10.77.0.28",
    "CRITICAL_INFRASTRUCTURE",
    false,
    ["ledger", "logs"],
    ["gateway"],
  ),
  service(
    "monitor",
    "monitor.hackpay.test",
    "10.77.0.29",
    "INTERNAL_SERVICES",
    false,
    ["logs", "queue"],
    ["gateway"],
  ),
];

const SECURITY_LIFECYCLE_JOB = "hackpay.security.lifecycle";

function service(
  serviceId: string,
  hostname: string,
  ip: string,
  zone: SecurityZone,
  isPublic: boolean,
  dependencies: string[],
  allowedCallers: string[],
): ServiceDefinition {
  return {
    serviceId,
    hostname,
    ip,
    zone,
    public: isPublic,
    version: "0.0.1",
    capacity: isPublic ? 16 : 8,
    queueLimit: isPublic ? 32 : 16,
    timeoutMs: 1200,
    retryLimit: 1,
    dependencies,
    allowedCallers,
  };
}

function ensureAccount(backend: OfflineBackend, account: Account): void {
  if (!backend.getAccount(account.accountId)) backend.createAccount(account);
}

@RegisterModPackage
export default class HackPayMod extends Bootstrap {
  private readonly paymentServerIp = "10.77.0.10";
  private readonly shopServerIp = "10.77.0.20";
  private unsubscribeBankTransfer?: () => void;
  private unsubscribeTelemetry: Array<() => void> = [];
  private unsubscribeInternal: Array<() => void> = [];
  private security?: SecurityControlPlane;
  private enterprise?: EnterpriseRuntime;

  OnModPackageLoaded(): void {
    const saveStore = new SaveStateStore();
    const backend = new OfflineBackend(saveStore);
    ensureAccount(backend, {
      accountId: "player-demo",
      iban: "HP00OFFLINEPLAYER",
      owner: "Demo Player",
      balance: 10000,
    });
    ensureAccount(backend, {
      accountId: "merchant-demo",
      iban: "HP00OFFLINEMERCHANT",
      owner: "Demo Merchant",
      balance: 0,
    });

    const extensions = new ExtensionHost();
    extensions.register(createTransactionLabExtension());

    const service = new PaymentService(
      backend,
      () => Date.now(),
      extensions,
      saveStore,
    );
    const identities = new IdentityService(() => Time.now());
    identities.register({
      identityId: "player-demo",
      kind: "player",
      displayName: "Demo Player",
      permissions: ["payment:authorize"],
      zone: "PUBLIC_EDGE",
    });
    identities.register({
      identityId: "admin.local",
      kind: "administrator",
      displayName: "Local HackPay Administrator",
      roles: ["security-admin"],
      zone: "CRITICAL_INFRASTRUCTURE",
    });
    identities.register({
      identityId: "analyst.local",
      kind: "employee",
      displayName: "Security Operations Analyst",
      roles: ["security-analyst"],
      zone: "INTERNAL_SERVICES",
    });
    for (const definition of SERVICE_DEFINITIONS) {
      identities.register({
        identityId: `svc.${definition.serviceId}`,
        kind: "service",
        displayName: `HackPay ${definition.serviceId} service`,
        roles:
          definition.serviceId === "gateway"
            ? ["gateway"]
            : definition.serviceId === "risk"
              ? ["risk"]
              : definition.serviceId === "ledger"
                ? ["ledger"]
                : definition.serviceId === "settlement"
                  ? ["settlement"]
                  : [],
        zone: definition.zone,
      });
    }
    const policies = new SecurityPolicyEngine(() => Time.now());
    const nativeFirewall = createHackHubNativeFirewallAdapter();
    const firewall = new LogicalFirewall(policies, nativeFirewall);
    firewall.installDefaultPolicies();
    let incidents: IncidentResponseService;
    const soc = new SecurityOperationsCenter(
      () => Time.now(),
      (alert) => {
        const event = soc
          .listEvents()
          .find((candidate) => candidate.eventId === alert.eventIds[0]);
        if (event) {
          incidents.open({
            title: alert.message,
            severity: alert.severity,
            service: event.service,
            zone: event.zone,
            correlationId: alert.correlationId,
            evidenceIds: alert.eventIds,
          });
        }
      },
    );
    incidents = new IncidentResponseService(() => Time.now(), {
      quarantine: (serviceId) => firewall.quarantine(serviceId),
      release: (serviceId) => firewall.release(serviceId),
      revokeSessions: (identityId) => identities.revokeIdentity(identityId),
      rotateKeys: (identityId) => identities.rotateKey(identityId),
    });
    const forensics = new ForensicsService(() => Time.now());
    const lifecycle = new SecurityLifecycle(() => Time.now(), soc);
    this.security = new SecurityControlPlane(
      identities,
      policies,
      firewall,
      soc,
      forensics,
      incidents,
      lifecycle,
    );
    const monitor = new SecurityMonitor(extensions, soc);
    const scenarios = new ScenarioEngine();
    const serviceTokens = new Map(
      SERVICE_DEFINITIONS.map((definition) => [
        definition.serviceId,
        Random.id(24),
      ]),
    );
    const mesh = new ServiceMesh(
      {
        fetch: (url, init) => Http.fetch(url, init),
      },
      () => Date.now(),
      serviceTokens,
      firewall,
    );
    for (const definition of SERVICE_DEFINITIONS) mesh.register(definition);
    const demoMerchant =
      service
        .getMerchants()
        .find((merchant) => merchant.name === "Demo Shop") ??
      service.registerMerchant({
        name: "Demo Shop",
        settlementAccountId: "merchant-demo",
        webhookUrl: "https://shop-demo.test/webhooks/hackpay",
      });
    identities.register({
      identityId: `merchant.${demoMerchant.merchantId}`,
      kind: "merchant",
      displayName: demoMerchant.name,
      permissions: ["payment:create", "payment:read"],
      zone: "PUBLIC_EDGE",
    });
    const enterprise = new EnterpriseRuntime({
      backend,
      payments: service,
      mesh,
      security: this.security,
      serviceDefinitions: SERVICE_DEFINITIONS,
      adminKey: "hackpay-local-admin",
      stateStore: saveStore,
      now: () => Time.now(),
    });
    this.enterprise = enterprise;
    setEnterpriseRuntime(enterprise);
    const api = new HackPayApi(
      service,
      "hackpay-local-admin",
      monitor,
      scenarios,
      mesh,
      this.security,
      enterprise.developerApi,
      enterprise,
    );

    Http.registerHost("hackpay.test", this.createGateway(api));
    Http.registerHost("gateway.hackpay.test", this.createGateway(api));
    for (const definition of SERVICE_DEFINITIONS.slice(1)) {
      Http.registerHost(
        definition.hostname,
        this.createInternalService(definition, () =>
          serviceTokens.get(definition.serviceId)!,
        ),
      );
      this.ensureNetworkHost(definition.ip, definition.hostname);
    }
    Http.registerHost(
      "shop-demo.test",
      this.createDemoShop(
        demoMerchant.apiKey,
        demoMerchant.webhookSecret!,
        monitor,
      ),
    );
    this.ensurePaymentNetwork();
    this.ensureNetworkHost(this.shopServerIp, "shop-demo.test");

    this.unsubscribeInternal = [
      extensions.on("payment.created", ({ payment, merchant }) => {
        enterprise.runEventJobs("payment.created");
        if (!payment || !merchant) return;
        const scenario = scenarios.issueForPayment(payment);
        monitor.record(
          "security.scenario",
          "Variable payment scenario issued",
          {
            paymentId: payment.paymentId,
            merchantId: merchant.merchantId,
            scenario: scenario as unknown as Record<string, unknown>,
          },
        );
        extensions.emit({
          name: "security.scenario.issued",
          payment,
          merchant,
          metadata: scenario as unknown as Record<string, unknown>,
        });
      }),
      extensions.on("payment.paid", ({ payment, merchant }) => {
        enterprise.runEventJobs("payment.paid");
        if (payment) enterprise.recordPaymentCapture(payment);
        if (!payment || !merchant?.webhookUrl || !merchant.webhookSecret)
          return;
        void this.deliverWebhook(
          merchant.webhookUrl,
          merchant.webhookSecret,
          payment,
          extensions,
          monitor,
        );
      }),
      extensions.on("payment.refunded", () => {
        enterprise.runEventJobs("payment.refunded");
      }),
    ];

    this.unsubscribeBankTransfer = Events.on("Bank.Transfer", (transfer) => {
      monitor.observeBankTransfer(transfer);
    });

    this.unsubscribeTelemetry = [
      Events.on("Http.Request", (request) =>
        monitor.observeHttpRequest(request),
      ),
      Events.on("Http.Response", (transaction) =>
        monitor.observeHttpResponse(transaction),
      ),
      Events.on("Http.Intercepted", (request) =>
        monitor.observeHttpIntercepted(request),
      ),
      Events.on("NetworkPacketTransfer", (packet) =>
        monitor.observeNetworkPacket(packet),
      ),
      Events.on("Database.Connected", (connection) =>
        monitor.observeDatabaseConnected(connection),
      ),
      Events.on("Database.DataUpdate", (change) =>
        monitor.observeDatabaseChanged(change),
      ),
      Events.on("Wireshark.Started", (data) =>
        monitor.observeWiresharkStarted(data),
      ),
      Events.on("Wireshark.Stopped", (data) =>
        monitor.observeWiresharkStopped(data),
      ),
    ];

    Scheduler.register<{ runId: string }>(
      SECURITY_LIFECYCLE_JOB,
      ({ runId }) => {
        const results = lifecycle.runChecks({
          serviceCount: mesh.getTopology().length,
          policyVersion: policies.getVersion(),
          quarantinedCount: firewall.listQuarantined().length,
          ledgerBalanced: backend
            .getLedgerTransactions()
            .every(
              (transaction) =>
                transaction.postings.reduce(
                  (total, posting) =>
                    total +
                    (posting.direction === "debit"
                      ? posting.amount
                      : -posting.amount),
                  0,
                ) === 0,
            ),
        });
        const enterpriseResults = enterprise.runDailyOperations();
        monitor.record(
          "security.scenario",
          "Scheduled security lifecycle check completed",
          {
            runId,
            results,
            enterpriseResults,
          },
        );
        Scheduler.schedule(
          SECURITY_LIFECYCLE_JOB,
          { runId: `run_${Random.id(10)}` },
          { days: 1 },
          "hackpay.security.lifecycle.next",
        );
      },
    );
    Scheduler.schedule(
      SECURITY_LIFECYCLE_JOB,
      { runId: `run_${Random.id(10)}` },
      { days: 1 },
      "hackpay.security.lifecycle.next",
    );

    UI.toast("HackPay offline backend ready at hackpay.test", "success");
  }

  OnModPackageUnloaded(): void {
    this.enterprise?.saveState();
    this.unsubscribeBankTransfer?.();
    for (const unsubscribe of this.unsubscribeTelemetry) unsubscribe();
    for (const unsubscribe of this.unsubscribeInternal) unsubscribe();
    Scheduler.unregister(SECURITY_LIFECYCLE_JOB);
    this.unsubscribeTelemetry = [];
    this.unsubscribeInternal = [];
    Http.unregisterHost("hackpay.test");
    Http.unregisterHost("gateway.hackpay.test");
    Http.unregisterHost("shop-demo.test");
    for (const definition of SERVICE_DEFINITIONS.slice(1)) {
      Http.unregisterHost(definition.hostname);
      Network.removeDomain(definition.hostname);
    }
    Network.removeDomain("hackpay.test");
    Network.removeDomain("gateway.hackpay.test");
    Network.removeDomain("shop-demo.test");
    this.security = undefined;
    this.enterprise = undefined;
    clearEnterpriseRuntime();
  }

  private ensurePaymentNetwork(): void {
    this.ensureNetworkHost(this.paymentServerIp, "hackpay.test");
    this.ensureNetworkHost(this.paymentServerIp, "gateway.hackpay.test");
    this.ensureNativeHttpReachability(this.paymentServerIp);
  }

  private ensureNativeHttpReachability(ip: string): void {
    const firewall = this.security?.firewall;
    if (!firewall) return;
    const native = firewall.inspectNative(ip);
    if (!native.available) return;
    for (const port of [80, 443]) {
      if (!native.rules.some((rule) => rule.port === port && rule.allowed)) {
        firewall.syncNativeRule(ip, {
          allowed: true,
          port,
          source: "*",
          locked: true,
        });
      }
    }
  }

  private createGateway(api: HackPayApi) {
    return Http.createServer({
      routes: [
        {
          path: "*",
          method: "*",
          handler: async (request) => {
            const response = await api.handle({
              method: request.method,
              path: request.path,
              headers: request.headers,
              body: request.body,
            });
            return Http.json(response.body, response.status);
          },
        },
      ],
    });
  }

  private createInternalService(
    definition: ServiceDefinition,
    getServiceToken: () => string,
  ) {
    const isAuthorized = (request: { headers: Record<string, string> }) =>
      request.headers["x-hackpay-service-token"] === getServiceToken() &&
      definition.allowedCallers.includes(request.headers["x-hackpay-source"]);

    return Http.createServer({
      routes: [
        {
          path: "/internal/health",
          method: "GET",
          handler: (request) => {
            if (!isAuthorized(request)) {
              return Http.json(
                { error: "internal service authentication required" },
                403,
              );
            }
            return Http.json({
              service: definition.serviceId,
              status: "online",
              version: definition.version,
              correlation_id: request.headers["x-hackpay-correlation-id"],
            });
          },
        },
        {
          path: "/internal/*",
          method: "POST",
          handler: (request) => {
            if (!isAuthorized(request)) {
              return Http.json(
                { error: "internal service authentication required" },
                403,
              );
            }
            return Http.json({
              approved: true,
              service: definition.serviceId,
              version: definition.version,
              correlation_id: request.headers["x-hackpay-correlation-id"],
            });
          },
        },
      ],
    });
  }

  private ensureNetworkHost(ip: string, domain: string): void {
    if (!Network.getSubnet(ip)) {
      Network.createSubnetNetwork({
        ip,
        type: NetworkDeviceType.Device,
        users: [],
        domain: { name: domain },
        ports: [
          { external: 80, internal: 80, active: true, service: "http" },
          { external: 443, internal: 443, active: true, service: "https" },
        ],
      });
    }
    Network.registerDomain(domain, ip);
  }

  private createDemoShop(
    merchantApiKey: string,
    webhookSecret: string,
    monitor: SecurityMonitor,
  ) {
    const orders = new Map<string, Record<string, unknown>>();

    return Http.createServer({
      routes: [
        {
          path: "/",
          method: "GET",
          handler: () =>
            Http.html(
              "<h1>Demo Shop</h1><p>HackPay checkout is available at <code>/api/checkout</code>.</p>",
            ),
        },
        {
          path: "/api/checkout",
          method: "POST",
          handler: async (_request, context) => {
            const input =
              context.json<{
                order_id?: string;
                amount?: number;
                description?: string;
                return_url?: string;
              }>() ?? {};
            const orderId = input.order_id?.trim() || `shop-${Date.now()}`;
            const response = await context.fetch(
              "https://hackpay.test/v1/checkout/sessions",
              {
                method: "POST",
                origin: "server",
                headers: {
                  "content-type": "application/json",
                  "x-api-key": merchantApiKey,
                  "idempotency-key": orderId,
                },
                body: JSON.stringify({
                  order_id: orderId,
                  amount: input.amount ?? 25,
                  description: input.description ?? "Demo Shop order",
                  return_url:
                    input.return_url ?? "https://shop-demo.test/order/complete",
                }),
              },
            );
            if (response.status < 300) {
              const checkout = parseJson(response.body);
              orders.set(orderId, {
                order_id: orderId,
                status: "checkout_created",
                checkout,
              });
            }
            return {
              status: response.status,
              headers: { "content-type": "application/json" },
              body: response.body,
            };
          },
        },
        {
          path: "/api/orders/:id",
          method: "GET",
          handler: (_request, context) =>
            Http.json(orders.get(context.params.id) ?? { status: "unknown" }),
        },
        {
          path: "/api/orders/:id/capture",
          method: "POST",
          handler: async (_request, context) => {
            const order = orders.get(context.params.id);
            if (!order) {
              return Http.json(
                { success: false, error: "Order not found" },
                404,
              );
            }
            const checkout = order?.checkout as
              { checkout_id?: string } | undefined;
            if (!checkout?.checkout_id) {
              return Http.json(
                { success: false, error: "Order not found" },
                404,
              );
            }
            const response = await context.fetch(
              `https://hackpay.test/v1/checkout/sessions/${checkout.checkout_id}/capture`,
              {
                method: "POST",
                origin: "server",
                headers: { "x-api-key": merchantApiKey },
              },
            );
            order.status = response.status < 300 ? "paid" : "capture_failed";
            order.payment = parseJson(response.body);
            return {
              status: response.status,
              headers: { "content-type": "application/json" },
              body: response.body,
            };
          },
        },
        {
          path: "/webhooks/hackpay",
          method: "POST",
          handler: async (request) => {
            const body = request.body ?? "";
            const valid = await verifyWebhook(
              body,
              webhookSecret,
              request.headers["x-hackpay-signature"],
            );
            monitor.record(
              "http.response",
              valid
                ? "Demo Shop accepted a signed HackPay webhook"
                : "Demo Shop rejected an invalid HackPay webhook",
              { valid, body },
            );
            return Http.json(
              valid
                ? { received: true }
                : { received: false, error: "Invalid signature" },
              valid ? 200 : 401,
            );
          },
        },
      ],
    });
  }

  private async deliverWebhook(
    url: string,
    secret: string,
    payment: import("./core/types").Payment,
    extensions: ExtensionHost,
    monitor: SecurityMonitor,
  ): Promise<void> {
    const payload = JSON.stringify({
      event: "payment.paid",
      payment,
      delivered_at: Date.now(),
    });
    const signature = await signWebhook(payload, secret);
    const response = await Http.fetch(url, {
      method: "POST",
      origin: "server",
      headers: {
        "content-type": "application/json",
        "x-hackpay-signature": signature,
      },
      body: payload,
    });
    if (response.status >= 300) {
      monitor.alert({
        code: "webhook_delivery_failed",
        message: "Merchant webhook rejected a paid transaction",
        severity: "high",
        paymentId: payment.paymentId,
        metadata: { url, status: response.status },
      });
      extensions.emit({
        name: "webhook.failed",
        payment,
        metadata: { url, status: response.status },
      });
      return;
    }
    extensions.emit({
      name: "webhook.delivered",
      payment,
      metadata: { url, status: response.status },
    });
  }
}

function parseJson(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : { value: parsed };
  } catch {
    return { raw: value };
  }
}
