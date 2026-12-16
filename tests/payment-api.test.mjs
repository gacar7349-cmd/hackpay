import test from "node:test";
import assert from "node:assert/strict";
import {
  ExtensionHost,
  defineHackPayExtension,
} from "../dist-test/core/extensions.js";
import { HackPayApi } from "../dist-test/core/http-api.js";
import { OfflineBackend } from "../dist-test/core/offline-backend.js";
import { PaymentService } from "../dist-test/core/payment-service.js";
import { SecurityMonitor } from "../dist-test/core/security-monitor.js";
import { ScenarioEngine } from "../dist-test/core/scenario-engine.js";
import {
  ServiceMesh,
  ServiceUnavailableError,
} from "../dist-test/core/service-mesh.js";
import { ForensicsService } from "../dist-test/security/forensics.js";
import { IdentityService } from "../dist-test/security/identity.js";
import { IncidentResponseService } from "../dist-test/security/incident-response.js";
import { LogicalFirewall } from "../dist-test/security/firewall.js";
import { SecurityControlPlane } from "../dist-test/security/control-plane.js";
import { SecurityLifecycle } from "../dist-test/security/security-lifecycle.js";
import { SecurityOperationsCenter } from "../dist-test/security/siem.js";
import { SecurityPolicyEngine } from "../dist-test/security/security-policy.js";
import { EnterpriseRuntime } from "../dist-test/enterprise/runtime.js";
import { OperationService } from "../dist-test/gameplay/operations.js";
import { PaymentSandboxService } from "../dist-test/gameplay/payment-sandbox.js";
import { EnterpriseRegistry } from "../dist-test/enterprise/company.js";
import { OperationStore } from "../dist-test/gameplay/operation-store.js";
import {
  VirtualAssetRegistry,
  dependencyClosure,
} from "../dist-test/gameplay/virtual-assets.js";
import { GameplayRewardLedger } from "../dist-test/gameplay/rewards.js";
import { VirtualJobManager } from "../dist-test/player-tools/job-manager.js";
import { PlayerJobScheduler } from "../dist-test/player-tools/job-scheduler.js";
import { PlayerJobHandlerRegistry } from "../dist-test/player-tools/job-handlers.js";
import { EventQueryEngine } from "../dist-test/observability/event-query.js";
import { MemoryStateStore } from "../dist-test/persistence/state-store.js";
import { EnterpriseTreasury } from "../dist-test/economy/treasury.js";
import { BudgetService } from "../dist-test/economy/budgets.js";
import { FeeEngine } from "../dist-test/economy/fee-engine.js";
import { MerchantEconomyService } from "../dist-test/economy/merchant-economy.js";
import { SettlementEngine } from "../dist-test/economy/settlement.js";
import { EconomicImpactService } from "../dist-test/economy/economic-events.js";
import { BountyPlatform } from "../dist-test/economy/bounty-platform.js";
import { MockOnlineFinanceTransport } from "../dist-test/online/mock-online-backend.js";
import { IntegrationModeController } from "../dist-test/online/authoritative-contract.js";
import {
  AsyncCreatorTransportClient,
  UnknownAuthoritativeResultError,
} from "../dist-test/online/async-transport.js";
import { EventInbox } from "../dist-test/online/event-contract.js";
import { SchedulerOwnershipService } from "../dist-test/online/scheduler-ownership.js";
import { VersionedWorldState } from "../dist-test/online/world-state.js";
import { ExpertScenarioService } from "../dist-test/gameplay/expert-scenarios.js";

const ENTERPRISE_SERVICES = [
  {
    serviceId: "gateway",
    hostname: "gateway.hackpay.test",
    ip: "10.99.0.1",
    zone: "DMZ",
    public: true,
    version: "0.0.1",
    capacity: 4,
    queueLimit: 2,
    timeoutMs: 20,
    retryLimit: 1,
    dependencies: ["auth", "payments"],
    allowedCallers: [],
  },
  {
    serviceId: "auth",
    hostname: "auth.hackpay.test",
    ip: "10.99.0.2",
    zone: "APPLICATION",
    public: false,
    version: "0.0.1",
    capacity: 2,
    queueLimit: 1,
    timeoutMs: 20,
    retryLimit: 1,
    dependencies: [],
    allowedCallers: ["gateway"],
  },
];

function securitySetup(now = () => 1700000000000) {
  const identities = new IdentityService(now);
  const policies = new SecurityPolicyEngine(now);
  const firewall = new LogicalFirewall(policies);
  const soc = new SecurityOperationsCenter(now);
  const forensics = new ForensicsService(now);
  const incidents = new IncidentResponseService(now);
  const lifecycle = new SecurityLifecycle(now, soc);
  return new SecurityControlPlane(
    identities,
    policies,
    firewall,
    soc,
    forensics,
    incidents,
    lifecycle,
  );
}

function setup() {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "buyer",
    iban: "HPBUYER",
    owner: "Buyer",
    balance: 1000,
  });
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const service = new PaymentService(backend, () => 1700000000000);
  const api = new HackPayApi(service, "admin-test");
  return { backend, service, api };
}

async function request(api, method, path, body, headers = {}) {
  return api.handle({
    method,
    path,
    body: body && JSON.stringify(body),
    headers,
  });
}

test("merchant creation and idempotent payment creation", async () => {
  const { api } = setup();
  const merchantResponse = await request(
    api,
    "POST",
    "/v1/merchants",
    { name: "Demo Shop", settlement_account_id: "merchant" },
    { "x-admin-key": "admin-test" },
  );
  assert.equal(merchantResponse.status, 201);
  const merchant = merchantResponse.body.merchant;

  const headers = {
    "x-api-key": merchant.api_key,
    "idempotency-key": "order-1",
  };
  const first = await request(
    api,
    "POST",
    "/v1/payments",
    {
      order_id: "order-1",
      amount: 125,
      description: "VPN subscription",
    },
    headers,
  );
  const second = await request(
    api,
    "POST",
    "/v1/payments",
    {
      order_id: "order-1",
      amount: 125,
      description: "VPN subscription",
    },
    headers,
  );

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.equal(first.body.payment.paymentId, second.body.payment.paymentId);

  const conflict = await request(
    api,
    "POST",
    "/v1/payments",
    {
      order_id: "order-1",
      amount: 126,
      description: "VPN subscription",
    },
    headers,
  );
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error.code, "idempotency_conflict");
});

test("payment capture moves money and refund reverses it", async () => {
  const { api, backend, service } = setup();
  const merchantResponse = await request(
    api,
    "POST",
    "/v1/merchants",
    { name: "Demo Shop", settlement_account_id: "merchant" },
    { "x-admin-key": "admin-test" },
  );
  const merchant = merchantResponse.body.merchant;
  const auth = { "x-api-key": merchant.api_key };
  const created = await request(
    api,
    "POST",
    "/v1/payments",
    {
      order_id: "order-2",
      amount: 200,
      description: "Security audit",
    },
    auth,
  );
  const paymentId = created.body.payment.paymentId;

  await request(
    api,
    "POST",
    `/v1/payments/${paymentId}/confirm`,
    { buyer_account_id: "buyer" },
    auth,
  );
  const captured = await request(
    api,
    "POST",
    `/v1/payments/${paymentId}/capture`,
    {},
    auth,
  );
  assert.equal(captured.body.payment.status, "paid");
  assert.equal(service.getInternalState(paymentId), "SETTLED");
  assert.equal(backend.getAccount("buyer").balance, 800);
  assert.equal(backend.getAccount("merchant").balance, 200);

  const refunded = await request(
    api,
    "POST",
    `/v1/payments/${paymentId}/refund`,
    {},
    auth,
  );
  assert.equal(refunded.body.payment.status, "refunded");
  assert.equal(service.getInternalState(paymentId), "REFUNDED");
  assert.equal(backend.getAccount("buyer").balance, 1000);
  assert.equal(backend.getAccount("merchant").balance, 0);
  const ledger = backend.getLedgerTransactions();
  assert.equal(ledger.length, 2);
  for (const transaction of ledger) {
    const debits = transaction.postings
      .filter((posting) => posting.direction === "debit")
      .reduce((total, posting) => total + posting.amount, 0);
    const credits = transaction.postings
      .filter((posting) => posting.direction === "credit")
      .reduce((total, posting) => total + posting.amount, 0);
    assert.equal(debits, credits);
  }
});

