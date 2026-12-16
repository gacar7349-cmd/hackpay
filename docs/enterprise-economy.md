# HackPay Enterprise Economy

Phase 6 verbindet Zahlungen, Treasury, Händlerverträge, Budgets, Settlement, Sicherheitskosten und Gameplay-Belohnungen zu einem gemeinsamen virtuellen Unternehmensmodell.

Alle Beträge sind ganzzahlige kleinste Währungseinheiten. Das autoritative Spieler-Ledger bleibt vom Gameplay-Sandbox- und Reward-Budget getrennt. Eine Sandbox-Aktion kann deshalb keine fremde Spielerbilanz verändern.

Der Runtime-Start legt eine begrenzte Eröffnungsfinanzierung und je Abteilung ein genehmigtes Periodenbudget an. Beide Vorgänge besitzen stabile Referenzen und werden bei erneutem Laden nicht doppelt gebucht.

Die Enterprise-Daten sind über `getFinancialOperationsData()` und den geschützten Admin-Bereich abrufbar. Die Anwendungen zeigen diese Daten strukturiert an; die HTML-Vorlage ist kein eigenes Netzwerk- oder Datenbank-Frontend.
