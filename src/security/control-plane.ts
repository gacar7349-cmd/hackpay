import type { IdentityService } from "./identity.js";
import type { LogicalFirewall } from "./firewall.js";
import type { ForensicsService } from "./forensics.js";
import type { IncidentResponseService } from "./incident-response.js";
import type { SecurityLifecycle } from "./security-lifecycle.js";
import type { SecurityOperationsCenter } from "./siem.js";
import type { SecurityPolicyEngine } from "./security-policy.js";

export class SecurityControlPlane {
  constructor(
    readonly identities: IdentityService,
    readonly policies: SecurityPolicyEngine,
    readonly firewall: LogicalFirewall,
    readonly soc: SecurityOperationsCenter,
    readonly forensics: ForensicsService,
    readonly incidents: IncidentResponseService,
    readonly lifecycle: SecurityLifecycle,
  ) {}

  getStatus() {
    return {
      identityCount: this.identities.list().length,
      activeSessions: this.identities.getActiveSessionCount(),
      policyVersion: this.policies.getVersion(),
      firewall: this.firewall.getStatus(),
      siem: this.soc.getStatus(),
      incidentCount: this.incidents.list().length,
      forensicCaseCount: this.forensics.listCases().length,
      lifecycleChecks: this.lifecycle.getResults().length,
    };
  }
}
