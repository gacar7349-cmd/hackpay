# Observability

Sentinel and Network Manager now use live runtime models rather than static
sample counters. Sentinel reads SIEM events, alerts, incidents and the bounded
event-query result. Network Manager reads the registered topology, exchanges,
firewall state and service version histories.

The observability boundary is explicit:

- native HTTP/network events come from the SDK and the virtual HackHub network;
- ServiceMesh exchanges are internal application records;
- SIEM records are mod-owned security events;
- virtual operation and sandbox events are isolated gameplay data.

Wireshark and Borp Proxy visibility still requires manual in-game validation.
No synthetic event is labelled as a native packet capture.
