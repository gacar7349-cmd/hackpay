import { Random } from "../core/random.js";
import type { SecuritySeverity } from "./siem.js";

export type IncidentStatus =
  | "DETECTED"
  | "TRIAGED"
  | "INVESTIGATING"
  | "CONFIRMED"
  | "CONTAINED"
  | "REMEDIATING"
  | "RECOVERING"
  | "RESOLVED"
  | "CLOSED";

export interface SecurityIncident {
  incidentId: string;
  title: string;
  severity: SecuritySeverity;
  service: string;
  zone: string;
  correlationId?: string;
  status: IncidentStatus;
  createdAt: number;
  updatedAt: number;
  evidenceIds: string[];
  actions: string[];
}

export interface IncidentCallbacks {
  quarantine?: (service: string) => void;
  release?: (service: string) => void;
  revokeSessions?: (identityId: string) => void;
  rotateKeys?: (identityId: string) => void;
}

const ALLOWED: Record<IncidentStatus, IncidentStatus[]> = {
  DETECTED: ["TRIAGED", "CLOSED"],
  TRIAGED: ["INVESTIGATING", "CONTAINED", "CLOSED"],
  INVESTIGATING: ["CONFIRMED", "CONTAINED", "CLOSED"],
  CONFIRMED: ["CONTAINED", "CLOSED"],
  CONTAINED: ["REMEDIATING", "RECOVERING"],
  REMEDIATING: ["RECOVERING", "CONTAINED"],
  RECOVERING: ["RESOLVED", "CONTAINED"],
  RESOLVED: ["CLOSED"],
  CLOSED: [],
};

export class IncidentResponseService {
  private readonly incidents = new Map<string, SecurityIncident>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly callbacks: IncidentCallbacks = {},
  ) {}

  open(input: {
    title: string;
    severity: SecuritySeverity;
    service: string;
    zone: string;
    correlationId?: string;
    evidenceIds?: string[];
  }): SecurityIncident {
    const at = this.now();
    const incident: SecurityIncident = {
      incidentId: `inc_${Random.id(12)}`,
      title: input.title,
      severity: input.severity,
      service: input.service,
      zone: input.zone,
      correlationId: input.correlationId,
      status: "DETECTED",
      createdAt: at,
      updatedAt: at,
      evidenceIds: [...(input.evidenceIds ?? [])],
      actions: [],
    };
    this.incidents.set(incident.incidentId, incident);
    return cloneIncident(incident);
  }

  transition(
    incidentId: string,
    next: IncidentStatus,
    action?: string,
  ): SecurityIncident {
    const incident = this.require(incidentId);
    if (!ALLOWED[incident.status].includes(next)) {
      throw new Error(
        `Invalid incident transition ${incident.status} -> ${next}`,
      );
    }
    incident.status = next;
    incident.updatedAt = this.now();
    if (action) incident.actions.push(action);
    if (next === "CONTAINED") {
      this.callbacks.quarantine?.(incident.service);
      incident.actions.push(`service_quarantined:${incident.service}`);
    }
    if (next === "RECOVERING") {
      this.callbacks.release?.(incident.service);
      incident.actions.push(`service_released:${incident.service}`);
    }
    return cloneIncident(incident);
  }

  attachEvidence(incidentId: string, evidenceId: string): void {
    const incident = this.require(incidentId);
    if (!incident.evidenceIds.includes(evidenceId))
      incident.evidenceIds.push(evidenceId);
    incident.updatedAt = this.now();
  }

  list(): SecurityIncident[] {
    return [...this.incidents.values()].map(cloneIncident);
  }

  get(incidentId: string): SecurityIncident | undefined {
    const incident = this.incidents.get(incidentId);
    return incident ? cloneIncident(incident) : undefined;
  }

  private require(incidentId: string): SecurityIncident {
    const incident = this.incidents.get(incidentId);
    if (!incident) throw new Error(`Unknown incident: ${incidentId}`);
    return incident;
  }
}

function cloneIncident(incident: SecurityIncident): SecurityIncident {
  return {
    ...incident,
    evidenceIds: [...incident.evidenceIds],
    actions: [...incident.actions],
  };
}
