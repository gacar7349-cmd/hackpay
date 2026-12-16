import type { ServiceDefinition, ServiceStatus } from "../core/service-mesh.js";
import type { SecurityZone } from "../core/scenario-engine.js";

export type Department =
  | "Finance"
  | "Engineering"
  | "Infrastructure"
  | "Cybersecurity"
  | "Customer Support"
  | "Compliance"
  | "Management"
  | "Research and Development";

export interface EmployeeRecord {
  employeeId: string;
  name: string;
  department: Department;
  role: string;
  responsibilities: string[];
  assignedServices: string[];
  permissions: string[];
  workHours: { start: number; end: number };
  availability: "available" | "busy" | "off_shift";
  currentTask?: string;
}

export interface EnterpriseServiceRecord {
  serviceId: string;
  hostname: string;
  zone: SecurityZone;
  version: string;
  previousVersion?: string;
  deployedAt: number;
  configurationVersion: number;
  compatibility: string[];
  integrity: "verified" | "review_required" | "degraded";
  maintenanceStatus: "none" | "scheduled" | "active" | "completed";
  status: ServiceStatus;
  securityState: "normal" | "elevated_monitoring" | "quarantined";
  dependencies: string[];
  capacity: number;
  queueDepth: number;
  activeRequests: number;
  updatedAt: number;
  history: ServiceChange[];
}

export interface ServiceChange {
  changeId: string;
  type:
    | "registered"
    | "version"
    | "configuration"
    | "status"
    | "rollback"
    | "restart";
  actor: string;
  at: number;
  from?: string;
  to?: string;
  description: string;
}

export interface EmployeeActivity {
  activityId: string;
  employeeId: string;
  serviceId?: string;
  description: string;
  at: number;
}

export class EnterpriseRegistry {
  private readonly employees = new Map<string, EmployeeRecord>();
  private readonly services = new Map<string, EnterpriseServiceRecord>();
  private readonly activities: EmployeeActivity[] = [];

  constructor(private readonly now: () => number = () => Date.now()) {
    this.registerDefaultEmployees();
  }

  registerService(definition: ServiceDefinition): void {
    if (this.services.has(definition.serviceId)) return;
    this.services.set(definition.serviceId, {
      serviceId: definition.serviceId,
      hostname: definition.hostname,
      zone: definition.zone,
      version: definition.version,
      deployedAt: this.now(),
      configurationVersion: 1,
      compatibility: [...definition.dependencies],
      integrity: "verified",
      maintenanceStatus: "none",
      status: "online",
      securityState: "normal",
      dependencies: [...definition.dependencies],
      capacity: definition.capacity,
      queueDepth: 0,
      activeRequests: 0,
      updatedAt: this.now(),
      history: [
        {
          changeId: "change_1",
          type: "registered",
          actor: "system",
          at: this.now(),
          to: definition.version,
          description: "Service registered in the virtual enterprise",
        },
      ],
    });
  }

  registerEmployee(employee: EmployeeRecord): void {
    if (this.employees.has(employee.employeeId)) {
      throw new Error(`Employee already registered: ${employee.employeeId}`);
    }
    this.employees.set(employee.employeeId, cloneEmployee(employee));
  }

  listEmployees(): EmployeeRecord[] {
    return [...this.employees.values()].map(cloneEmployee);
  }

  getEmployee(employeeId: string): EmployeeRecord | undefined {
    const employee = this.employees.get(employeeId);
    return employee ? cloneEmployee(employee) : undefined;
  }

  listServices(): EnterpriseServiceRecord[] {
    return [...this.services.values()].map(cloneService);
  }

  getService(serviceId: string): EnterpriseServiceRecord | undefined {
    const service = this.services.get(serviceId);
    return service ? cloneService(service) : undefined;
  }

  updateService(
    serviceId: string,
    patch: Partial<
      Pick<
        EnterpriseServiceRecord,
        | "status"
        | "securityState"
        | "version"
        | "queueDepth"
        | "activeRequests"
        | "maintenanceStatus"
        | "integrity"
      >
    >,
  ): EnterpriseServiceRecord {
    const service = this.services.get(serviceId);
    if (!service) throw new Error(`Unknown enterprise service: ${serviceId}`);
    Object.assign(service, patch, { updatedAt: this.now() });
    this.addHistory(
      service,
      patch.version ? "version" : "status",
      "system",
      "Service state synchronized",
    );
    return cloneService(service);
  }

  deployVersion(
    serviceId: string,
    version: string,
    actor: string,
    compatibility: string[] = [],
  ): EnterpriseServiceRecord {
    const service = this.requireService(serviceId);
    if (!version.trim() || version === service.version)
      throw new Error("A new service version is required");
    const previous = service.version;
    service.previousVersion = previous;
    service.version = version;
    service.deployedAt = this.now();
    service.compatibility = [...compatibility];
    service.integrity = "verified";
    service.updatedAt = this.now();
    this.addHistory(
      service,
      "version",
      actor,
      `Deployed ${version}`,
      previous,
      version,
    );
    return cloneService(service);
  }

