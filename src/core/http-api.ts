import { PaymentError, PaymentService } from "./payment-service.js";
import type { ScenarioEngine } from "./scenario-engine.js";
import { ServiceMesh, ServiceUnavailableError } from "./service-mesh.js";
import type { SecurityMonitor } from "./security-monitor.js";
import type { ApiRequest, ApiResponse } from "./types.js";
import type { SecurityControlPlane } from "../security/control-plane.js";
import type { PlayerDeveloperApi } from "../player-tools/developer-api.js";
import type { EnterpriseRuntime } from "../enterprise/runtime.js";
import { PlayerCapabilityError } from "../player-tools/permissions.js";
import { Random } from "./random.js";

export class HackPayApi {
  constructor(
    private readonly service: PaymentService,
    private readonly adminKey: string,
    private readonly monitor?: SecurityMonitor,
    private readonly scenarios?: ScenarioEngine,
    private readonly mesh?: ServiceMesh,
    private readonly security?: SecurityControlPlane,
    private readonly playerApi?: PlayerDeveloperApi,
    private readonly enterprise?: EnterpriseRuntime,
  ) {}

  async handle(request: ApiRequest): Promise<ApiResponse> {
    try {
      const { path, query } = parsePath(request.path);
      const body = parseBody(request.body);

      if (request.method === "GET" && path === "/v1/health") {
        return this.ok({
          service: "hackpay",
          status: "online",
          backend: "offline",
          monitor: this.monitor ? "ready" : "disabled",
          network: this.mesh ? "native-simulated" : "not-configured",
        });
      }

      if (path === "/v1/player/reference" && request.method === "GET") {
        return this.ok({
          success: true,
          reference: this.requirePlayerApi().getReference(),
        });
      }

      if (path === "/v1/player/events" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        const result = this.requirePlayerApi().queryEvents(playerId, {
          from: optionalNumber(query.from),
          to: optionalNumber(query.to),
          type: query.type,
          service: query.service,
          resourceId: query.resource_id,
          severity: query.severity as never,
          correlationId: query.correlation_id,
          operationId: query.operation_id,
          source: query.source as never,
          sort: query.sort === "asc" ? "asc" : "desc",
          page: optionalNumber(query.page),
          pageSize: optionalNumber(query.page_size),
        });
        return this.ok({
          success: true,
          request_id: requestId(request),
          ...result,
        });
      }

      if (path === "/v1/player/operations" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        return this.ok({
          success: true,
          operations: this.requirePlayerApi().getOperations(playerId),
        });
      }

      if (path === "/v1/player/operations" && request.method === "POST") {
        const playerId = this.requirePlayerIdentity(request);
        const operation = this.requirePlayerApi().createOperation(playerId, {
          resourceIds: arrayField(body, "resource_ids"),
          prerequisites: stringArrayField(body, "prerequisites", false),
          dependencies: stringArrayField(body, "dependencies", false),
          expiresAt: numberField(body, "expires_at"),
          resourceBudget: numberField(body, "resource_budget"),
          riskBudget: optionalNumberField(body, "risk_budget"),
          completionConditions: stringArrayField(
            body,
            "completion_conditions",
            false,
          ),
        });
        return { status: 201, body: { success: true, operation } };
      }

      if (path === "/v1/player/scenarios" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        const enterprise = this.requireEnterprise();
        return this.ok({
          success: true,
          definitions: enterprise.expertScenarios.definitions(),
          instances: enterprise.expertScenarios.list(playerId),
        });
      }

      if (path === "/v1/player/scenarios" && request.method === "POST") {
        const playerId = this.requirePlayerIdentity(request);
        const scenario = this.requireEnterprise().startExpertScenario({
          scenarioId: stringField(body, "scenario_id") as never,
          playerIdentityId: playerId,
          operationId: stringField(body, "operation_id"),
        });
        return { status: 201, body: { success: true, scenario } };
      }

      const scenarioAction = match(
        path,
        /^\/v1\/player\/scenarios\/([^/]+)\/(observe|analyze|complete)$/,
      );
      if (request.method === "POST" && scenarioAction) {
        const playerId = this.requirePlayerIdentity(request);
        const enterprise = this.requireEnterprise();
        const instanceId = scenarioAction[0];
        const action = scenarioAction[1];
        const scenario =
          action === "observe"
            ? enterprise.observeExpertScenario(
                instanceId,
                playerId,
                stringField(body, "evidence_id"),
              )
            : action === "analyze"
              ? enterprise.analyzeExpertScenario(
                  instanceId,
                  playerId,
                  stringField(body, "finding_id"),
                )
              : enterprise.completeExpertScenario(instanceId, playerId);
        return this.ok({ success: true, scenario });
      }

      if (path === "/v1/player/jobs" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        return this.ok({
          success: true,
          jobs: this.requirePlayerApi().getJobs(playerId),
        });
      }

      if (path === "/v1/player/jobs" && request.method === "POST") {
        const playerId = this.requirePlayerIdentity(request);
        const job = this.requirePlayerApi().createJob(playerId, {
          permissions: stringArrayField(body, "permissions"),
          operationId: stringField(body, "operation_id", false),
          kind: stringField(body, "kind") as "once" | "periodic" | "event",
          firstRunAt: numberField(body, "first_run_at"),
          intervalMs: optionalNumberField(body, "interval_ms"),
          runtimeBudget: numberField(body, "runtime_budget"),
          maxRuns: optionalNumberField(body, "max_runs"),
          expiresAt: optionalNumberField(body, "expires_at"),
          eventType: stringField(body, "event_type", false),
          taskType: stringField(body, "task_type", false),
          taskInput: objectField(body, "task_input", false),
        });
        return { status: 201, body: { success: true, job } };
      }

      if (path === "/v1/player/sandbox" && request.method === "GET") {
        const playerId = this.requirePlayerIdentity(request);
        return this.ok({
          success: true,
          ...this.requirePlayerApi().getSandbox(playerId),
        });
      }

      if (request.method === "GET" && path === "/v1/monitor/status") {
        this.requireAdmin(request);
        return this.ok({ success: true, monitor: this.monitor?.getStatus() });
      }

      if (request.method === "GET" && path === "/v1/admin/economy") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          economy: this.requireEnterprise().getFinancialOperationsData(),
        });
      }

      if (request.method === "GET" && path === "/v1/admin/settlements") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          settlements: this.requireEnterprise().settlements.list(),
        });
      }

      const settlementAction = match(
        path,
        /^\/v1\/admin\/settlements\/([^/]+)\/process$/,
      );
      if (request.method === "POST" && settlementAction) {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          settlement: this.requireEnterprise().settlements.process(
            settlementAction[0],
          ),
        });
      }

      if (request.method === "GET" && path === "/v1/admin/reconciliation") {
        this.requireAdmin(request);
        const enterprise = this.requireEnterprise();
        return this.ok({
          success: true,
          reconciliation: enterprise.settlements.reconcile(
            this.service.getPayments(),
          ),
        });
      }

      if (request.method === "GET" && path === "/v1/monitor/events") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          events: this.monitor?.getEvents() ?? [],
        });
      }

      if (request.method === "GET" && path === "/v1/monitor/alerts") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          alerts: this.monitor?.getAlerts() ?? [],
        });
      }

      if (request.method === "GET" && path === "/v1/monitor/scenarios") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          scenarios: this.scenarios?.getAll() ?? [],
        });
      }

      if (request.method === "GET" && path === "/v1/monitor/topology") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          services: this.mesh?.getTopology() ?? [],
        });
      }

      if (request.method === "GET" && path === "/v1/monitor/exchanges") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          exchanges: this.mesh?.getExchanges() ?? [],
        });
      }

      if (request.method === "GET" && path === "/v1/security/status") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          security: this.requireSecurity().getStatus(),
        });
      }

      if (request.method === "GET" && path === "/v1/security/events") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          events: this.requireSecurity().soc.listEvents({
            category: query.category as never,
            service: query.service,
            severity: query.severity as never,
            status: query.status as never,
            correlationId: query.correlation_id,
          }),
        });
      }

      if (request.method === "GET" && path === "/v1/security/alerts") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          alerts: this.requireSecurity().soc.listAlerts(),
        });
      }

      if (request.method === "GET" && path === "/v1/security/incidents") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          incidents: this.requireSecurity().incidents.list(),
        });
      }

      if (request.method === "GET" && path === "/v1/security/forensics/cases") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          cases: this.requireSecurity().forensics.listCases(),
        });
      }

      if (request.method === "GET" && path === "/v1/security/policies") {
        this.requireAdmin(request);
        const security = this.requireSecurity();
        return this.ok({
          success: true,
          version: security.policies.getVersion(),
          rules: security.policies.list(),
          changes: security.policies.getChanges(),
        });
      }

      if (request.method === "GET" && path === "/v1/security/firewall") {
        this.requireAdmin(request);
        const security = this.requireSecurity();
        return this.ok({
          success: true,
          status: security.firewall.getStatus(),
          quarantined: security.firewall.listQuarantined(),
        });
      }

      if (request.method === "GET" && path === "/v1/security/identities") {
        this.requireAdmin(request);
        return this.ok({
          success: true,
          identities: this.requireSecurity().identities.list(),
        });
      }

      const incidentAction = match(
        path,
        /^\/v1\/security\/incidents\/([^/]+)\/transition$/,
      );
      if (request.method === "POST" && incidentAction) {
        this.requireAdmin(request);
        const state = stringField(
          body,
          "state",
        ) as import("../security/incident-response.js").IncidentStatus;
        const incident = this.requireSecurity().incidents.transition(
          incidentAction[0],
          state,
          stringField(body, "action", false),
        );
        return this.ok({ success: true, incident });
      }

      const sessionAction = match(
        path,
        /^\/v1\/security\/sessions\/([^/]+)\/revoke$/,
      );
      if (request.method === "POST" && sessionAction) {
        this.requireAdmin(request);
        this.requireSecurity().identities.revokeSession(sessionAction[0]);
        return this.ok({
          success: true,
          session_id: sessionAction[0],
          status: "revoked",
        });
      }

      const identityAction = match(
        path,
        /^\/v1\/security\/identities\/([^/]+)\/rotate-key$/,
      );
      if (request.method === "POST" && identityAction) {
        this.requireAdmin(request);
        const version = this.requireSecurity().identities.rotateKey(
          identityAction[0],
        );
        return this.ok({
          success: true,
          identity_id: identityAction[0],
          key_version: version,
        });
      }

      const serviceKeyAction = match(
        path,
        /^\/v1\/security\/services\/([^/]+)\/rotate-key$/,
      );
      if (request.method === "POST" && serviceKeyAction) {
        this.requireAdmin(request);
        if (!this.mesh) {
          throw new PaymentError(
            "security_not_configured",
            "Service mesh is not configured",
            503,
          );
        }
        this.mesh.rotateServiceToken(serviceKeyAction[0]);
        const identityId = `svc.${serviceKeyAction[0]}`;
        const security = this.requireSecurity();
        const keyVersion = security.identities.get(identityId)
          ? security.identities.rotateKey(identityId)
          : undefined;
        return this.ok({
          success: true,
          service: serviceKeyAction[0],
          status: "rotated",
          key_version: keyVersion,
        });
      }

      const quarantineAction = match(
        path,
        /^\/v1\/security\/services\/([^/]+)\/quarantine$/,
      );
      if (request.method === "POST" && quarantineAction) {
        this.requireAdmin(request);
        this.requireSecurity().firewall.quarantine(quarantineAction[0]);
        return this.ok({
          success: true,
          service: quarantineAction[0],
          status: "quarantined",
        });
      }

      if (request.method === "POST" && path === "/v1/merchants") {
        this.requireAdmin(request);
        const merchant = this.service.registerMerchant({
          name: stringField(body, "name"),
          settlementAccountId: stringField(body, "settlement_account_id"),
          webhookUrl: stringField(body, "webhook_url", false),
        });
        this.enterprise?.registerMerchant(merchant);
        return {
          status: 201,
          body: { success: true, merchant: publicMerchant(merchant) },
        };
      }

      if (request.method === "POST" && path === "/v1/checkout/sessions") {
        const merchant = this.requireMerchant(request);
        await this.runServiceFlow("checkout.create", ["auth", "risk"], body);
        const session = this.service.createCheckoutSession({
          merchantId: merchant.merchantId,
          orderId: stringField(body, "order_id"),
          amount: numberField(body, "amount"),
          description: stringField(body, "description", false),
          returnUrl: stringField(body, "return_url", false),
          idempotencyKey: header(request, "idempotency-key"),
        });
        return {
          status: 201,
          body: { success: true, checkout: publicCheckout(session) },
        };
      }

      const checkoutMatch = match(path, /^\/v1\/checkout\/sessions\/([^/]+)$/);
      if (checkoutMatch && request.method === "GET") {
        const session = this.service.getCheckoutSession(checkoutMatch[0]);
        if (!session)
          throw new PaymentError(
            "not_found",
            "Checkout session not found",
            404,
          );
        this.requireCheckoutToken(request, session, query.checkout_token);
        return this.ok({
          success: true,
          checkout: publicCheckout(session, true),
        });
      }

      const checkoutAction = match(
        path,
        /^\/v1\/checkout\/sessions\/([^/]+)\/(confirm|capture)$/,
      );
      if (checkoutAction && request.method === "POST") {
        const [sessionId, operation] = checkoutAction;
        const session = this.service.getCheckoutSession(sessionId);
        if (!session)
          throw new PaymentError(
            "not_found",
            "Checkout session not found",
            404,
          );

        if (operation === "confirm") {
          this.requireCheckoutToken(request, session, query.checkout_token);
          await this.runServiceFlow("payment.authorize", ["auth"], body);
          const checkout = this.service.authorizeCheckoutSession(
            sessionId,
            header(request, "x-checkout-token") ?? query.checkout_token ?? "",
            stringField(body, "buyer_account_id"),
          );
          return this.ok({
            success: true,
            checkout: publicCheckout(checkout),
          });
        }

        const merchant = this.requireMerchant(request);
        this.requirePaymentOwner(session.merchantId, merchant.merchantId);
        await this.runServiceFlow("payment.capture", ["ledger", "settlement"], {
          checkout_id: sessionId,
        });
        const payment = this.service.captureCheckoutSession(
          sessionId,
          merchant.merchantId,
        );
        return this.ok({ success: true, payment });
      }

      if (request.method === "POST" && path === "/v1/payments") {
        const merchant = this.requireMerchant(request);
        await this.runServiceFlow("payment.create", ["auth", "risk"], body);
        const payment = this.service.createPayment({
          merchantId: merchant.merchantId,
          orderId: stringField(body, "order_id"),
          amount: numberField(body, "amount"),
          description: stringField(body, "description", false),
          idempotencyKey: header(request, "idempotency-key"),
        });
        return { status: 201, body: { success: true, payment } };
      }

      const paymentMatch = match(path, /^\/v1\/payments\/([^/]+)$/);
      if (paymentMatch && request.method === "GET") {
        const merchant = this.requireMerchant(request);
        const payment = this.service.getPayment(paymentMatch[0]);
        if (!payment)
          throw new PaymentError("not_found", "Payment not found", 404);
        this.requirePaymentOwner(payment.merchantId, merchant.merchantId);
        return this.ok({ success: true, payment });
      }

      const action = match(
        path,
        /^\/v1\/payments\/([^/]+)\/(confirm|capture|refund)$/,
      );
      if (action && request.method === "POST") {
        const merchant = this.requireMerchant(request);
        const [id, operation] = action;
        const existing = this.service.getPayment(id);
        if (!existing)
          throw new PaymentError("not_found", "Payment not found", 404);
        this.requirePaymentOwner(existing.merchantId, merchant.merchantId);
        let payment;
        if (operation === "confirm") {
          await this.runServiceFlow("payment.authorize", ["auth"], body);
          payment = this.service.confirmPayment(
            id,
            stringField(body, "buyer_account_id"),
          );
        } else if (operation === "capture") {
          await this.runServiceFlow(
            "payment.capture",
            ["ledger", "settlement"],
            {
              payment_id: id,
            },
          );
          payment = this.service.capturePayment(id);
        } else {
          await this.runServiceFlow(
            "payment.refund",
            ["ledger", "settlement"],
            {
              payment_id: id,
            },
          );
          payment = this.service.refundPayment(id);
        }
        return this.ok({ success: true, payment });
      }

      return this.error(404, "not_found", "Endpoint not found");
    } catch (error) {
      if (error instanceof PaymentError) {
        return this.error(error.status, error.code, error.message);
      }
      if (error instanceof PlayerCapabilityError) {
        return this.error(error.status, error.code, error.message);
      }
      const message =
        error instanceof Error ? error.message : "Unexpected error";
      return this.error(500, "internal_error", message);
    }
  }

  private requireAdmin(request: ApiRequest): void {
    if (header(request, "x-admin-key") !== this.adminKey) {
      throw new PaymentError(
        "unauthorized",
        "Admin authentication required",
        401,
      );
    }
  }

  private requireSecurity(): SecurityControlPlane {
    if (!this.security) {
      throw new PaymentError(
        "security_not_configured",
        "Security control plane is not configured",
        503,
      );
    }
    return this.security;
  }

  private requirePlayerApi(): PlayerDeveloperApi {
    if (!this.playerApi) {
      throw new PaymentError(
        "player_tools_unavailable",
        "Player developer tools are not configured",
        503,
      );
    }
    return this.playerApi;
  }

  private requireEnterprise(): EnterpriseRuntime {
    if (!this.enterprise)
      throw new PaymentError(
        "service_unavailable",
        "Enterprise runtime unavailable",
      );
    return this.enterprise;
  }

  private requirePlayerIdentity(request: ApiRequest): string {
    const identity = header(request, "x-player-id");
    if (!identity)
      throw new PaymentError("unauthorized", "Player identity required", 401);
    return identity;
  }

  private requireMerchant(request: ApiRequest) {
    const apiKey = header(request, "x-api-key") ?? bearerToken(request);
    const merchant = apiKey
      ? this.service.getMerchantByApiKey(apiKey)
      : undefined;
    if (!merchant)
      throw new PaymentError(
        "unauthorized",
        "Merchant authentication required",
        401,
      );
    return merchant;
  }

  private requirePaymentOwner(
    paymentMerchantId: string,
    authenticatedMerchantId: string,
  ): void {
    if (paymentMerchantId !== authenticatedMerchantId) {
      throw new PaymentError(
        "forbidden",
        "Merchant does not own this payment",
        403,
      );
    }
  }

  private requireCheckoutToken(
    request: ApiRequest,
    session: { checkoutToken: string },
    queryToken?: string,
  ): void {
    const token = header(request, "x-checkout-token") ?? queryToken;
    if (!token || token !== session.checkoutToken) {
      throw new PaymentError(
        "invalid_checkout_token",
        "Checkout token is invalid",
        401,
      );
    }
  }

  private async runServiceFlow(
    operation: string,
    targets: string[],
    payload: Record<string, unknown>,
  ): Promise<void> {
    if (!this.mesh) return;
    const correlationId = `corr_${Random.id(10)}`;
    try {
      for (const target of targets) {
        await this.mesh.request({
          source: "gateway",
          target,
          path: `/internal/${operation}`,
          payload: { operation, ...payload },
          correlationId,
        });
      }
    } catch (error) {
      const message =
        error instanceof ServiceUnavailableError
          ? error.message
          : "Internal payment service unavailable";
      throw new PaymentError("service_unavailable", message, 503);
    }
  }

  private ok(body: Record<string, unknown>): ApiResponse {
    return { status: 200, body };
  }

  private error(status: number, code: string, message: string): ApiResponse {
    return { status, body: { success: false, error: { code, message } } };
  }
}

