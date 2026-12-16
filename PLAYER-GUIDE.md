# HackPay Player Guide

HackPay is an in-game virtual payment provider and enterprise target. Its
payment data is synthetic and isolated to the local mod unless a future
official creator integration is supplied.

## First use

1. Install the built mod and start HackHub.
2. Open HackPay Merchant Portal, Developer Portal or Checkout.
3. Use RabbitOS to call `curl http://hackpay.test/v1/health`.
4. Use the example payment flow in `README.md` with the demo accounts.

## Expert scenarios

Create or use a virtual operation, then choose one of the five scenarios in
the Operations/Developer views. A scenario requires collecting the listed
evidence from permitted virtual sources and submitting findings in the correct
order. A button or one-line command cannot complete a scenario without its
evidence.

The scenarios are:

- Payment Infrastructure Investigation
- Enterprise Security Research
- Financial Reconciliation
- Long-Term Monitoring Operation
- Enterprise Incident

Evidence, state changes and consequences persist through the local save. A
failed or abandoned scenario must be started again; it does not mint money.
