# Troubleshooting

## HackPay is not visible

Build the mod and copy the contents of `dist` to
`C:\Program Files (x86)\Steam\steamapps\common\Hackhub\mods\hackpay`.
Do not copy only `src`. Restart or reload mods, then check the in-game mod
list and `curl http://hackpay.test/v1/health`.

## Health says `backend: offline`

That is expected for the current safe local mode. It identifies the
`OfflineBackend`; it is not a network failure and must not be changed to
`online` without an authoritative creator transport.

## Wireshark shows no request

Start capture before issuing the RabbitOS request. Leave source and target at
`*`, then run `curl http://hackpay.test/v1/health`. Native visibility depends
on the installed game build and must be recorded as `NOT RUN` or failed if no
packet appears; the local Node tests cannot prove it.

## Save/reload behavior

Use a named save, perform one idempotent payment or scenario step, save, reload
and repeat the same request. The expected result is the same resource or a
deterministic idempotency response, not a second booking.