function parsePath(path: string): {
  path: string;
  query: Record<string, string>;
} {
  const [rawPath, rawQuery = ""] = path.split("?", 2);
  const query: Record<string, string> = {};
  for (const pair of rawQuery.split("&")) {
    if (!pair) continue;
    const [key, value = ""] = pair.split("=", 2);
    query[decodeURIComponent(key)] = decodeURIComponent(value);
  }
  return {
    path: rawPath.length > 1 ? rawPath.replace(/\/$/, "") : rawPath,
    query,
  };
}

function parseBody(raw?: string): Record<string, unknown> {
  if (!raw?.trim()) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("JSON body must be an object");
    }
    return value as Record<string, unknown>;
  } catch {
    throw new PaymentError("invalid_json", "Request body must be valid JSON");
  }
}

function stringField(
  body: Record<string, unknown>,
  key: string,
  required = true,
): string {
  const value = body[key];
  if (
    (value !== undefined && typeof value !== "string") ||
    (required && (typeof value !== "string" || !value.trim()))
  ) {
    throw new PaymentError("invalid_request", `${key} must be a string`);
  }
  return value as string;
}

function numberField(body: Record<string, unknown>, key: string): number {
  const value = body[key];
  if (typeof value !== "number")
    throw new PaymentError("invalid_request", `${key} must be a number`);
  return value;
}

