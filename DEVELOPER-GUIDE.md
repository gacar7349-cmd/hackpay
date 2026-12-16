# HackPay Developer Guide

## Safe extension model

Use the extension hooks in `src/core/extensions.ts` for payment observation,
capture rules and security signals. Do not execute player-provided source with
`eval`, `Function`, Node.js APIs or browser APIs inside the mod.

Player automation uses allowlisted `PlayerJobHandlerRegistry` task types:
event queries, aggregations, service monitoring, sandbox analysis, operation
monitoring, merchant reports, settlement reports and notifications. Jobs
produce stored results; they are not arbitrary code execution.

## Scenario development

Add a definition to `src/gameplay/expert-scenarios.ts` with explicit systems,
evidence, findings and economic consequences. Progress must be based on
observable evidence and valid state transitions, not an unseeded success
probability. Keep scenario resources virtual and isolated.

## Validation

```bash
npm test
npm run typecheck
npm run lifecycle:phase8
npm run loadtest:phase8
npm run build
```

`dist-test` is a local TypeScript test build. `dist/mod.js` is the HackHub
content build. Native application and Wireshark behavior still require the
manual procedure in `docs/ingame-testing.md`.
