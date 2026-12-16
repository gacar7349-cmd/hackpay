import {
  defineHackPayExtension,
  type HackPayExtension,
} from "../core/extensions.js";

export interface TransactionLabOptions {
  alertAbove?: number;
}

/**
 * Optional example extension. It demonstrates how another feature can add
 * fraud monitoring without changing the payment service or HTTP routes.
 */
export function createTransactionLabExtension(
  options: TransactionLabOptions = {},
): HackPayExtension {
  const alertAbove = options.alertAbove ?? 5_000;

  return defineHackPayExtension("transaction-lab", (context) => {
    context.registerCaptureRule(({ payment }) => {
      if (payment.amount > alertAbove) {
        context.security.alert({
          code: "large_payment",
          message: `Payment exceeds the monitoring threshold of ${alertAbove}`,
          severity: "high",
          paymentId: payment.paymentId,
          metadata: { amount: payment.amount, threshold: alertAbove },
        });
      }
    });

    context.on("payment.paid", ({ payment }) => {
      console.log(`[TransactionLab] payment settled: ${payment?.paymentId}`);
    });
  });
}
