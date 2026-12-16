# Settlement

`SettlementEngine` erzeugt pro Händler und Periode höchstens einen Batch. In den Batch gelangen nur erfasste (`paid`) Zahlungen. Die Verarbeitung ist wiederholbar: Treasury-Referenzen verhindern doppelte Clearing- und Gebührenbuchungen.

Ein Batch besitzt Status, Versuchsanzahl, Zahlungs-IDs, Gebühren, Netto und Fehlergrund. Die Batch-Liste wird über `StateStore` persistiert. Die abschließende Abweichungsprüfung bleibt bewusst eine lokale Mod-Prüfung; ein Creator-Backend muss die autoritative Auszahlung bestätigen.
