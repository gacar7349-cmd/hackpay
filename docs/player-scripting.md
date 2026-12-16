# Player scripting

The installed Content SDK supports TypeScript/JavaScript mod code and the game
exposes terminal tools such as `curl`, `nslookup` and `nmap`. Phase 4 does not
claim that arbitrary player scripts can import private HackPay classes. The
supported player-facing contract is the HTTP surface and the documented
in-game applications.

Compatible integrations should:

1. use the public checkout or payment endpoints;
2. retain the returned payment or checkout ID;
3. use idempotency keys for retryable writes;
4. treat `503` as a failed or pending service operation, never as success;
5. verify status transitions before capture or refund;
6. keep credentials out of logs and screenshots.

Creator-authorized scripts may later receive a narrow mission API for evidence
and operation state. That API must be capability-based and server-validated;
it must not expose the offline ledger or service tokens.
