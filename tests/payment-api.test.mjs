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
