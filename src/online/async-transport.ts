import type {
  OnlinePaymentCreateInput,
  OnlinePaymentState,
} from "./online-backend.js";

export interface AuthoritativeOperation {
  requestId: string;
  idempotencyKey: string;
  actorId: string;
  resourceId: string;
  expectedVersion?: number;
  payload: Record<string, unknown>;
}
export interface AuthoritativeOperationResult {
  requestId: string;
  status: "accepted" | "completed" | "rejected" | "unknown";
  version?: number;
  result?: Record<string, unknown>;
  errorCode?: string;
}
export interface CreatorAsyncTransport {
  createPayment(
    input: OnlinePaymentCreateInput,
  ): Promise<AuthoritativeOperationResult>;
  getPayment(paymentId: string): Promise<OnlinePaymentState | undefined>;
  execute(
    operation: AuthoritativeOperation,
  ): Promise<AuthoritativeOperationResult>;
  getOperationStatus(requestId: string): Promise<AuthoritativeOperationResult>;
  reconnect(): Promise<void>;
}

export class UnknownAuthoritativeResultError extends Error {
  constructor(public readonly requestId: string) {
    super(`Authoritative result is unknown: ${requestId}`);
  }
}
export class AsyncCreatorTransportClient {
  constructor(
    private readonly transport: CreatorAsyncTransport,
    private readonly timeoutMs = 1500,
  ) {}
  async createPayment(
    input: OnlinePaymentCreateInput,
  ): Promise<AuthoritativeOperationResult> {
    return this.withTimeout(
      this.transport.createPayment(input),
      `create:${input.idempotencyKey}`,
    );
  }
  async execute(
    operation: AuthoritativeOperation,
  ): Promise<AuthoritativeOperationResult> {
    try {
      return await this.withTimeout(
        this.transport.execute(operation),
        operation.requestId,
      );
    } catch (error) {
      if (!isTimeout(error)) throw error;
      await this.transport.reconnect();
      const status = await this.withTimeout(
        this.transport.getOperationStatus(operation.requestId),
        operation.requestId,
      );
      if (status.status === "unknown")
        throw new UnknownAuthoritativeResultError(operation.requestId);
      return status;
    }
  }
  getPayment(paymentId: string): Promise<OnlinePaymentState | undefined> {
    return this.transport.getPayment(paymentId);
  }
  private async withTimeout<T>(
    promise: Promise<T>,
    requestId: string,
  ): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`Creator transport timeout: ${requestId}`)),
            this.timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.message.startsWith("Creator transport timeout:")
  );
}
