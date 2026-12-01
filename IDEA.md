AI Plugin – AI Studio (für Home Assistant & Alice)

    Ziel: Ein eigenes, lokal betriebenes AI-Studio- und Agenten-Interface im Zusammenspiel mit dem Home-Assistant-AI-Plugin und dem Alice-Core-Backend – ohne Abhängigkeit von teuren Cloud-Abos, mit Fokus auf Datenschutz, schnellen lokalen Antworten und eigener Persönlichkeit/Audio-Ausgabe.

    Kernfunktionen: Multi-Chat-Verlauf, direkte Smart-Home-Steuerung über Home Assistant, Bildanalyse, dynamische UI/Avatar-Darstellung sowie Anbindung an lokale Modelle über Ollama (z. B. Gemma 4 12B / 26B MoE) und eigene Memory-/Backend-Dienste.

    Aktuelle offene Feinschliffe:

        SQLite-Migration: Den Agent-/Chat-Verlauf sauber von Behelfsspeicher/JSON/State auf eine persistente SQLite-Lösung umstellen.

        Allgemeiner Datei-Upload: Upload-Logik im Frontend und Backend nicht nur auf Bilder beschränken, sondern weitere Dateitypen sauber unterstützen.

        Live-Modellwechsel: Modelle direkt aus der Oberfläche heraus live umschalten können, ohne dafür jedes Mal manuell in Konfigurationsdateien (config.json) fummeln zu müssen.

        Aufräumen / Feintuning: Unnötige Altlasten bzw. Dummy-Endpunkte prüfen und das Zusammenspiel mit dem lokalen Modell stabil halten.
