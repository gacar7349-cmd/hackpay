import type { EnterpriseRuntime } from "../enterprise/runtime.js";
import type {
  EventQuery,
  EventQueryResult,
} from "../observability/event-query.js";
import { EventQueryEngine } from "../observability/event-query.js";
import { PlayerCapabilityService } from "./permissions.js";

export class PlayerDeveloperApi {
  readonly version = "2026-12-16";

  constructor(
    private readonly runtime: EnterpriseRuntime,
    private readonly events: EventQueryEngine,
    private readonly capabilities: PlayerCapabilityService,
  ) {}

  getReference() {
    return this.runtime.getDeveloperPortal();
  }

  queryEvents(identityId: string, query: EventQuery = {}): EventQueryResult {
    const capability = this.capabilities.require(identityId, "events:read");
    const pageSize = Math.min(query.pageSize ?? 25, capability.maxPageSize);
    return this.events.query({ ...query, pageSize });
  }

  getOperations(identityId: string) {
    this.capabilities.require(identityId, "operations:read");
    return this.runtime.getOperationsData();
  }

  getSandbox(identityId: string) {
    this.capabilities.require(identityId, "sandbox:read");
    return { sandboxPayments: this.runtime.paymentSandbox.list() };
  }

  createOperation(
    identityId: string,
    input: Omit<
      Parameters<EnterpriseRuntime["createPlayerOperation"]>[0],
      "playerIdentityId"
    >,
  ) {
    return this.runtime.createPlayerOperation({
      ...input,
      playerIdentityId: identityId,
    });
  }

  createJob(
    identityId: string,
    input: Omit<
      Parameters<EnterpriseRuntime["createPlayerJob"]>[0],
      "ownerIdentityId"
    >,
  ) {
    const capability = this.capabilities.require(
      identityId,
      "operations:create",
    );
    for (const permission of input.permissions) {
      if (
        !capability.capabilities.includes("*") &&
        !capability.capabilities.includes(permission)
      ) {
        throw new Error(`Job permission denied: ${permission}`);
      }
    }
    return this.runtime.createPlayerJob({
      ...input,
      ownerIdentityId: identityId,
    });
  }

  getJobs(identityId: string) {
    return this.runtime.getPlayerJobs(identityId);
  }
}
