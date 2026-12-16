# In-game testing checklist

The automated suite validates the financial domain and service mesh without
launching HackHub. The following checks require the installed game and should
be recorded separately from `npm test`.

1. Copy the built contents of `dist/` into the game's
   `mods/hackpay/` directory and start HackHub.
2. Open RabbitOS and run:

   ```text
   curl http://hackpay.test/v1/health
   curl -H "x-admin-key: hackpay-local-admin" http://hackpay.test/v1/monitor/topology
   ```

   Expected local result: `backend: offline` and
   `network: native-simulated`. The topology should list the ten provider
   services.

3. Use the existing merchant/payment curl flow from the README. Capture the
   returned payment ID before calling confirm, capture and refund.
4. In the native Wireshark app, clear the capture, start recording, create a
   checkout through `shop-demo.test`, then stop recording. Check whether the
   game build exposes source, target, HTTP method, timestamp and correlation
   headers for the server-origin exchanges.
5. In Borp Proxy, repeat the checkout request and verify which requests are
   player-visible and which remain server-origin. Do not treat absence from a
   proxy view as proof that the service did not run.
6. Temporarily call an internal host from a disallowed service identity only
   through the mesh test harness; it must be rejected before transport.
7. Query `/v1/monitor/exchanges` and confirm that attempts and correlation IDs
   are present while API keys and full financial payloads are absent.

The repository does not claim that these manual checks have passed until they
are performed in the target game build. In particular, native Wireshark and
Borp visibility depends on the game's current event and proxy behavior.
