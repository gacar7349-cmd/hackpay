import type { StateStore } from "../persistence/state-store.js";
import {
  CURRENT_STATE_SCHEMA,
  migrateState,
} from "../persistence/migrations.js";
import { Random } from "../core/random.js";

export type ExpertScenarioId =
  | "payment-infrastructure-investigation"
  | "enterprise-security-research"
  | "financial-reconciliation"
  | "long-term-monitoring"
  | "enterprise-incident";

export type ExpertScenarioState =
  "active" | "blocked" | "completed" | "failed" | "abandoned";

export interface ExpertScenarioDefinition {
  scenarioId: ExpertScenarioId;
  title: string;
  summary: string;
  systems: string[];
  evidence: Array<{ evidenceId: string; label: string; source: string }>;
  findings: Array<{
    findingId: string;
    label: string;
    requiredEvidence: string[];
  }>;
  economicConsequences: string[];
}

export interface ExpertScenarioInstance {
  instanceId: string;
  scenarioId: ExpertScenarioId;
  playerIdentityId: string;
  operationId: string;
  state: ExpertScenarioState;
  stateVersion: number;
  startedAt: number;
  updatedAt: number;
  observedEvidence: string[];
  acceptedFindings: string[];
  consequences: string[];
  lastError?: string;
}

const DEFINITIONS: ExpertScenarioDefinition[] = [
  {
    scenarioId: "payment-infrastructure-investigation",
    title: "Payment Infrastructure Investigation",
    summary:
      "Correlate gateway, risk, payment, settlement and monitoring evidence.",
    systems: ["gateway", "risk", "payments", "settlement", "monitor"],
    evidence: [
      {
        evidenceId: "gateway-correlation",
        label: "Gateway correlation trail",
        source: "gateway",
      },
      {
        evidenceId: "risk-decision",
        label: "Risk decision record",
        source: "risk",
      },
      {
        evidenceId: "settlement-delay",
        label: "Settlement delay record",
        source: "settlement",
      },
    ],
    findings: [
      {
        findingId: "processing-order",
        label: "Processing order reconstructed",
        requiredEvidence: ["gateway-correlation", "risk-decision"],
      },
      {
        findingId: "settlement-cause",
        label: "Settlement cause isolated",
        requiredEvidence: ["risk-decision", "settlement-delay"],
      },
    ],
    economicConsequences: [
      "review queue increases",
      "settlement remains quarantined until reconciliation",
    ],
  },
  {
    scenarioId: "enterprise-security-research",
    title: "Enterprise Security Research",
    summary:
      "Compare service versions, permissions and policy evidence in an isolated scope.",
    systems: ["identity", "firewall", "siem", "service-registry"],
    evidence: [
      {
        evidenceId: "service-version",
        label: "Service version inventory",
        source: "service-registry",
      },
      {
        evidenceId: "permission-boundary",
        label: "Permission boundary",
        source: "identity",
      },
      {
        evidenceId: "policy-history",
        label: "Policy version history",
        source: "firewall",
      },
    ],
    findings: [
      {
        findingId: "exposure-path",
        label: "Exposure path documented",
        requiredEvidence: ["service-version", "permission-boundary"],
      },
      {
        findingId: "policy-gap",
        label: "Policy gap reproduced in the sandbox",
        requiredEvidence: ["permission-boundary", "policy-history"],
      },
    ],
    economicConsequences: [
      "security review budget is reserved",
      "a validated report can enter the bounty workflow",
    ],
  },
  {
    scenarioId: "financial-reconciliation",
    title: "Financial Reconciliation",
    summary:
      "Reconcile synthetic payments, ledger references, queue state and settlement records.",
    systems: ["payments", "ledger", "queue", "settlement", "treasury"],
    evidence: [
      {
        evidenceId: "payment-reference",
        label: "Payment booking reference",
        source: "payments",
      },
      {
        evidenceId: "ledger-postings",
        label: "Balanced ledger postings",
        source: "ledger",
      },
      {
        evidenceId: "batch-state",
        label: "Settlement batch state",
        source: "settlement",
      },
    ],
    findings: [
      {
        findingId: "ledger-balanced",
        label: "Debit and credit totals reconcile",
        requiredEvidence: ["payment-reference", "ledger-postings"],
      },
      {
        findingId: "batch-reconciled",
        label: "Settlement batch reconciled",
        requiredEvidence: ["ledger-postings", "batch-state"],
      },
    ],
    economicConsequences: [
      "unreconciled funds remain reserved",
      "a duplicate payout is prevented",
    ],
  },
  {
    scenarioId: "long-term-monitoring",
    title: "Long-Term Monitoring Operation",
    summary:
      "Build a repeatable, allowlisted observation workflow over virtual services.",
    systems: ["monitor", "event-query", "operations", "jobs"],
    evidence: [
      {
        evidenceId: "baseline-snapshot",
        label: "Baseline service snapshot",
        source: "monitor",
      },
      {
        evidenceId: "change-event",
        label: "Version or availability change",
        source: "event-query",
      },
      {
        evidenceId: "correlation-report",
        label: "Correlated observation report",
        source: "jobs",
      },
    ],
    findings: [
      {
        findingId: "baseline-established",
        label: "Baseline established",
        requiredEvidence: ["baseline-snapshot"],
      },
      {
        findingId: "change-correlated",
        label: "Change correlated without guessing",
        requiredEvidence: [
          "baseline-snapshot",
          "change-event",
          "correlation-report",
        ],
      },
    ],
    economicConsequences: [
      "monitoring capacity is consumed",
      "periodic reward eligibility is evaluated by the server",
    ],
  },
  {
    scenarioId: "enterprise-incident",
    title: "Enterprise Incident",
    summary:
      "Contain and recover a multi-service incident using evidence and authorized workflows.",
    systems: [
      "siem",
      "incident-response",
      "identity",
      "service-mesh",
      "treasury",
    ],
    evidence: [
      {
        evidenceId: "correlated-alert",
        label: "Correlated security alert",
        source: "siem",
      },
      {
        evidenceId: "affected-service",
        label: "Affected service state",
        source: "service-mesh",
      },
      {
        evidenceId: "recovery-check",
        label: "Recovery consistency check",
        source: "incident-response",
      },
    ],
    findings: [
      {
        findingId: "incident-scoped",
        label: "Incident scope confirmed",
        requiredEvidence: ["correlated-alert", "affected-service"],
      },
      {
        findingId: "recovery-safe",
        label: "Recovery is safe to resume",
        requiredEvidence: ["affected-service", "recovery-check"],
      },
    ],
    economicConsequences: [
      "incident response costs are recorded",
      "quarantined services require recovery approval",
    ],
  },
];

