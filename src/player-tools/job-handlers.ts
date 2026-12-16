import type { EnterpriseRuntime } from "../enterprise/runtime.js";
import type { VirtualJob, JobResult } from "./job-manager.js";

export type JobTaskType =
  | "event_query"
  | "aggregation"
  | "service_monitor"
  | "sandbox_analysis"
  | "operation_monitor"
  | "merchant_report"
  | "settlement_report"
  | "notification";

export interface JobHandlerContext {
  runtime: EnterpriseRuntime;
  now: number;
}

type Handler = (
  input: Record<string, unknown>,
  context: JobHandlerContext,
) => Record<string, unknown>;

/** Allowlisted, deterministic handlers. Player data is input only; no eval or source execution is performed. */
export class PlayerJobHandlerRegistry {
  private readonly handlers = new Map<JobTaskType, Handler>();

  register(type: JobTaskType, handler: Handler): void {
    this.handlers.set(type, handler);
  }

  registerBuiltIns(): void {
    this.register("event_query", (input, context) => ({
      result: context.runtime.eventQueries.query(input as never),
    }));
    this.register("service_monitor", (_input, context) => ({
      services: context.runtime.getPublicStatus().services,
    }));
    this.register("sandbox_analysis", (_input, context) => ({
      payments: context.runtime.paymentSandbox.list(),
    }));
    this.register("operation_monitor", (_input, context) => ({
      operations: context.runtime.operations.refresh(),
    }));
    this.register("merchant_report", (input, context) => ({
      report: context.runtime.getMerchantPortal(
        typeof input.merchantId === "string" ? input.merchantId : undefined,
      ),
    }));
    this.register("settlement_report", (_input, context) => ({
      settlements: context.runtime.getFinancialOperationsData().settlements,
    }));
    this.register("aggregation", (input, context) => ({
      events: context.runtime.eventQueries.query({ pageSize: 50 }),
      groupBy: input.groupBy ?? "type",
    }));
    this.register("notification", (input) => ({
      delivered: true,
      message:
        typeof input.message === "string"
          ? input.message.slice(0, 240)
          : "HackPay notification",
    }));
  }

  run(job: VirtualJob, context: JobHandlerContext): JobResult {
    if (!job.taskType || !this.handlers.has(job.taskType as JobTaskType))
      throw new Error(`Unsupported player job task: ${job.taskType ?? "none"}`);
    const required = requiredPermission(job.taskType as JobTaskType);
    if (
      required &&
      !job.permissions.includes(required) &&
      !job.permissions.includes("*")
    )
      throw new Error(`Job permission denied: ${required}`);
    const output = this.handlers.get(job.taskType as JobTaskType)!(
      job.taskInput ?? {},
      context,
    );
    return {
      resultId: `job_result_${job.jobId}_${job.runCount + 1}`,
      taskType: job.taskType,
      completedAt: context.now,
      output,
    };
  }
}

function requiredPermission(taskType: JobTaskType): string | undefined {
  if (
    taskType === "event_query" ||
    taskType === "aggregation" ||
    taskType === "service_monitor"
  )
    return "events:read";
  if (taskType === "sandbox_analysis") return "sandbox:read";
  if (taskType === "operation_monitor") return "operations:read";
  if (taskType === "merchant_report" || taskType === "settlement_report")
    return "payments:read";
  return undefined;
}
