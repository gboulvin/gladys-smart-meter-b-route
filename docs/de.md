# Smart Meter B Route

Liest einen japanischen **Route-B**-Stromzähler in Gladys aus: aktuelle Leistung (W), kumulierte Energie (kWh) und die Ströme der Phasen R/T (A). Alles bleibt im lokalen Netz: Der Zähler wird per Wi-SUN über einen USB-Dongle angesprochen.

## Installation

1. Beantragen Sie den **Route-B**-Dienst bei Ihrem Stromanbieter. Sie erhalten eine 32-stellige **ID** und ein 12-stelliges **Passwort**.
2. Stecken Sie einen Wi-SUN-USB-Dongle (Typ ROHM BP35A1 / RL7023) in den Rechner, auf dem Gladys läuft, in Reichweite des Zählers.
3. Geben Sie den Dongle an den Container der Integration frei (z. B. `/dev/ttyUSB0`) und stellen Sie sicher, dass der Benutzer `node` ihn lesen und beschreiben darf.
4. Installieren Sie die Integration aus dem Gladys-Store.

## Konfiguration

- **Serieller Port**: Pfad des Dongles im Container (Standard `/dev/ttyUSB0`).
- **Route-B-ID** und **Passwort**: werden als Geheimnisse gespeichert.
- **Aktualisierungsintervall**: 60 bis 3600 Sekunden.
- **Leistungsschwelle**: Leistung in W, ab der der Szenen-Auslöser feuert (0 deaktiviert ihn).

Nutzen Sie **Verbindung testen**: Der Beitritt zum Netz des Zählers kann etwa eine Minute dauern.

## Verwendung

Der Zähler erscheint im Erkennungsbildschirm, sobald er geantwortet hat (Kennung auf Basis der Seriennummer, daher stabil). Fügen Sie ihn hinzu, um Verläufe von Leistung, Energie und Strom zu erhalten.

### Szenen und Dashboards

- Auslöser **Leistungsschwelle überschritten**: feuert, wenn die Leistung die Schwelle nach oben überschreitet (Variablen: Leistung, Schwelle).
- Auslöser **Zähler offline**: feuert einmal, wenn der Zähler nach 3 Messungen nicht mehr antwortet (Variable: fehlgeschlagene Messungen).
- Szenen-Aktion **Zähler jetzt lesen**: liefert Leistung und Energie.
- Widget **Smart Meter**: Leistung und Energie live, Verbindungsstatus, letzte Messung und Schaltfläche „Jetzt lesen“.

## Hilfe

Es wird nichts gefunden: Prüfen Sie ID, Passwort und die Reichweite des Dongles. Das USB-Gerät muss für den Container lesbar sein. Probleme melden Sie im GitHub-Repository der Integration.