function optionalNumber(value?: string): number | undefined {
  if (value === undefined || value === "") return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed))
    throw new PaymentError(
      "invalid_request",
      "Query parameter must be numeric",
    );
  return parsed;
}

function optionalNumberField(
  body: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = body[key];
  if (value === undefined) return undefined;
  if (typeof value !== "number")
    throw new PaymentError("invalid_request", `${key} must be a number`);
  return value;
}

function arrayField(body: Record<string, unknown>, key: string): string[] {
  const value = body[key];
  if (
    !Array.isArray(value) ||
    value.some((entry) => typeof entry !== "string")
  ) {
    throw new PaymentError(
      "invalid_request",
      `${key} must be an array of strings`,
    );
  }
  return value as string[];
}

function stringArrayField(
  body: Record<string, unknown>,
  key: string,
  required = true,
): string[] {
  const value = body[key];
  if (value === undefined && !required) return [];
  return arrayField(body, key);
}

function objectField(
  body: Record<string, unknown>,
  key: string,
  required = true,
): Record<string, unknown> | undefined {
  const value = body[key];
  if (value === undefined && !required) return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new PaymentError("invalid_request", `${key} must be an object`);
  return value as Record<string, unknown>;
}

function requestId(request: ApiRequest): string {
  return header(request, "x-request-id") ?? `req_${Random.id(10)}`;
}