test("shop checkout session authorizes and captures through separate steps", async () => {
  const { api, backend } = setup();
  const merchantResponse = await request(
    api,
    "POST",
    "/v1/merchants",
    {
      name: "Web Shop",
      settlement_account_id: "merchant",
      webhook_url: "https://shop.test/webhooks/hackpay",
    },
    { "x-admin-key": "admin-test" },
  );
  const merchant = merchantResponse.body.merchant;
  const created = await request(
    api,
    "POST",
    "/v1/checkout/sessions",
    {
      order_id: "web-order-1",
      amount: 75,
      description: "Casino subscription",
      return_url: "https://shop.test/complete",
    },
    {
      "x-api-key": merchant.api_key,
      "idempotency-key": "web-order-1",
    },
  );

  assert.equal(created.status, 201);
  const checkout = created.body.checkout;
  const publicView = await request(
    api,
    "GET",
    `/v1/checkout/sessions/${checkout.checkout_id}?checkout_token=${checkout.checkout_token}`,
  );
  assert.equal(publicView.body.checkout.status, "open");

  const authorized = await request(
    api,
    "POST",
    `/v1/checkout/sessions/${checkout.checkout_id}/confirm`,
    { buyer_account_id: "buyer" },
    { "x-checkout-token": checkout.checkout_token },
  );
  assert.equal(authorized.body.checkout.status, "authorized");

  const captured = await request(
    api,
    "POST",
    `/v1/checkout/sessions/${checkout.checkout_id}/capture`,
    {},
    { "x-api-key": merchant.api_key },
  );
  assert.equal(captured.body.payment.status, "paid");
  assert.equal(backend.getAccount("buyer").balance, 925);
  assert.equal(backend.getAccount("merchant").balance, 75);
});

test("unauthorized requests are rejected", async () => {
  const { api } = setup();
  const response = await request(api, "POST", "/v1/payments", {
    order_id: "order-3",
    amount: 1,
    description: "No access",
  });
  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, "unauthorized");
});

test("a merchant cannot access another merchant's payment", async () => {
  const { api } = setup();
  const first = await request(
    api,
    "POST",
    "/v1/merchants",
    { name: "Shop A", settlement_account_id: "merchant" },
    { "x-admin-key": "admin-test" },
  );
  const second = await request(
    api,
    "POST",
    "/v1/merchants",
    { name: "Shop B", settlement_account_id: "merchant" },
    { "x-admin-key": "admin-test" },
  );
  const created = await request(
    api,
    "POST",
    "/v1/payments",
    {
      order_id: "private-order",
      amount: 10,
      description: "Private",
    },
    { "x-api-key": first.body.merchant.api_key },
  );

  const response = await request(
    api,
    "GET",
    `/v1/payments/${created.body.payment.paymentId}`,
    undefined,
    { "x-api-key": second.body.merchant.api_key },
  );
  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, "forbidden");
});

test("extensions can reroute a capture without changing the API", async () => {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "buyer",
    iban: "HPBUYER",
    owner: "Buyer",
    balance: 500,
  });
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  backend.createAccount({
    accountId: "escrow",
    iban: "HPESCROW",
    owner: "Escrow",
    balance: 0,
  });

  const extensions = new ExtensionHost();
  extensions.register(
    defineHackPayExtension("reroute-lab", (context) => {
      context.registerCaptureRule(() => ({
        settlementAccountId: "escrow",
      }));
    }),
  );

  const service = new PaymentService(backend, () => 1700000000000, extensions);
  const api = new HackPayApi(service, "admin-test");
  const merchantResponse = await request(
    api,
    "POST",
    "/v1/merchants",
    { name: "Demo Shop", settlement_account_id: "merchant" },
    { "x-admin-key": "admin-test" },
  );
  const auth = { "x-api-key": merchantResponse.body.merchant.api_key };
  const created = await request(
    api,
    "POST",
    "/v1/payments",
    {
      order_id: "reroute-order",
      amount: 125,
      description: "Reroute test",
    },
    auth,
  );
  const id = created.body.payment.paymentId;

  await request(
    api,
    "POST",
    `/v1/payments/${id}/confirm`,
    { buyer_account_id: "buyer" },
    auth,
  );
  const captured = await request(
    api,
    "POST",
    `/v1/payments/${id}/capture`,
    {},
    auth,
  );

  assert.equal(captured.body.payment.status, "paid");
  assert.equal(captured.body.payment.settlementAccountId, "escrow");
  assert.equal(backend.getAccount("merchant").balance, 0);
  assert.equal(backend.getAccount("escrow").balance, 125);
});

test("security monitoring records intercepted traffic and exposes it to admins", async () => {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const service = new PaymentService(backend);
  const extensions = new ExtensionHost();
  const monitor = new SecurityMonitor(extensions);
  const api = new HackPayApi(service, "admin-test", monitor);

  monitor.observeHttpIntercepted({
    method: "POST",
    path: "/v1/payments/pay_demo/capture",
  });
  monitor.observeWiresharkStarted({ source: "payment-lab" });

  const status = await request(api, "GET", "/v1/monitor/status", undefined, {
    "x-admin-key": "admin-test",
  });
  const events = await request(api, "GET", "/v1/monitor/events", undefined, {
    "x-admin-key": "admin-test",
  });
  const alerts = await request(api, "GET", "/v1/monitor/alerts", undefined, {
    "x-admin-key": "admin-test",
  });

  assert.equal(status.body.monitor.eventCount, 2);
  assert.equal(events.body.events.length, 2);
  assert.equal(alerts.body.alerts.length, 1);
  assert.equal(alerts.body.alerts[0].code, "http_request_intercepted");
});

test("ordinary external observations do not create SIEM incidents or leak payloads", () => {
  const soc = new SecurityOperationsCenter(() => 1_700_000_000_000);
  const monitor = new SecurityMonitor(new ExtensionHost(), soc);

  monitor.observeHttpRequest({
    host: "hackkit.local",
    headers: { "x-api-key": "external-secret" },
    body: "external-body",
  });
  monitor.observeHttpRequest({ host: "api.hackhub.mod", path: "/health" });
  monitor.observeHttpRequest({ host: "api.hackhub.mod", path: "/search" });
  monitor.observeWiresharkStopped({ source: "player-wireshark" });

  assert.equal(soc.getStatus().openAlertCount, 0);
  assert.equal(
    JSON.stringify(monitor.getEvents()).includes("external-secret"),
    false,
  );
  assert.equal(
    JSON.stringify(monitor.getEvents()).includes("external-body"),
    false,
  );
});

test("repeated normal HackPay health traffic stays informational", () => {
  const soc = new SecurityOperationsCenter(() => 1_700_000_000_000);
  const monitor = new SecurityMonitor(new ExtensionHost(), soc);

  monitor.observeHttpRequest({ host: "hackpay.test", path: "/v1/health" });
  monitor.observeHttpRequest({ host: "hackpay.test", path: "/v1/health" });
  monitor.observeHttpRequest({ host: "hackpay.test", path: "/v1/health" });

  assert.equal(soc.getStatus().openAlertCount, 0);
  assert.equal(
    soc.listEvents().every((event) => event.status === "observed"),
    true,
  );
});

test("scenario engine varies the attack opportunity per payment", () => {
  const values = [0, 0.4, 0.8, 0.2];
  const engine = new ScenarioEngine(
    () => 1700000000000,
    () => values.shift() ?? 0,
  );
  const first = engine.issueForPayment({ paymentId: "pay_a" });
  const second = engine.issueForPayment({ paymentId: "pay_b" });

  assert.notEqual(first.kind, second.kind);
  assert.equal(engine.getAll().length, 2);

  const active = engine.addEvidence("pay_a", "observe_http_request");
  assert.equal(active.status, "active");
  assert.equal(active.stage, "analysis");
  const detected = engine.markDetected("pay_a", "request_integrity_mismatch");
  assert.equal(detected.status, "detected");
  assert.equal(engine.contain("pay_a").stage, "contained");
});

