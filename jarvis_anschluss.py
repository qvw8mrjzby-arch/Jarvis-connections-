"""Schließt Jarvis an: gleiche Leitung wie das HUD (Hermes), gleiche Stimme wie auf dem iPad (tools/stimme_server.py).

antworten() bekommt die Frage vom Handy als Text und gibt (Antworttext, Pfad zur MP3 oder None) zurück.
Sicherheit: Fragen vom Handy sind nur Unterhaltung. Jarvis soll dabei am PC nichts ausführen, und verlangt Hermes
eine Freigabe, wird sie hier nie erteilt, das geht nur am PC im HUD. Der Schlüssel bleibt im Speicher.
"""
import json, re, tempfile, time, urllib.parse, urllib.request
from datetime import datetime
from pathlib import Path

HUD = "http://127.0.0.1:8650"
STIMME = "http://127.0.0.1:8652/tts/say"
WELCHE, TEMPO = "de-DE-KatjaNeural", 15   # wie das HUD auf dem iPad: gleiche Stimme, Tempo 1,15
HINWEIS = ("Eliano schreibt dir gerade vom Handy, deine Antwort wird angezeigt und laut vorgelesen. Rede natürlich, warm und locker, "
           "meistens zwei bis vier Sätze, keine Listen, keine Emojis, keine Überschriften. Das ist nur eine Unterhaltung: Führe am PC nichts aus, "
           "öffne, ändere, verschicke und lösche nichts. Im Gedächtnis nachlesen ist in Ordnung. Will er eine Aktion am PC, sag ihm kurz, "
           "dass er das direkt im HUD machen kann. Hänge keine hud-Befehle an.")


def _stimme(text):
    try:
        urllib.request.urlopen(STIMME.replace("/say", "/ping"), timeout=3).close()
    except OSError:
        r = urllib.request.Request(HUD + "/stimme/start", data=b"", method="POST", headers={"X-Jarvis": "1"})
        urllib.request.urlopen(r, timeout=8).close(); time.sleep(4)
    stuecke = [""]   # der Stimmen-Server nimmt höchstens 600 Zeichen auf einmal, deshalb satzweise
    for satz in re.split(r"(?<=[.!?])\s+", text[:1800]):
        if len(stuecke[-1]) + len(satz) > 560:
            stuecke.append("")
        stuecke[-1] = (stuecke[-1] + " " + satz[:560]).strip()
    ton = b""
    for t in filter(None, stuecke):
        with urllib.request.urlopen(STIMME + "?" + urllib.parse.urlencode({"v": WELCHE, "r": TEMPO, "t": t}), timeout=60) as a:
            ton += a.read()
    ziel = Path(tempfile.gettempdir()) / "jarvis_handy.mp3"; ziel.write_bytes(ton)
    return str(ziel)


def antworten(frage: str):
    with urllib.request.urlopen(HUD + "/hud-config", timeout=6) as a:
        k = json.load(a)
    r = urllib.request.Request(k["api"] + "/v1/chat/completions", method="POST",
        headers={"Authorization": "Bearer " + k["key"], "Content-Type": "application/json", "X-Hermes-Session-Id": "handy-" + datetime.now().strftime("%Y%m%d")},
        data=json.dumps({"model": "hermes-agent", "stream": True, "messages": [{"role": "system", "content": HINWEIS}, {"role": "user", "content": frage}]}).encode())
    voll, fehler, art = "", "", "message"
    with urllib.request.urlopen(r, timeout=180) as a:
        for roh in a:
            z = roh.decode("utf-8", "replace").strip()
            if not z:
                art = "message"; continue
            if z.startswith("event:"):
                art = z[6:].strip()
            elif z.startswith("data:"):
                d = z[5:].strip()
                if d == "[DONE]":
                    break
                if art == "approval.request":
                    return "Dafür brauche ich deine Freigabe am PC, das geht nur direkt im HUD.", None
                try:
                    j = json.loads(d)
                except ValueError:
                    continue
                fehler = (j.get("error") or {}).get("message", fehler) if isinstance(j.get("error"), dict) else fehler
                for c in (j.get("choices") or [])[:1]:
                    t = (c.get("delta") or {}).get("content")
                    voll += t if isinstance(t, str) else ""
    text = re.sub(r"<hud>.*?(</hud>|$)", "", voll, flags=re.S | re.I).strip()
    if not text:
        raise RuntimeError(fehler or "leere Antwort")
    try:
        return text, _stimme(re.sub(r"[*_#`]", "", text))
    except OSError:
        return text, None   # Stimme gerade nicht da: Text kommt trotzdem an