export class ExpertScenarioService {
  private readonly instances = new Map<string, ExpertScenarioInstance>();
  private readonly maxActive = 100;

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly store?: StateStore,
    private readonly key = "expert-scenarios",
  ) {
    const raw = store?.get<unknown>(key);
    if (!raw) return;
    try {
      const state = migrateState<ExpertScenarioInstance[]>(raw, [], this.now());
      for (const instance of state.data.slice(-250)) {
        if (isInstance(instance))
          this.instances.set(instance.instanceId, clone(instance));
      }
    } catch {
      store?.remove(key);
    }
  }

  definitions(): ExpertScenarioDefinition[] {
    return DEFINITIONS.map(cloneDefinition);
  }

  start(input: {
    scenarioId: ExpertScenarioId;
    playerIdentityId: string;
    operationId: string;
  }): ExpertScenarioInstance {
    const definition = this.requireDefinition(input.scenarioId);
    const active = [...this.instances.values()].filter(
      (instance) =>
        instance.state === "active" &&
        instance.playerIdentityId === input.playerIdentityId,
    ).length;
    if (active >= this.maxActive)
      throw new Error("Active scenario limit exceeded");
    const at = this.now();
    const instance: ExpertScenarioInstance = {
      instanceId: `scenario_${Random.id(12)}`,
      scenarioId: definition.scenarioId,
      playerIdentityId: input.playerIdentityId,
      operationId: input.operationId,
      state: "active",
      stateVersion: 1,
      startedAt: at,
      updatedAt: at,
      observedEvidence: [],
      acceptedFindings: [],
      consequences: [],
    };
    this.instances.set(instance.instanceId, instance);
    this.persist();
    return clone(instance);
  }

  observe(instanceId: string, evidenceId: string): ExpertScenarioInstance {
    const instance = this.requireActive(instanceId);
    const definition = this.requireDefinition(instance.scenarioId);
    if (
      !definition.evidence.some(
        (evidence) => evidence.evidenceId === evidenceId,
      )
    )
      throw new Error("Evidence is not available in this scenario");
    if (!instance.observedEvidence.includes(evidenceId))
      instance.observedEvidence.push(evidenceId);
    this.touch(instance);
    return clone(instance);
  }

  analyze(instanceId: string, findingId: string): ExpertScenarioInstance {
    const instance = this.requireActive(instanceId);
    const definition = this.requireDefinition(instance.scenarioId);
    const finding = definition.findings.find(
      (candidate) => candidate.findingId === findingId,
    );
    if (!finding) throw new Error("Finding is not available in this scenario");
    if (
      !finding.requiredEvidence.every((id) =>
        instance.observedEvidence.includes(id),
      )
    )
      throw new Error("Required evidence is incomplete");
    if (!instance.acceptedFindings.includes(findingId))
      instance.acceptedFindings.push(findingId);
    this.touch(instance);
    return clone(instance);
  }

  complete(instanceId: string): ExpertScenarioInstance {
    const instance = this.requireActive(instanceId);
    const definition = this.requireDefinition(instance.scenarioId);
    if (
      !definition.findings.every((finding) =>
        instance.acceptedFindings.includes(finding.findingId),
      )
    )
      throw new Error("Scenario findings are incomplete");
    instance.state = "completed";
    instance.consequences = [...definition.economicConsequences];
    this.touch(instance);
    return clone(instance);
  }

  fail(instanceId: string, reason: string): ExpertScenarioInstance {
    const instance = this.requireActive(instanceId);
    instance.state = "failed";
    instance.lastError = reason.slice(0, 240);
    this.touch(instance);
    return clone(instance);
  }

  abandon(instanceId: string): ExpertScenarioInstance {
    const instance = this.requireActive(instanceId);
    instance.state = "abandoned";
    this.touch(instance);
    return clone(instance);
  }

  list(playerIdentityId?: string): ExpertScenarioInstance[] {
    return [...this.instances.values()]
      .filter(
        (instance) =>
          !playerIdentityId || instance.playerIdentityId === playerIdentityId,
      )
      .map(clone);
  }

  get(instanceId: string): ExpertScenarioInstance | undefined {
    const instance = this.instances.get(instanceId);
    return instance ? clone(instance) : undefined;
  }

  private requireActive(instanceId: string): ExpertScenarioInstance {
    const instance = this.instances.get(instanceId);
    if (!instance) throw new Error(`Unknown scenario: ${instanceId}`);
    if (instance.state !== "active")
      throw new Error(`Scenario is ${instance.state}`);
    return instance;
  }

  private requireDefinition(
    scenarioId: ExpertScenarioId,
  ): ExpertScenarioDefinition {
    const definition = DEFINITIONS.find(
      (candidate) => candidate.scenarioId === scenarioId,
    );
    if (!definition) throw new Error(`Unknown expert scenario: ${scenarioId}`);
    return definition;
  }

  private touch(instance: ExpertScenarioInstance): void {
    instance.updatedAt = this.now();
    instance.stateVersion += 1;
    this.persist();
  }

  private persist(): void {
    this.trimHistory();
    this.store?.set(this.key, {
      schemaVersion: CURRENT_STATE_SCHEMA,
      savedAt: this.now(),
      data: [...this.instances.values()],
    });
  }

  private trimHistory(): void {
    if (this.instances.size <= 250) return;
    for (const [instanceId, instance] of this.instances) {
      if (this.instances.size <= 250) break;
      if (instance.state !== "active") this.instances.delete(instanceId);
    }
    while (this.instances.size > 250)
      this.instances.delete(this.instances.keys().next().value as string);
  }
}

function isInstance(value: unknown): value is ExpertScenarioInstance {
  if (!value || typeof value !== "object") return false;
  const instance = value as Partial<ExpertScenarioInstance>;
  return (
    typeof instance.instanceId === "string" &&
    typeof instance.scenarioId === "string" &&
    typeof instance.playerIdentityId === "string" &&
    typeof instance.operationId === "string" &&
    Array.isArray(instance.observedEvidence) &&
    Array.isArray(instance.acceptedFindings)
  );
}

function clone(instance: ExpertScenarioInstance): ExpertScenarioInstance {
  return {
    ...instance,
    observedEvidence: [...instance.observedEvidence],
    acceptedFindings: [...instance.acceptedFindings],
    consequences: [...instance.consequences],
  };
}

function cloneDefinition(
  definition: ExpertScenarioDefinition,
): ExpertScenarioDefinition {
  return {
    ...definition,
    systems: [...definition.systems],
    evidence: definition.evidence.map((evidence) => ({ ...evidence })),
    findings: definition.findings.map((finding) => ({
      ...finding,
      requiredEvidence: [...finding.requiredEvidence],
    })),
    economicConsequences: [...definition.economicConsequences],
  };
}
