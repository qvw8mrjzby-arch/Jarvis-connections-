# Jarvis Zentrale: Einbau ins HUD am PC

**Stand 22.12.2026, 18:20:** Eingebaut. Der HUD-Server blieb unverändert, alles läuft als Modul: `modules/kern3d.js` (Kern-Grafik), `jarviskern.js` (= `kern.js`), `zentrale.js` (Reiter), `leitung.js` (Zustände weitergeben), `zentrale-stand.js` (Daten). Die Python-Dateien liegen in `hud\zentrale\`, gestartet über `Zentrale starten.bat`. Offen: Eliano meldet sich dort einmal an. Die Schritte unten sind der ursprüngliche Plan.

Vorbereitet am 22.12.2026, während der PC aus war. Der HUD-Code (`C:\Users\Elian\jarvis\hud`) war dabei nicht einsehbar, deshalb zuerst lesen, dann einbauen.

## Dateien

| Datei | Zweck |
|---|---|
| `index.html` | Der Tab „Zentrale“ (gleiche Seite für Handy, iPad und HUD) |
| `kern.js` | Neue Grafik: Kugel mit 7 Zuständen, ohne Bibliothek, läuft offline |
| `datenkreis.html` | Tab „Brain-Kern“ mit neuer Grafik, ersetzt die alte Datei, alle Funktionen bleiben |
| `zentrale_daten.py` | Holt Zahlen, Kurse, Termine und News, schreibt `stand.js` |
| `kanaele.json` | Kanäle und Upload-Termine, hier trägt Claude neue Termine ein |
| `stand.js` | Letzter Stand der Daten |
| `verbindung.js` | App-Seite der Verbindung: Login, Chat, Stimme |
| `verbindung_pc.py` | PC-Seite der Verbindung: lädt den Stand hoch, holt Fragen vom Handy, schickt Antworten zurück |
| `jarvis_anschluss.py` | Hier wird Jarvis selbst angeschlossen (Text rein, Text und MP3 raus) |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | Damit die Seite als App auf den Home-Bildschirm kann |

## Regeln

- `block_agent.ps1`, `killswitch.ps1` und `toggle_gpu.ps1` nie lesen, ändern, ausführen oder löschen.
- Vor jeder Änderung eine Sicherung des Ordners `hud` anlegen. Bestehende Funktionen und die Ultron-Stimme bleiben unverändert.

## Schritte

1. Sicherung von `jarvis\hud` anlegen, HUD-Code lesen (Tab-Aufbau, Animationen, Umgang mit `live-inbox`).
2. Dateien nach `jarvis\hud\zentrale\` legen. `kern.js` und `datenkreis.html` auch dorthin, wo der Brain-Kern jetzt liegt.
3. Neuen Tab „Zentrale“ anlegen: `<iframe src="/hud/zentrale/index.html?hud=1" style="width:100%;height:100%;border:0"></iframe>` (Pfad an den HUD-Server anpassen). `?hud=1` blendet die Probe-Knöpfe aus.
4. Zustände anbinden. Überall, wo das HUD heute Zuhören, Denken, Sprechen, Arbeiten, Fertig oder Fehler anzeigt, zusätzlich senden:
   ```js
   const jd = new BroadcastChannel('jarvis-daten');
   jd.postMessage({ typ: 'zustand', status: 'arbeitet', agent: 'Jarvis', text: 'baut die Website', pct: 40 });
   jd.postMessage({ typ: 'pegel', wert: 0.6 }); // Lautstärke 0 bis 1, beim Sprechen und Zuhören
   ```
   Auch jede Meldung aus `live-inbox` so weitergeben (Felder `agent`, `status`, `text`, `pct` passen schon).
5. Die Haupt-Animation des HUD aufwerten: Farben, Anordnung und Charakter behalten, `JarvisKern` aus `kern.js` als neue Grafik darunterlegen. Den alten Code als Notlösung behalten, falls WebGL fehlt.
6. `python zentrale_daten.py --dauer` zusammen mit dem HUD starten. Für YouTube-Zahlen legt Eliano selbst einen kostenlosen YouTube-Data-API-Key als Umgebungsvariable `YOUTUBE_API_KEY` an, nie in eine Datei im öffentlichen Repo.
7. Soldier-of-God-Termine vom PC in `kanaele.json` eintragen (`status` von `offen` auf `laeuft`).
8. Verbindung zum Handy:
   - Eliano legt in der App ein Konto mit seiner Hotmail-Adresse an und bestätigt die E-Mail. Andere Adressen lässt die Datenbank nicht zu.
   - Am PC einmal `python verbindung_pc.py --anmelden`, E-Mail und Passwort tippt Eliano selbst.
   - In `jarvis_anschluss.py` die Funktion einsetzen, mit der das HUD heute Fragen beantwortet, und die MP3 der gewohnten Stimme zurückgeben. Stimme nicht ändern.
   - Das HUD schreibt seine Meldungen aus `live-inbox` als Liste nach `live.json` (Felder `agent`, `status`, `text`, `pct`, `zeit`), dann erscheinen sie am Handy.
   - `python verbindung_pc.py` zusammen mit dem HUD starten.
9. Testen: alle alten Tabs öffnen, alle 7 Zustände durchspielen, Farbe wechseln, Fenster klein und groß ziehen.

## Datenschutz

Dieses Repo ist öffentlich. Kontostände, Nachrichten, Passwörter und API-Keys gehören nie hinein. Kontostände und Chat liegen in der Supabase-Datenbank `website-radar` (Tabellen `jarvis_stand`, `jarvis_post`) und sind nur mit Elianos Login lesbar.
