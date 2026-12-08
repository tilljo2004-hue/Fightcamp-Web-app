# Fightcamp

Persönlicher Trainings-Tracker für Joggen, Krafttraining und Kampfsport.

- **Training**: Einheiten pro Woche planen, abhaken, mit Notizen und Bildern versehen
- **Kampf**: Countdown bis zum Kampftag und Rundentimer mit Signaltönen
- **Bilder**: alle Fotos aus den Einheiten an einem Ort

## Starten

Reine statische Seite ohne Build-Schritt. `index.html` im Browser öffnen oder lokal ausliefern:

```
python3 -m http.server 8000
```

## Daten

Alles bleibt im Browser des Geräts: Einheiten und Kampf in `localStorage`, Bilder in `IndexedDB`.
Es gibt keine Synchronisation zwischen Geräten; wer die Browser-Daten löscht, löscht auch die Einträge.

## Auswärtsfahrt (`fussballreise/`)

Handy-App zum Vergleichen der günstigsten Anreise zu Fußball-Auswärtsspielen: Varianten aus Flug, Bus, Bahn und ETA werden für alle Mitreisenden zusammengerechnet und nach Gesamtpreis sortiert. Jede Teilstrecke trägt einen Status (live geprüft, Richtwert, offen). Über „+ Spiel“ lassen sich weitere Spiele anlegen, die Such-Links (Google Flights, Ryanair, National Express, bahn.de, Booking) werden mit Datum und Personenzahl vorausgefüllt. `fussballreise/index.html` öffnen; über HTTPS ausgeliefert lässt sie sich zum Home-Bildschirm hinzufügen und läuft offline.