function registerMeshService(mesh, serviceId, allowedCallers = []) {
  mesh.register({
    serviceId,
    hostname: `${serviceId}.test`,
    ip: `10.99.0.${serviceId === "gateway" ? 1 : 2}`,
    zone: "APPLICATION",
    public: serviceId === "gateway",
    version: "0.0.1",
    capacity: 2,
    queueLimit: 1,
    timeoutMs: 20,
    retryLimit: 1,
    dependencies: [],
    allowedCallers,
  });
}

test("service mesh correlates native-style calls and enforces service identity", async () => {
  const calls = [];
  const mesh = new ServiceMesh(
    {
      fetch: async (url, init) => {
        calls.push({ url, init });
        return { status: 200, body: JSON.stringify({ approved: true }) };
      },
    },
    () => Date.now(),
    new Map([["auth", "auth-token"]]),
  );
  registerMeshService(mesh, "gateway");
  registerMeshService(mesh, "auth", ["gateway"]);

  const response = await mesh.request({
    source: "gateway",
    target: "auth",
    path: "/internal/check",
    payload: { operation: "payment.create" },
    correlationId: "corr_test_1",
  });
  assert.equal(response.status, 200);
  assert.equal(
    calls[0].init.headers["x-hackpay-correlation-id"],
    "corr_test_1",
  );
  assert.equal(calls[0].init.headers["x-hackpay-service-token"], "auth-token");
  assert.equal(calls[0].init.headers["x-hackpay-operation-id"], "corr_test_1");
  assert.equal(calls[0].init.headers["x-hackpay-attempt"], "1");
  assert.equal(mesh.getExchanges()[0].target, "auth");
  mesh.rotateServiceToken("auth");
  await mesh.request({
    source: "gateway",
    target: "auth",
    path: "/internal/check",
  });
  assert.notEqual(
    calls[1].init.headers["x-hackpay-service-token"],
    "auth-token",
  );
  await assert.rejects(
    () =>
      mesh.request({ source: "auth", target: "auth", path: "/internal/check" }),
    ServiceUnavailableError,
  );

  const deniedMesh = new ServiceMesh({
    fetch: async () => ({ status: 403, body: "denied" }),
  });
  registerMeshService(deniedMesh, "gateway");
  registerMeshService(deniedMesh, "auth", ["gateway"]);
  await assert.rejects(
    () =>
      deniedMesh.request({
        source: "gateway",
        target: "auth",
        path: "/internal/check",
      }),
    /returned 403/,
  );
});

test("service mesh retries server errors and reports timeouts", async () => {
  let attempts = 0;
  const attemptHeaders = [];
  const retryMesh = new ServiceMesh({
    fetch: async (_url, init) => {
      attempts += 1;
      attemptHeaders.push(init.headers["x-hackpay-attempt"]);
      return attempts === 1
        ? { status: 503, body: "busy" }
        : { status: 200, body: "ok" };
    },
  });
  registerMeshService(retryMesh, "gateway");
  registerMeshService(retryMesh, "risk", ["gateway"]);
  await retryMesh.request({
    source: "gateway",
    target: "risk",
    path: "/internal/risk",
  });
  assert.equal(attempts, 2);
  assert.deepEqual(attemptHeaders, ["1", "2"]);

  const timeoutMesh = new ServiceMesh({
    fetch: async () => new Promise(() => {}),
  });
  timeoutMesh.register({
    serviceId: "gateway",
    hostname: "gateway.test",
    ip: "10.99.1.1",
    zone: "APPLICATION",
    public: true,
    version: "0.0.1",
    capacity: 1,
    queueLimit: 0,
    timeoutMs: 5,
    retryLimit: 0,
    dependencies: [],
    allowedCallers: [],
  });
  timeoutMesh.register({
    serviceId: "risk",
    hostname: "risk.test",
    ip: "10.99.1.2",
    zone: "APPLICATION",
    public: false,
    version: "0.0.1",
    capacity: 1,
    queueLimit: 0,
    timeoutMs: 5,
    retryLimit: 0,
    dependencies: [],
    allowedCallers: ["gateway"],
  });
  await assert.rejects(
    () =>
      timeoutMesh.request({
        source: "gateway",
        target: "risk",
        path: "/internal/risk",
      }),
    /timed out/,
  );
});

test("service mesh enforces bounded capacity and maintenance states", async () => {
  let release;
  const blocker = new Promise((resolve) => {
    release = resolve;
  });
  let calls = 0;
  const mesh = new ServiceMesh({
    fetch: async () => {
      calls += 1;
      await blocker;
      return { status: 200, body: "ok" };
    },
  });
  registerMeshService(mesh, "gateway");
  mesh.register({
    serviceId: "risk",
    hostname: "risk.test",
    ip: "10.99.0.2",
    zone: "APPLICATION",
    public: false,
    version: "0.0.1",
    capacity: 1,
    queueLimit: 0,
    timeoutMs: 100,
    retryLimit: 0,
    dependencies: [],
    allowedCallers: ["gateway"],
  });

  const first = mesh.request({
    source: "gateway",
    target: "risk",
    path: "/internal/risk",
  });
  await new Promise((resolve) => setImmediate(resolve));
  await assert.rejects(
    () =>
      mesh.request({
        source: "gateway",
        target: "risk",
        path: "/internal/risk",
      }),
    /queue is full/,
  );
  assert.equal(calls, 1);
  release();
  await first;

  mesh.setStatus("risk", "maintenance");
  await assert.rejects(
    () =>
      mesh.request({
        source: "gateway",
        target: "risk",
        path: "/internal/risk",
      }),
    /maintenance/,
  );
});

test("a service outage fails closed before creating a payment", async () => {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const service = new PaymentService(backend, () => 1700000000000);
  const merchant = service.registerMerchant({
    name: "Merchant",
    settlementAccountId: "merchant",
  });
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  registerMeshService(mesh, "gateway");
  registerMeshService(mesh, "auth", ["gateway"]);
  registerMeshService(mesh, "risk", ["gateway"]);
  mesh.setStatus("risk", "offline");
  const api = new HackPayApi(service, "admin-test", undefined, undefined, mesh);

  const response = await request(
    api,
    "POST",
    "/v1/payments",
    { order_id: "outage-order", amount: 25, description: "outage" },
    { "x-api-key": merchant.apiKey, "idempotency-key": "outage-order" },
  );
  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "service_unavailable");
  assert.equal(service.getPayment("pay_missing"), undefined);
  assert.equal(backend.getAccount("merchant").balance, 0);
});

test("IAM sessions expire, revoke and invalidate after key rotation", () => {
  let now = 1_700_000_000_000;
  const identities = new IdentityService(() => now);
  identities.registerRole("merchant-operator", [
    "payment:create",
    "payment:read",
  ]);
  identities.register({
    identityId: "merchant.demo",
    kind: "merchant",
    displayName: "Demo Merchant",
    roles: ["merchant-operator"],
    zone: "PUBLIC_EDGE",
  });
  const session = identities.createSession("merchant.demo", 1000);
  assert.equal(
    identities.authorize(session.sessionId, "payment:create").allowed,
    true,
  );
  identities.rotateKey("merchant.demo");
  assert.equal(
    identities.authorize(session.sessionId, "payment:create").reason,
    "key_rotated",
  );

  const second = identities.createSession("merchant.demo", 1000);
  identities.revokeSession(second.sessionId);
  assert.equal(
    identities.authorize(second.sessionId, "payment:create").reason,
    "session_revoked",
  );
  const third = identities.createSession("merchant.demo", 1000);
  now += 1001;
  assert.equal(
    identities.authorize(third.sessionId, "payment:create").reason,
    "session_expired",
  );
});

