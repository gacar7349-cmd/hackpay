import { Random } from "../core/random.js";
import type { SecurityEvent } from "./siem.js";

export interface EvidenceItem {
  evidenceId: string;
  source: string;
  capturedAt: number;
  payload: Record<string, unknown>;
  integrityDigest: string;
  retentionUntil?: number;
}

export interface ForensicCase {
  caseId: string;
  title: string;
  incidentId?: string;
  status: "open" | "closed";
  createdAt: number;
  evidence: EvidenceItem[];
  findings: string[];
}

/** Tamper-evident investigation records for the local simulation. */
export class ForensicsService {
  private readonly cases = new Map<string, ForensicCase>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  createCase(title: string, incidentId?: string): ForensicCase {
    const forensicCase: ForensicCase = {
      caseId: `case_${Random.id(12)}`,
      title,
      incidentId,
      status: "open",
      createdAt: this.now(),
      evidence: [],
      findings: [],
    };
    this.cases.set(forensicCase.caseId, forensicCase);
    return cloneCase(forensicCase);
  }

  addEvidence(
    caseId: string,
    source: string,
    payload: Record<string, unknown>,
    retentionUntil?: number,
  ): EvidenceItem {
    const forensicCase = this.requireCase(caseId);
    if (forensicCase.status === "closed")
      throw new Error("Forensic case is closed");
    const item: EvidenceItem = {
      evidenceId: `ev_${Random.id(12)}`,
      source,
      capturedAt: this.now(),
      payload: cloneData(payload),
      integrityDigest: digest(payload),
      retentionUntil,
    };
    forensicCase.evidence.push(item);
    return cloneEvidence(item);
  }

  addEvent(caseId: string, event: SecurityEvent): EvidenceItem {
    return this.addEvidence(caseId, `siem:${event.eventId}`, {
      eventId: event.eventId,
      category: event.category,
      severity: event.severity,
      service: event.service,
      zone: event.zone,
      correlationId: event.correlationId,
      summary: event.summary,
      at: event.at,
    });
  }

  addFinding(caseId: string, finding: string): void {
    const forensicCase = this.requireCase(caseId);
    if (!forensicCase.findings.includes(finding))
      forensicCase.findings.push(finding);
  }

  verifyEvidence(
    caseId: string,
  ): Array<{ evidenceId: string; intact: boolean }> {
    const forensicCase = this.requireCase(caseId);
    return forensicCase.evidence.map((item) => ({
      evidenceId: item.evidenceId,
      intact: item.integrityDigest === digest(item.payload),
    }));
  }

  closeCase(caseId: string): void {
    this.requireCase(caseId).status = "closed";
  }

  listCases(): ForensicCase[] {
    return [...this.cases.values()].map(cloneCase);
  }

  getCase(caseId: string): ForensicCase | undefined {
    const forensicCase = this.cases.get(caseId);
    return forensicCase ? cloneCase(forensicCase) : undefined;
  }

  private requireCase(caseId: string): ForensicCase {
    const forensicCase = this.cases.get(caseId);
    if (!forensicCase) throw new Error(`Unknown forensic case: ${caseId}`);
    return forensicCase;
  }
}

function cloneCase(forensicCase: ForensicCase): ForensicCase {
  return {
    ...forensicCase,
    evidence: forensicCase.evidence.map(cloneEvidence),
    findings: [...forensicCase.findings],
  };
}

function cloneEvidence(item: EvidenceItem): EvidenceItem {
  return { ...item, payload: cloneData(item.payload) };
}

function cloneData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}

/** Stable local digest; not a cryptographic signature or multiplayer proof. */
function digest(value: unknown): string {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}