function header(request: ApiRequest, name: string): string | undefined {
  const headers = request.headers ?? {};
  const key = Object.keys(headers).find(
    (candidate) => candidate.toLowerCase() === name,
  );
  return key ? headers[key] : undefined;
}

function bearerToken(request: ApiRequest): string | undefined {
  const authorization = header(request, "authorization");
  return authorization?.startsWith("Bearer ")
    ? authorization.slice(7)
    : undefined;
}

function match(path: string, expression: RegExp): string[] | undefined {
  const result = expression.exec(path);
  return result ? result.slice(1) : undefined;
}

function publicMerchant(merchant: {
  merchantId: string;
  name: string;
  apiKey: string;
  createdAt: number;
}) {
  return {
    merchant_id: merchant.merchantId,
    name: merchant.name,
    api_key: merchant.apiKey,
    created_at: merchant.createdAt,
  };
}

function publicCheckout(
  session: {
    sessionId: string;
    paymentId: string;
    merchantId: string;
    orderId: string;
    amount: number;
    description: string;
    checkoutToken: string;
    returnUrl?: string;
    status: string;
    createdAt: number;
    expiresAt: number;
    authorizedAt?: number;
    completedAt?: number;
  },
  includeToken = true,
) {
  return {
    checkout_id: session.sessionId,
    payment_id: session.paymentId,
    merchant_id: session.merchantId,
    order_id: session.orderId,
    amount: session.amount,
    description: session.description,
    status: session.status,
    return_url: session.returnUrl,
    checkout_url: `https://hackpay.test/v1/checkout/sessions/${session.sessionId}${
      includeToken
        ? `?checkout_token=${encodeURIComponent(session.checkoutToken)}`
        : ""
    }`,
    checkout_token: includeToken ? session.checkoutToken : undefined,
    created_at: session.createdAt,
    expires_at: session.expiresAt,
    authorized_at: session.authorizedAt,
    completed_at: session.completedAt,
  };
}