test("logical firewall uses default deny, scoped rules and quarantine", () => {
  const policies = new SecurityPolicyEngine(() => 1_700_000_000_000);
  const firewall = new LogicalFirewall(policies);
  firewall.installDefaultPolicies();
  assert.equal(
    firewall.evaluate({
      serviceId: "auth",
      sourceZone: "PUBLIC_EDGE",
      destinationZone: "DMZ",
      sourceService: "gateway",
      destinationService: "auth",
      port: 443,
    }).allowed,
    true,
  );
  assert.equal(
    firewall.evaluate({
      serviceId: "ledger",
      sourceZone: "DMZ",
      destinationZone: "RESTRICTED_FINANCIAL",
      sourceService: "auth",
      destinationService: "ledger",
      port: 443,
    }).reason,
    "Default deny between service zones",
  );
  firewall.quarantine("auth");
  assert.equal(
    firewall.evaluate({
      serviceId: "auth",
      sourceZone: "PUBLIC_EDGE",
      destinationZone: "DMZ",
      sourceService: "gateway",
      destinationService: "auth",
      port: 443,
    }).reason,
    "service_quarantined",
  );
});

test("SIEM correlates security evidence and incident response quarantines a service", () => {
  let now = 1_700_000_000_000;
  let quarantined = "";
  const incidents = new IncidentResponseService(() => now, {
    quarantine: (service) => {
      quarantined = service;
    },
  });
  let soc;
  soc = new SecurityOperationsCenter(
    () => now,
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
  const event = soc.ingest({
    category: "policy_violation",
    severity: "high",
    service: "auth",
    zone: "DMZ",
    summary: "Unapproved service access",
    correlationId: "corr_incident",
  });
  assert.equal(soc.listAlerts().length, 1);
  assert.equal(incidents.list()[0].status, "DETECTED");
  incidents.transition(incidents.list()[0].incidentId, "TRIAGED");
  incidents.transition(incidents.list()[0].incidentId, "INVESTIGATING");
  incidents.transition(
    incidents.list()[0].incidentId,
    "CONFIRMED",
    "Evidence reviewed",
  );
  incidents.transition(incidents.list()[0].incidentId, "CONTAINED");
  assert.equal(quarantined, "auth");

  const forensics = new ForensicsService(() => now);
  const forensicCase = forensics.createCase(
    "Auth policy incident",
    incidents.list()[0].incidentId,
  );
  forensics.addEvent(forensicCase.caseId, event);
  assert.equal(forensics.verifyEvidence(forensicCase.caseId)[0].intact, true);
});

test("security admin endpoints expose bounded control-plane data", async () => {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const identities = new IdentityService(() => 1_700_000_000_000);
  identities.register({
    identityId: "admin.local",
    kind: "administrator",
    displayName: "Local Admin",
    roles: ["security-admin"],
    zone: "CRITICAL_INFRASTRUCTURE",
  });
  const policies = new SecurityPolicyEngine(() => 1_700_000_000_000);
  const firewall = new LogicalFirewall(policies);
  firewall.installDefaultPolicies();
  const soc = new SecurityOperationsCenter(() => 1_700_000_000_000);
  const forensics = new ForensicsService(() => 1_700_000_000_000);
  const incidents = new IncidentResponseService(() => 1_700_000_000_000);
  const lifecycle = new SecurityLifecycle(() => 1_700_000_000_000, soc);
  const security = new SecurityControlPlane(
    identities,
    policies,
    firewall,
    soc,
    forensics,
    incidents,
    lifecycle,
  );
  const api = new HackPayApi(
    new PaymentService(backend),
    "admin-test",
    undefined,
    undefined,
    undefined,
    security,
  );
  const status = await request(api, "GET", "/v1/security/status", undefined, {
    "x-admin-key": "admin-test",
  });
  const policiesResponse = await request(
    api,
    "GET",
    "/v1/security/policies",
    undefined,
    {
      "x-admin-key": "admin-test",
    },
  );
  assert.equal(status.status, 200);
  assert.equal(policiesResponse.body.rules.length, 4);
});

test("admin topology route remains registered with the service mesh", async () => {
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  for (const definition of ENTERPRISE_SERVICES) mesh.register(definition);

  const api = new HackPayApi(
    new PaymentService(new OfflineBackend()),
    "admin-test",
    undefined,
    undefined,
    mesh,
  );
  const response = await request(
    api,
    "GET",
    "/v1/monitor/topology",
    undefined,
    {
      "x-admin-key": "admin-test",
    },
  );

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.equal(response.body.services.length, ENTERPRISE_SERVICES.length);
});

test("enterprise registry exposes services, employees and support workflow", () => {
  let now = 1_700_000_000_000;
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const payments = new PaymentService(backend, () => now);
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  for (const definition of ENTERPRISE_SERVICES) mesh.register(definition);
  const runtime = new EnterpriseRuntime({
    backend,
    payments,
    mesh,
    security: securitySetup(() => now),
    serviceDefinitions: ENTERPRISE_SERVICES,
    now: () => now,
  });

  assert.equal(runtime.registry.listServices().length, 2);
  assert.equal(runtime.registry.listEmployees().length, 4);
  const ticket = runtime.createTicket({
    title: "Merchant cannot reach checkout",
    category: "technical",
    priority: "P2",
    reporter: "merchant-demo",
    serviceId: "gateway",
  });
  runtime.tickets.assign(ticket.ticketId, "emp_infra_01", "service-desk");
  const inProgress = runtime.tickets.transition(
    ticket.ticketId,
    "in_progress",
    "emp_infra_01",
  );
  assert.equal(inProgress.assignee, "emp_infra_01");
  assert.equal(inProgress.status, "in_progress");

  const maintenance = runtime.maintenance.schedule({
    serviceId: "gateway",
    title: "Gateway certificate rotation",
    startsAt: now + 100,
    endsAt: now + 200,
    owner: "emp_infra_01",
  });
  now += 100;
  assert.equal(runtime.maintenance.refresh()[0].status, "active");
  now += 100;
  assert.equal(runtime.maintenance.refresh()[0].status, "completed");
  assert.equal(maintenance.serviceId, "gateway");
});

test("enterprise portals share consistent masked merchant data", () => {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "merchant",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const payments = new PaymentService(backend, () => 1700000000000);
  const merchant = payments.registerMerchant({
    name: "Portal Shop",
    settlementAccountId: "merchant",
  });
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  for (const definition of ENTERPRISE_SERVICES) mesh.register(definition);
  const runtime = new EnterpriseRuntime({
    backend,
    payments,
    mesh,
    security: securitySetup(),
    serviceDefinitions: ENTERPRISE_SERVICES,
  });

  const portal = runtime.getMerchantPortal(merchant.merchantId);
  assert.equal(portal.merchant.name, "Portal Shop");
  assert.notEqual(portal.merchant.apiKey, merchant.apiKey);
  assert.equal(
    runtime.getDeveloperPortal().mode,
    "offline-test / creator-online-contract",
  );
  assert.equal(runtime.getPublicStatus().services.length, 2);
  assert.equal(runtime.getAdminPortal().error, "admin authorization required");
  assert.equal(
    runtime.getAdminPortal("hackpay-local-admin").services.length,
    2,
  );
});

test("new merchants receive contracts and paid payments create settlement batches", () => {
  let now = 1_700_000_000_000;
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "player-demo",
    iban: "HPPLAYER",
    owner: "Player",
    balance: 1000,
  });
  backend.createAccount({
    accountId: "merchant-demo",
    iban: "HPMERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const payments = new PaymentService(backend, () => now);
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  for (const definition of ENTERPRISE_SERVICES) mesh.register(definition);
  const runtime = new EnterpriseRuntime({
    backend,
    payments,
    mesh,
    security: securitySetup(() => now),
    serviceDefinitions: ENTERPRISE_SERVICES,
    now: () => now,
  });
  const merchant = payments.registerMerchant({
    name: "Settlement Shop",
    settlementAccountId: "merchant-demo",
  });
  const contract = runtime.registerMerchant(merchant);
  assert.equal(contract.merchantId, merchant.merchantId);

  const pending = payments.createPayment({
    merchantId: merchant.merchantId,
    orderId: "settlement-order",
    amount: 100,
    description: "Settlement test",
    idempotencyKey: "settlement-order",
  });
  payments.confirmPayment(pending.paymentId, "player-demo");
  now += 1;
  const paid = payments.capturePayment(pending.paymentId);
  const batch = runtime.recordPaymentCapture(paid);

  assert.equal(batch?.status, "open");
  assert.equal(batch?.gross, 100);
  assert.equal(batch?.paymentIds.length, 1);
  assert.equal(runtime.settlements.list().length, 1);
});

test("payment sandbox quarantines anomalies without changing the ledger", () => {
  const backend = new OfflineBackend();
  backend.createAccount({
    accountId: "buyer",
    iban: "HPBUYER",
    owner: "Buyer",
    balance: 500,
  });
  const soc = new SecurityOperationsCenter(() => 1700000000000);
  const sandbox = new PaymentSandboxService(() => 1700000000000, soc);
  const payment = sandbox.create({
    playerIdentityId: "player-demo",
    recipient: "merchant-demo",
    amount: 125,
  });
  const quarantined = sandbox.injectAnomaly(
    payment.sandboxPaymentId,
    "recipient_mismatch",
    "attacker-demo",
  );
  assert.equal(quarantined.state, "quarantined");
  assert.equal(soc.listEvents()[0].category, "payment_integrity");
  assert.equal(backend.getLedgerTransactions().length, 0);
  assert.equal(backend.getAccount("buyer").balance, 500);
  assert.throws(
    () => sandbox.complete(payment.sandboxPaymentId),
    /not ready to complete/,
  );
  assert.equal(
    sandbox.complete(sandbox.restore(payment.sandboxPaymentId).sandboxPaymentId)
      .state,
    "completed",
  );
});

test("payment sandbox models authorization, processing, settlement and reconciliation", () => {
  const sandbox = new PaymentSandboxService(() => 1700000000000);
  const payment = sandbox.create({
    playerIdentityId: "player-demo",
    recipient: "merchant-demo",
    amount: 40,
  });
  assert.equal(sandbox.authorize(payment.sandboxPaymentId).state, "authorized");
  assert.equal(sandbox.process(payment.sandboxPaymentId).state, "processing");
  const settled = sandbox.settle(payment.sandboxPaymentId);
  assert.equal(settled.state, "settled");
  assert.deepEqual(sandbox.reconcile(payment.sandboxPaymentId), {
    balanced: true,
    reasons: [],
  });
  sandbox.injectAnomaly(payment.sandboxPaymentId, "duplicate_message");
  assert.equal(sandbox.reconcile(payment.sandboxPaymentId).balanced, false);
});

test("virtual operations enforce budgets and expire deterministically", () => {
  let now = 1_700_000_000_000;
  const operations = new OperationService(() => now);
  const operation = operations.create({
    playerIdentityId: "player-demo",
    resourceIds: ["gateway", "risk"],
    prerequisites: ["network-observation", "valid-evidence"],
    expiresAt: now + 100,
    resourceBudget: 10,
  });
  operations.start(operation.operationId);
  operations.consume(operation.operationId, 6, "correlated-request");
  assert.throws(
    () => operations.consume(operation.operationId, 5, "over-budget"),
    /budget exceeded/,
  );
  now += 100;
  assert.equal(operations.refresh()[0].state, "expired");
});

test("persistent operations survive reload with schema-bounded storage", () => {
  let now = 1_700_000_000_000;
  const state = new MemoryStateStore();
  const first = new OperationService(
    () => now,
    new OperationStore(state, "operations", () => now),
  );
  const created = first.create({
    playerIdentityId: "player-demo",
    resourceIds: ["virtual-gateway"],
    expiresAt: now + 1000,
    resourceBudget: 20,
    riskBudget: 5,
  });
  first.start(created.operationId);
  first.addObservation(created.operationId, "captured service exchange");
  first.consume(created.operationId, 4, "analysis");

  const reloaded = new OperationService(
    () => now,
    new OperationStore(state, "operations", () => now),
  );
  const restored = reloaded.list()[0];
  assert.equal(restored.operationId, created.operationId);
  assert.equal(restored.resourceConsumed, 4);
  assert.deepEqual(restored.observations, ["captured service exchange"]);
});

test("state storage preserves isolation across get and set boundaries", () => {
  const store = new MemoryStateStore();
  const value = { nested: { count: 1 }, items: ["a", "b"] };
  store.set("isolation", value);
  value.nested.count = 99;
  value.items.push("c");
  const loaded = store.get("isolation");
  assert.deepEqual(loaded, { nested: { count: 1 }, items: ["a", "b"] });
  loaded.nested.count = 42;
  assert.equal(store.get("isolation").nested.count, 1);
});

test("virtual jobs use bounded lifecycle transitions without executing code", () => {
  let now = 1_700_000_000_000;
  const state = new MemoryStateStore();
  const jobs = new VirtualJobManager(() => now, state);
  const scheduler = new PlayerJobScheduler(jobs);
  const job = scheduler.scheduleOnce({
    ownerIdentityId: "player-demo",
    permissions: ["events:read"],
    firstRunAt: now + 10,
    runtimeBudget: 5,
  });
  assert.equal(jobs.due(now).length, 0);
  now += 10;
  assert.equal(scheduler.tick(now)[0].state, "running");
  assert.throws(() => scheduler.complete(job.jobId, 6, now), /budget exceeded/);
  assert.equal(scheduler.complete(job.jobId, 2, now).state, "completed");
  const reloaded = new VirtualJobManager(() => now, state);
  assert.equal(reloaded.list()[0].state, "completed");
});

test("event query filters, paginates and redacts sensitive fields", () => {
  const soc = new SecurityOperationsCenter(() => 1700000000000);
  const first = soc.ingest({
    category: "configuration",
    severity: "medium",
    service: "gateway",
    zone: "DMZ",
    summary: "Configuration reviewed",
    correlationId: "corr_1",
    data: { operationId: "op_1", api_key: "never-return-this" },
  });
  soc.ingest({
    category: "payment_integrity",
    severity: "high",
    service: "payments",
    zone: "APPLICATION",
    summary: "Sandbox anomaly",
    correlationId: "corr_2",
  });
  const query = new EventQueryEngine(
    () => soc.listEvents(),
    () => [
      {
        correlationId: "corr_net",
        source: "gateway",
        target: "auth",
        path: "/internal/check",
        attempt: 1,
        status: 200,
        at: 1700000000001,
      },
    ],
  );
  const result = query.query({
    pageSize: 1,
    source: "security",
    correlationId: "corr_1",
  });
  assert.equal(result.total, 1);
  assert.equal(result.events[0].eventId, first.eventId);
  assert.equal(result.events[0].data.api_key, undefined);
  assert.equal(result.aggregates.byType.configuration, 1);
});

test("virtual asset dependencies stay inside the gameplay resource graph", () => {
  const assets = new VirtualAssetRegistry(() => 1700000000000);
  const database = assets.create({
    resourceId: "asset-db",
    type: "test_service",
    version: "1.0.0",
    ownerIdentityId: "simulation",
    policy: ["observe"],
    zone: "RESTRICTED_FINANCIAL",
    dependencies: [],
    state: { integrity: true },
    interactions: ["observe"],
  });
  assets.create({
    resourceId: "asset-payments",
    type: "test_service",
    version: "1.0.0",
    ownerIdentityId: "simulation",
    policy: ["observe"],
    zone: "APPLICATION",
    dependencies: [database.resourceId],
    state: { queue: 0 },
    interactions: ["observe", "quarantine"],
  });
  assert.deepEqual(dependencyClosure(assets, "asset-payments"), [
    "asset-payments",
    "asset-db",
  ]);
  assert.equal(assets.canInteract("asset-payments", "quarantine"), true);
  assert.equal(assets.canInteract("asset-db", "quarantine"), false);
});

test("gameplay rewards are idempotent and do not touch the ledger", () => {
  const state = new MemoryStateStore();
  const rewards = new GameplayRewardLedger(() => 1700000000000, state);
  rewards.registerBudget({
    budgetId: "security-research",
    periodId: "period-test",
    allocated: 100,
  });
  const input = {
    operationId: "op_reward_1",
    playerIdentityId: "player-demo",
    budget: "security-research",
    amount: 10,
    periodId: "period-test",
  };
  const first = rewards.claim(input);
  const second = rewards.claim(input);
  assert.equal(first.rewardId, second.rewardId);
  assert.equal(rewards.list().length, 1);
  assert.equal(state.get("rewards").data.length, 1);
});

test("enterprise service versioning records deploy and rollback history", () => {
  const registry = new EnterpriseRegistry(() => 1700000000000);
  registry.registerService(ENTERPRISE_SERVICES[0]);
  registry.deployVersion("gateway", "0.0.2", "emp_infra_01", ["auth"]);
  assert.equal(registry.getService("gateway").previousVersion, "0.0.1");
  registry.rollback("gateway", "emp_infra_01");
  assert.equal(registry.getService("gateway").version, "0.0.1");
  assert.equal(
    registry.getHistory("gateway").some((entry) => entry.type === "rollback"),
    true,
  );
});

test("player developer API exposes bounded event and operation endpoints", async () => {
  const backend = new OfflineBackend();
  const payments = new PaymentService(backend);
  const security = securitySetup();
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  for (const definition of ENTERPRISE_SERVICES) mesh.register(definition);
  const runtime = new EnterpriseRuntime({
    backend,
    payments,
    mesh,
    security,
    serviceDefinitions: ENTERPRISE_SERVICES,
  });
  const api = new HackPayApi(
    payments,
    "admin-test",
    undefined,
    undefined,
    mesh,
    security,
    runtime.developerApi,
  );
  security.soc.ingest({
    category: "network_observation",
    severity: "low",
    service: "gateway",
    zone: "DMZ",
    summary: "Player-visible exchange",
  });
  const events = await request(
    api,
    "GET",
    "/v1/player/events?page_size=1",
    undefined,
    { "x-player-id": "player-demo" },
  );
  assert.equal(events.status, 200);
  assert.equal(events.body.events.length, 1);
  const created = await request(
    api,
    "POST",
    "/v1/player/operations",
    {
      resource_ids: ["virtual-gateway"],
      expires_at: Date.now() + 100000,
      resource_budget: 10,
    },
    { "x-player-id": "player-demo" },
  );
  assert.equal(created.status, 201);
  const job = await request(
    api,
    "POST",
    "/v1/player/jobs",
    {
      permissions: ["events:read"],
      kind: "once",
      first_run_at: Date.now() + 1000,
      runtime_budget: 2,
    },
    { "x-player-id": "player-demo" },
  );
  assert.equal(job.status, 201);
  const sandbox = await request(api, "GET", "/v1/player/sandbox", undefined, {
    "x-player-id": "player-demo",
  });
  assert.equal(sandbox.status, 200);
  assert.deepEqual(sandbox.body.sandboxPayments, []);
  const denied = await request(api, "GET", "/v1/player/events", undefined, {
    "x-player-id": "unknown-player",
  });
  assert.equal(denied.status, 403);
  assert.equal(denied.body.error.code, "player_capability_denied");
});

test("enterprise save and reload restores tickets, services, assets and operations", () => {
  const state = new MemoryStateStore();
  const backend = new OfflineBackend();
  const payments = new PaymentService(backend);
  const security = securitySetup();
  const mesh = new ServiceMesh({
    fetch: async () => ({ status: 200, body: "ok" }),
  });
  for (const definition of ENTERPRISE_SERVICES) mesh.register(definition);
  const first = new EnterpriseRuntime({
    backend,
    payments,
    mesh,
    security,
    serviceDefinitions: ENTERPRISE_SERVICES,
    stateStore: state,
  });
  first.createTicket({
    title: "Persistent ticket",
    category: "technical",
    priority: "P3",
    reporter: "player-demo",
  });
  first.assets.create({
    resourceId: "persistent-asset",
    type: "company_document",
    version: "1",
    ownerIdentityId: "player-demo",
    policy: ["read"],
    zone: "INTERNAL_SERVICES",
    dependencies: [],
    state: { available: true },
    interactions: ["read"],
  });
  first.createPlayerOperation({
    playerIdentityId: "player-demo",
    resourceIds: ["persistent-asset"],
    expiresAt: Date.now() + 100000,
    resourceBudget: 5,
  });
  first.saveState();

  const second = new EnterpriseRuntime({
    backend,
    payments,
    mesh,
    security,
    serviceDefinitions: ENTERPRISE_SERVICES,
    stateStore: state,
  });
  assert.equal(second.tickets.list()[0].title, "Persistent ticket");
  assert.equal(
    second.assets.get("persistent-asset").resourceId,
    "persistent-asset",
  );
  assert.equal(second.operations.list().length, 1);
});

test("offline financial backend and payment service restore idempotent state", () => {
  const state = new MemoryStateStore();
  const firstBackend = new OfflineBackend(state, () => 1700000000000);
  firstBackend.createAccount({
    accountId: "buyer",
    iban: "BUYER",
    owner: "Buyer",
    balance: 100,
  });
  firstBackend.createAccount({
    accountId: "merchant",
    iban: "MERCHANT",
    owner: "Merchant",
    balance: 0,
  });
  const firstService = new PaymentService(
    firstBackend,
    () => 1700000000000,
    new ExtensionHost(),
    state,
  );
  const merchant = firstService.registerMerchant({
    name: "Persistent Shop",
    settlementAccountId: "merchant",
  });
  const payment = firstService.createPayment({
    merchantId: merchant.merchantId,
    orderId: "persist-1",
    amount: 25,
    description: "Persistent",
  });
  firstService.confirmPayment(payment.paymentId, "buyer");
  firstService.capturePayment(payment.paymentId);

  const secondBackend = new OfflineBackend(state, () => 1700000000000);
  const secondService = new PaymentService(
    secondBackend,
    () => 1700000000000,
    new ExtensionHost(),
    state,
  );
  assert.equal(secondBackend.getAccount("buyer").balance, 75);
  assert.equal(secondBackend.getAccount("merchant").balance, 25);
  assert.equal(secondService.getPayment(payment.paymentId).status, "paid");
  assert.equal(secondService.getMerchants()[0].merchantId, merchant.merchantId);
  const replay = secondBackend.transfer({
    fromAccountId: "buyer",
    toAccountId: "merchant",
    amount: 25,
    description: "replay",
    idempotencyKey: `capture:${payment.paymentId}`,
  });
  assert.equal(replay.amount, 25);
  assert.equal(secondBackend.getAccount("buyer").balance, 75);
});

test("enterprise treasury keeps integer double-entry records and bounded reservations", () => {
  const treasury = new EnterpriseTreasury(() => 1700000000000);
  treasury.fund(1000, "seed", "period-test");
  treasury.reserve("treasury.operating_cash", 200, "security-reserve");
  assert.equal(treasury.available("treasury.operating_cash"), 800);
  const entry = treasury.post({
    reference: "expense-1",
    description: "Test infrastructure",
    debitAccountId: "treasury.infrastructure_expenses",
    creditAccountId: "treasury.operating_cash",
    amount: 100,
    periodId: "period-test",
  });
  assert.equal(entry.amount, 100);
  assert.equal(treasury.reconcile().balanced, true);
  assert.throws(
    () => treasury.reserve("treasury.operating_cash", 1000, "too-much"),
    /insufficient/,
  );
});

test("fee models, budgets and periodic rewards are deterministic and idempotent", () => {
  const fees = new FeeEngine();
  assert.equal(
    fees.calculate(1000, { kind: "combined", fixed: 5, basisPoints: 250 }).fee,
    30,
  );
  const budgets = new BudgetService(() => 1700000000000);
  const budget = budgets.ensure(
    { department: "Security", periodId: "period-test", allocated: 100 },
    "budget-security-test",
  );
  budgets.reserve(budget.budgetId, 40, "incident-1");
  budgets.reserve(budget.budgetId, 40, "incident-1");
  assert.equal(budgets.available(budget.budgetId), 60);
  const rewards = new GameplayRewardLedger(() => 1700000000000);
  rewards.registerBudget({
    budgetId: "gameplay-test-a",
    periodId: "period-a",
    allocated: 100,
  });
  rewards.registerBudget({
    budgetId: "gameplay-test-b",
    periodId: "period-b",
    allocated: 100,
  });
  rewards.claim({
    budget: "gameplay-test-a",
    budgetId: "gameplay-test-a",
    amount: 10,
    operationId: "op-1",
    playerIdentityId: "player-demo",
    rewardType: "periodic",
    periodId: "period-a",
    basis: "analysis",
  });
  rewards.claim({
    budget: "gameplay-test-b",
    budgetId: "gameplay-test-b",
    amount: 10,
    operationId: "op-1",
    playerIdentityId: "player-demo",
    rewardType: "periodic",
    periodId: "period-b",
    basis: "analysis",
  });
  assert.equal(rewards.list().length, 2);
  assert.equal(
    rewards.claim({
      budget: "gameplay-test-a",
      budgetId: "gameplay-test-a",
      amount: 10,
      operationId: "op-1",
      playerIdentityId: "player-demo",
      rewardType: "periodic",
      periodId: "period-a",
      basis: "analysis",
    }).rewardId,
    rewards.list()[0].rewardId,
  );
});

test("reward claims reject unknown, expired and conflicting budgets", () => {
  const rewards = new GameplayRewardLedger(() => 2000);
  assert.throws(
    () =>
      rewards.claim({
        budget: "missing",
        amount: 1,
        operationId: "op",
        playerIdentityId: "player",
        periodId: "period",
        rewardType: "analysis",
      }),
    /Unknown reward budget/,
  );
  rewards.registerBudget({
    budgetId: "expired",
    periodId: "period",
    allocated: 10,
    startsAt: 0,
    endsAt: 1000,
  });
  assert.throws(
    () =>
      rewards.claim({
        budget: "expired",
        amount: 1,
        operationId: "op",
        playerIdentityId: "player",
        periodId: "period",
        rewardType: "analysis",
      }),
    /expired/,
  );
  const now = () => 2000;
  const active = new GameplayRewardLedger(now);
  active.registerBudget({
    budgetId: "active",
    periodId: "period",
    allocated: 10,
    startsAt: 0,
    endsAt: 5000,
  });
  active.claim({
    budget: "active",
    amount: 1,
    operationId: "op",
    playerIdentityId: "player",
    periodId: "period",
    rewardType: "analysis",
    basis: "quality:80",
    idempotencyKey: "claim-1",
  });
  assert.throws(
    () =>
      active.claim({
        budget: "active",
        amount: 2,
        operationId: "other",
        playerIdentityId: "player",
        periodId: "period",
        rewardType: "analysis",
        basis: "quality:80",
        idempotencyKey: "claim-1",
      }),
    /idempotency conflict/,
  );
});

test("settlement, economic incident costs and bounty validation are bounded", () => {
  const now = () => 1700000000000;
  const state = new MemoryStateStore();
  const treasury = new EnterpriseTreasury(now, state);
  treasury.fund(10000, "seed", "period-test");
  const merchants = new MerchantEconomyService(state);
  const merchant = {
    merchantId: "m-test",
    name: "Test",
    settlementAccountId: "merchant",
    apiKey: "key",
    createdAt: 0,
  };
  merchants.register(merchant, "period-test", { kind: "fixed", fixed: 10 });
  const payment = {
    paymentId: "pay-test",
    merchantId: "m-test",
    orderId: "o",
    amount: 100,
    description: "x",
    status: "paid",
    createdAt: 0,
    updatedAt: 0,
  };
  const settlement = new SettlementEngine(treasury, merchants, now, state);
  const batch = settlement.createBatch("m-test", "period-test", [payment]);
  assert.equal(batch.net, 90);
  assert.equal(settlement.process(batch.batchId).status, "settled");
  assert.equal(settlement.process(batch.batchId).attempts, 1);
  assert.deepEqual(treasury.getLiquidity(), {
    availableCash: 10010,
    reservedCash: 0,
    settlementClearing: 0,
    merchantPayables: 0,
    riskReserves: 0,
  });
  const impacts = new EconomicImpactService(treasury, now);
  impacts.record({
    type: "security_cost",
    sourceId: "alert-1",
    amount: 25,
    periodId: "period-test",
  });
  impacts.record({
    type: "security_cost",
    sourceId: "alert-1",
    amount: 25,
    periodId: "period-test",
  });
  assert.equal(impacts.list().length, 1);
  const rewards = new GameplayRewardLedger(now);
  const bounties = new BountyPlatform(budgetsForTest(), rewards, now);
  const bounty = bounties.create({
    title: "Synthetic gateway review",
    budgetId: "budget-bounty",
    periodId: "period-test",
    scope: { resourceIds: ["gateway"], allowedEvidence: ["trace"] },
    rewardAmount: 20,
  });
  const report = bounties.submit({
    bountyId: bounty.bountyId,
    playerIdentityId: "player-demo",
    evidenceIds: ["trace-1"],
    completeness: 90,
    quality: 80,
  });
  assert.equal(
    bounties.pay(bounties.validate(report.reportId).reportId).status,
    "paid",
  );
});

function budgetsForTest() {
  const budgets = new BudgetService(() => 1700000000000);
  budgets.ensure(
    { department: "Security", periodId: "period-test", allocated: 100 },
    "budget-bounty",
  );
  return budgets;
}

test("creator finance mock replays idempotent requests without claiming multiplayer support", () => {
  const transport = new MockOnlineFinanceTransport();
  transport.createAccount({
    accountId: "a",
    iban: "A",
    owner: "A",
    balance: 100,
  });
  transport.createAccount({
    accountId: "b",
    iban: "B",
    owner: "B",
    balance: 0,
  });
  const first = transport.transfer({
    fromAccountId: "a",
    toAccountId: "b",
    amount: 10,
    description: "test",
    idempotencyKey: "transfer-1",
  });
  const second = transport.transfer({
    fromAccountId: "a",
    toAccountId: "b",
    amount: 10,
    description: "test",
    idempotencyKey: "transfer-1",
  });
  assert.equal(first.transferId, second.transferId);
  const created = transport.createPayment({
    merchantId: "merchant-test",
    buyerAccountId: "a",
    merchantAccountId: "b",
    orderId: "order-1",
    amount: 20,
    description: "test payment",
    idempotencyKey: "payment-1",
  });
  const auth = transport.authorizePayment({
    paymentId: created.paymentId,
    playerIdentityId: "p",
    requestId: "auth-1",
  });
  assert.deepEqual(
    transport.authorizePayment({
      paymentId: created.paymentId,
      playerIdentityId: "p",
      requestId: "auth-1",
    }),
    auth,
  );
  const capture = transport.capturePayment({
    paymentId: created.paymentId,
    requestId: "capture-1",
  });
  assert.equal(transport.getAccount("a").balance, 70);
  assert.equal(transport.getAccount("b").balance, 30);
  assert.throws(
    () =>
      transport.capturePayment({
        paymentId: created.paymentId,
        requestId: "capture-2",
      }),
    /cannot capture/,
  );
  const refund = transport.refundPayment({
    paymentId: created.paymentId,
    requestId: "refund-1",
    expectedVersion: capture.version,
  });
  assert.equal(refund.status, "refunded");
  assert.equal(transport.getAccount("a").balance, 90);
  assert.equal(transport.getAccount("b").balance, 10);
  transport.configureBudget("budget-1", 5);
  transport.reserveBudget({
    budgetId: "budget-1",
    amount: 3,
    requestId: "reserve-1",
  });
  assert.throws(
    () =>
      transport.claimReward({
        idempotencyKey: "reward-1",
        playerIdentityId: "p",
        operationId: "op",
        amount: 3,
        budgetId: "budget-1",
      }),
    /exceeded/,
  );
  const snapshot = transport.exportState();
  const restored = new MockOnlineFinanceTransport();
  restored.createAccount({ accountId: "a", iban: "A", owner: "A", balance: 0 });
  restored.createAccount({ accountId: "b", iban: "B", owner: "B", balance: 0 });
  restored.restoreState(snapshot);
  assert.equal(restored.getPayment(created.paymentId).status, "refunded");
});

test("phase 7 contracts reject unauthorized modes, stale state and duplicate events", async () => {
  const modes = new IntegrationModeController();
  modes.useIntegrationTest();
  assert.equal(modes.getMode(), "INTEGRATION_TEST");
  await assert.rejects(
    () =>
      modes.activateCreator(
        {
          negotiate: async () => ({
            protocolVersion: "hackpay.authoritative.v1",
            mode: "CREATOR_AUTHORITATIVE",
            capabilities: [
              { capability: "payments", supported: true, version: "1" },
            ],
          }),
        },
        ["identity", "payments"],
      ),
    /negotiation failed/,
  );
  const events = new EventInbox();
  const event = {
    eventId: "e-1",
    eventType: "payment.created",
    schemaVersion: 1,
    at: 1,
    source: "mock",
    correlationId: "c-1",
    visibility: "player",
    data: { amount: 10 },
  };
  assert.equal(events.append(event), true);
  assert.equal(events.append(event), false);
  const world = new VersionedWorldState("payments", { status: "pending" });
  assert.deepEqual(
    world.apply(
      {
        stateId: "payments",
        baseVersion: 0,
        nextVersion: 2,
        eventIds: ["e-1"],
        changes: { status: "paid" },
      },
      true,
    ).reason,
    "stale",
  );
  assert.equal(
    world.apply(
      {
        stateId: "payments",
        baseVersion: 1,
        nextVersion: 2,
        eventIds: ["e-1"],
        changes: { status: "paid" },
      },
      true,
    ).applied,
    true,
  );
  const ownership = new SchedulerOwnershipService();
  ownership.acquire(
    {
      jobId: "job-1",
      ownerId: "server-a",
      periodId: "p",
      idempotencyKey: "j-1",
    },
    100,
    50,
  );
  assert.throws(
    () =>
      ownership.acquire(
        {
          jobId: "job-1",
          ownerId: "server-b",
          periodId: "p",
          idempotencyKey: "j-1",
        },
        110,
        50,
      ),
    /held/,
  );
});

test("async creator transport checks status after timeout instead of duplicating a write", async () => {
  let reconnected = false;
  const client = new AsyncCreatorTransportClient(
    {
      createPayment: async () => ({
        requestId: "create-1",
        status: "completed",
      }),
      getPayment: async () => undefined,
      execute: async () => new Promise(() => {}),
      getOperationStatus: async () => ({
        requestId: "op-1",
        status: "unknown",
      }),
      reconnect: async () => {
        reconnected = true;
      },
    },
    2,
  );
  await assert.rejects(
    () =>
      client.execute({
        requestId: "op-1",
        idempotencyKey: "op-1",
        actorId: "player",
        resourceId: "payment",
        payload: {},
      }),
    UnknownAuthoritativeResultError,
  );
  assert.equal(reconnected, true);
});

test("player jobs execute only allowlisted handlers and store results", () => {
  const jobs = new VirtualJobManager(() => 1700000000000);
  const handlers = new PlayerJobHandlerRegistry();
  handlers.registerBuiltIns();
  const scheduler = new PlayerJobScheduler(jobs, handlers);
  const job = jobs.create({
    ownerIdentityId: "player-demo",
    permissions: ["events:read"],
    kind: "once",
    firstRunAt: 1700000000001,
    runtimeBudget: 2,
    taskType: "service_monitor",
  });
  const summary = scheduler.runDue(
    {
      getPublicStatus: () => ({
        services: [{ serviceId: "gateway", status: "online" }],
      }),
    },
    1700000000001,
  );
  assert.deepEqual(summary, {
    processed: 1,
    completed: 1,
    failed: 0,
    deferred: 0,
    runtimeUnits: 1,
    jobIds: [job.jobId],
  });
  const stored = jobs.list().find((candidate) => candidate.jobId === job.jobId);
  assert.equal(stored.state, "completed");
  assert.equal(stored.results.length, 1);
  const unsupported = jobs.create({
    ownerIdentityId: "player-demo",
    permissions: [],
    kind: "once",
    firstRunAt: 1700000000002,
    runtimeBudget: 2,
    taskType: "execute_code",
  });
  const failedSummary = scheduler.runDue(
    { getPublicStatus: () => ({ services: [] }) },
    1700000000002,
  );
  assert.deepEqual(failedSummary, {
    processed: 1,
    completed: 0,
    failed: 1,
    deferred: 0,
    runtimeUnits: 0,
    jobIds: [unsupported.jobId],
  });
  assert.equal(
    jobs.list().find((candidate) => candidate.jobId === unsupported.jobId)
      .state,
    "failed",
  );

  const eventJob = scheduler.scheduleEvent({
    ownerIdentityId: "player-demo",
    permissions: [],
    eventType: "payment.created",
    runtimeBudget: 1,
    taskType: "notification",
    taskInput: { message: "event job" },
  });
  assert.equal(jobs.get(eventJob.jobId).state, "scheduled");
  const eventSummary = scheduler.triggerEvent(
    { getPublicStatus: () => ({ services: [] }) },
    "payment.created",
    1700000000003,
  );
  assert.equal(eventSummary.completed, 1);
  assert.equal(jobs.get(eventJob.jobId).state, "completed");

  const limitedJobs = new VirtualJobManager(() => 1700000000000);
  const limitedScheduler = new PlayerJobScheduler(limitedJobs, handlers, {
    maxBatchSize: 1,
    maxRuntimeUnits: 1,
  });
  for (const owner of ["player-a", "player-b"]) {
    limitedJobs.create({
      ownerIdentityId: owner,
      permissions: [],
      kind: "once",
      firstRunAt: 1700000000001,
      runtimeBudget: 1,
      taskType: "notification",
      taskInput: { message: owner },
    });
  }
  const firstLimited = limitedScheduler.runDue(
    { getPublicStatus: () => ({ services: [] }) },
    1700000000001,
  );
  assert.equal(firstLimited.processed, 1);
  assert.equal(firstLimited.deferred, 1);
  const secondLimited = limitedScheduler.runDue(
    { getPublicStatus: () => ({ services: [] }) },
    1700000000001,
  );
  assert.equal(secondLimited.processed, 1);
  assert.equal(secondLimited.deferred, 0);
});

test("expert scenarios require evidence, persist progress and expose five playable paths", () => {
  let now = 1_700_000_000_000;
  const store = new MemoryStateStore();
  const scenarios = new ExpertScenarioService(() => now, store);
  assert.equal(scenarios.definitions().length, 5);
  const instance = scenarios.start({
    scenarioId: "financial-reconciliation",
    playerIdentityId: "player-demo",
    operationId: "op-reconciliation",
  });
  assert.throws(
    () => scenarios.analyze(instance.instanceId, "ledger-balanced"),
    /evidence is incomplete/,
  );
  scenarios.observe(instance.instanceId, "payment-reference");
  scenarios.observe(instance.instanceId, "ledger-postings");
  scenarios.analyze(instance.instanceId, "ledger-balanced");
  assert.throws(
    () => scenarios.complete(instance.instanceId),
    /findings are incomplete/,
  );
  scenarios.observe(instance.instanceId, "batch-state");
  scenarios.analyze(instance.instanceId, "batch-reconciled");
  const completed = scenarios.complete(instance.instanceId);
  assert.equal(completed.state, "completed");
  assert.equal(completed.consequences.length, 2);
  now += 1;
  const restored = new ExpertScenarioService(() => now, store);
  assert.equal(restored.get(instance.instanceId).state, "completed");
  assert.equal(
    restored
      .definitions()
      .some((definition) => definition.scenarioId === "enterprise-incident"),
    true,
  );
});