  rollback(serviceId: string, actor: string): EnterpriseServiceRecord {
    const service = this.requireService(serviceId);
    if (!service.previousVersion)
      throw new Error("No previous service version available");
    const current = service.version;
    service.version = service.previousVersion;
    service.previousVersion = current;
    service.deployedAt = this.now();
    service.integrity = "review_required";
    service.updatedAt = this.now();
    this.addHistory(
      service,
      "rollback",
      actor,
      `Rolled back to ${service.version}`,
      current,
      service.version,
    );
    return cloneService(service);
  }

  updateConfiguration(
    serviceId: string,
    actor: string,
    description: string,
  ): EnterpriseServiceRecord {
    const service = this.requireService(serviceId);
    service.configurationVersion += 1;
    service.updatedAt = this.now();
    this.addHistory(service, "configuration", actor, description);
    return cloneService(service);
  }

  restart(serviceId: string, actor: string): EnterpriseServiceRecord {
    const service = this.requireService(serviceId);
    service.status = "online";
    service.updatedAt = this.now();
    this.addHistory(
      service,
      "restart",
      actor,
      "Service restarted after maintenance",
    );
    return cloneService(service);
  }

  getHistory(serviceId: string): ServiceChange[] {
    return [...this.requireService(serviceId).history].map((entry) => ({
      ...entry,
    }));
  }

  recordActivity(
    input: Omit<EmployeeActivity, "activityId" | "at">,
  ): EmployeeActivity {
    const activity: EmployeeActivity = {
      ...input,
      activityId: `activity_${this.activities.length + 1}`,
      at: this.now(),
    };
    this.activities.push(activity);
    if (this.activities.length > 250) this.activities.shift();
    return { ...activity };
  }

  listActivities(): EmployeeActivity[] {
    return this.activities.map((activity) => ({ ...activity }));
  }

  exportState() {
    return {
      employees: this.listEmployees(),
      services: this.listServices(),
      activities: this.listActivities(),
    };
  }

  restoreState(state: ReturnType<EnterpriseRegistry["exportState"]>): void {
    if (
      !state ||
      !Array.isArray(state.employees) ||
      !Array.isArray(state.services)
    )
      return;
    this.employees.clear();
    this.services.clear();
    this.activities.length = 0;
    for (const employee of state.employees.slice(-100))
      this.employees.set(employee.employeeId, cloneEmployee(employee));
    for (const service of state.services.slice(-100))
      this.services.set(service.serviceId, cloneService(service));
    for (const activity of state.activities.slice(-250))
      this.activities.push({ ...activity });
  }

  private registerDefaultEmployees(): void {
    const employees: EmployeeRecord[] = [
      {
        employeeId: "emp_finance_01",
        name: "Mira Vogt",
        department: "Finance",
        role: "Settlement Analyst",
        responsibilities: ["ledger reconciliation", "refund review"],
        assignedServices: ["ledger", "settlement"],
        permissions: ["ledger:read", "settlement:review"],
        workHours: { start: 8, end: 17 },
        availability: "available",
      },
      {
        employeeId: "emp_security_01",
        name: "Jonas Kaya",
        department: "Cybersecurity",
        role: "Incident Responder",
        responsibilities: ["alert triage", "forensic review"],
        assignedServices: ["monitor", "logs", "backup"],
        permissions: ["security:read", "incident:triage", "forensics:read"],
        workHours: { start: 7, end: 19 },
        availability: "available",
      },
      {
        employeeId: "emp_infra_01",
        name: "Lena Hartmann",
        department: "Infrastructure",
        role: "Network Administrator",
        responsibilities: ["service health", "maintenance windows"],
        assignedServices: ["gateway", "auth", "queue"],
        permissions: ["network:read", "maintenance:manage"],
        workHours: { start: 9, end: 18 },
        availability: "busy",
        currentTask: "Reviewing gateway firewall posture",
      },
      {
        employeeId: "emp_support_01",
        name: "Emil Santos",
        department: "Customer Support",
        role: "Payment Support Specialist",
        responsibilities: ["merchant tickets", "checkout assistance"],
        assignedServices: ["gateway", "payments"],
        permissions: ["ticket:read", "ticket:update"],
        workHours: { start: 10, end: 19 },
        availability: "available",
      },
    ];
    for (const employee of employees) this.registerEmployee(employee);
  }

  private requireService(serviceId: string): EnterpriseServiceRecord {
    const service = this.services.get(serviceId);
    if (!service) throw new Error(`Unknown enterprise service: ${serviceId}`);
    return service;
  }

  private addHistory(
    service: EnterpriseServiceRecord,
    type: ServiceChange["type"],
    actor: string,
    description: string,
    from?: string,
    to?: string,
  ): void {
    service.history.push({
      changeId: `change_${service.history.length + 1}`,
      type,
      actor,
      at: this.now(),
      from,
      to,
      description,
    });
    if (service.history.length > 50) service.history.shift();
  }
}

function cloneEmployee(employee: EmployeeRecord): EmployeeRecord {
  return {
    ...employee,
    responsibilities: [...employee.responsibilities],
    assignedServices: [...employee.assignedServices],
    permissions: [...employee.permissions],
    workHours: { ...employee.workHours },
  };
}

function cloneService(
  service: EnterpriseServiceRecord,
): EnterpriseServiceRecord {
  return {
    ...service,
    dependencies: [...service.dependencies],
    compatibility: [...service.compatibility],
    history: service.history.map((entry) => ({ ...entry })),
  };
}
