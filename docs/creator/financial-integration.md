# Authoritative Financial Integration

`CreatorOnlineFinanceTransport` beschreibt Payment Creation, Authorization, Capture, Refund, Budget Reservation und Reward Claim. Phase 7 ergänzt Request-ID, erwartete Versionsnummern und einen asynchronen Vertrag mit Statusabfrage nach Timeouts.

Der Server muss genau eine autoritative Ausführung besitzen. Bei unklarem Ergebnis wird der Status abgefragt; der Client wiederholt keine unbekannte Finanzoperation blind.
