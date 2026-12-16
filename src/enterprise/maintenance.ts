import { Random } from "../core/random.js";

export type MaintenanceStatus =
  "scheduled" | "active" | "completed" | "cancelled";

export interface MaintenanceWindow {
  maintenanceId: string;
  serviceId: string;
  title: string;
  startsAt: number;
  endsAt: number;
  status: MaintenanceStatus;
  owner: string;
}

export class MaintenanceService {
  private readonly windows = new Map<string, MaintenanceWindow>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  schedule(
    input: Omit<MaintenanceWindow, "maintenanceId" | "status">,
  ): MaintenanceWindow {
    if (input.endsAt <= input.startsAt)
      throw new Error("Maintenance end must be after start");
    const window: MaintenanceWindow = {
      ...input,
      maintenanceId: `maint_${Random.id(10)}`,
      status: "scheduled",
    };
    this.windows.set(window.maintenanceId, window);
    return { ...window };
  }

  refresh(): MaintenanceWindow[] {
    const at = this.now();
    for (const window of this.windows.values()) {
      if (window.status === "cancelled" || window.status === "completed")
        continue;
      if (at >= window.endsAt) window.status = "completed";
      else if (at >= window.startsAt) window.status = "active";
    }
    return this.list();
  }

  cancel(maintenanceId: string): void {
    const window = this.windows.get(maintenanceId);
    if (!window)
      throw new Error(`Unknown maintenance window: ${maintenanceId}`);
    if (window.status === "completed")
      throw new Error("Completed maintenance cannot be cancelled");
    window.status = "cancelled";
  }

  list(): MaintenanceWindow[] {
    return [...this.windows.values()].map((window) => ({ ...window }));
  }

  exportState(): MaintenanceWindow[] {
    return this.list();
  }

  restoreState(windows: MaintenanceWindow[]): void {
    this.windows.clear();
    for (const window of windows.slice(-100)) {
      if (
        window.maintenanceId &&
        window.serviceId &&
        window.endsAt > window.startsAt
      ) {
        this.windows.set(window.maintenanceId, { ...window });
      }
    }
  }
}
