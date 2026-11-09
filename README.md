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
