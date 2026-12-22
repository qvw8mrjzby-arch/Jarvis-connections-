"""Verbindet den PC mit der App: lädt den aktuellen Stand hoch, holt Fragen vom Handy, schickt Jarvis' Antworten zurück.

  python verbindung_pc.py --anmelden   einmal: E-Mail und Passwort selbst eintippen (gleiches Konto wie in der App)
  python verbindung_pc.py              läuft dauerhaft, zusammen mit dem HUD und zentrale_daten.py --dauer starten

Gespeichert wird nur ein Sitzungsschlüssel im Benutzerordner, nie das Passwort und nie etwas im Repo.
Fragen vom Handy sind nur Text für Jarvis. Dieses Skript führt selbst nie Befehle daraus aus.
"""
import base64, getpass, json, os, sys, time, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

HIER = Path(__file__).resolve().parent
BASIS = "https://qgyfuriqzfzydfoyvxca.supabase.co"
KEY = "sb_publishable_uAl-yxWTTvCduOBOnCkMvg_lpmaxAhA"  # öffentlicher Schlüssel, Zugriff nur mit Login
SITZUNG = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".config") / "JarvisZentrale" / "sitzung.json"
jetzt = lambda: datetime.now(timezone.utc).isoformat()


def ruf(pfad, daten=None, methode=None, token=None, prefer="return=minimal"):
    r = urllib.request.Request(BASIS + pfad, method=methode or ("POST" if daten is not None else "GET"),
                               data=None if daten is None else json.dumps(daten).encode(),
                               headers={"apikey": KEY, "Content-Type": "application/json", "Prefer": prefer,
                                        **({"Authorization": "Bearer " + token} if token else {})})
    with urllib.request.urlopen(r, timeout=20) as a:
        t = a.read()
        return json.loads(t) if t else None


class Leitung:
    def __init__(self):
        self.bis, self.token = 0, None

    def merken(self, j):
        self.token, self.bis = j["access_token"], time.time() + j["expires_in"] - 60
        SITZUNG.parent.mkdir(parents=True, exist_ok=True)
        tmp = SITZUNG.with_suffix(".tmp"); tmp.write_text(json.dumps({"r": j["refresh_token"]})); tmp.replace(SITZUNG)

    def anmelden(self):
        self.merken(ruf("/auth/v1/token?grant_type=password", {"email": input("E-Mail: ").strip(), "password": getpass.getpass("Passwort: ")}))

    def db(self, pfad, daten=None, methode=None, prefer="return=minimal"):
        if time.time() > self.bis:
            self.merken(ruf("/auth/v1/token?grant_type=refresh_token", {"refresh_token": json.loads(SITZUNG.read_text())["r"]}))
        return ruf("/rest/v1/" + pfad, daten, methode, self.token, prefer)

    def stand(self, schluessel, daten):
        self.db("jarvis_stand?on_conflict=schluessel", {"schluessel": schluessel, "daten": daten, "zeit": jetzt()},
                prefer="resolution=merge-duplicates,return=minimal")


def beantworten(l, frage):
    """jarvis_anschluss.antworten(text) -> (antwort, pfad_zur_mp3 oder None) wird am PC mit Jarvis verbunden."""
    l.db(f"jarvis_post?id=eq.{frage['id']}", {"status": "laeuft"}, "PATCH")
    try:
        from jarvis_anschluss import antworten
        text, mp3 = antworten(frage["inhalt"])
        audio = None
        if mp3 and Path(mp3).stat().st_size < 1_400_000:
            audio = base64.b64encode(Path(mp3).read_bytes()).decode()
        l.db("jarvis_post", {"von": "pc", "inhalt": (text or "…")[:4000], "audio": audio, "antwort_auf": frage["id"], "status": "fertig"})
        l.db(f"jarvis_post?id=eq.{frage['id']}", {"status": "fertig"}, "PATCH")
    except Exception as e:
        print("Antwort fehlgeschlagen:", type(e).__name__, e)
        l.db(f"jarvis_post?id=eq.{frage['id']}", {"status": "fehler"}, "PATCH")


def leitung_schreiben(gesendet, geraete):
    """Sagt dem Brain-Kern im HUD, ob Handy und iPad verbunden sind und wie viel an sie ging (nur Zahlen, keine Inhalte)."""
    ziel = HIER.parent / "modules"
    if not ziel.is_dir():
        return
    d = {"zeit": jetzt(), "geraete": {g: {"zeit": z, "gesendet": gesendet.get(g, 0)} for g, z in geraete.items()}}
    tmp = ziel / "leitung-stand.tmp"; tmp.write_text(json.dumps(d), encoding="utf-8"); tmp.replace(ziel / "leitung-stand.js")


def hud_meldungen():
    """Die letzten Meldungen aus dem Agenten-Terminal des HUD, damit das Handy sieht, was Jarvis gerade macht."""
    with urllib.request.urlopen("http://127.0.0.1:8650/agent/state?since=0", timeout=4) as a:
        ereignisse = json.load(a).get("events") or []
    letzte = {}
    for e in ereignisse:
        if e.get("status") in ("denkt", "arbeitet", "fertig", "fehler") and e.get("text"):
            letzte[e["agent"]] = {"agent": e["agent"], "status": e["status"], "text": str(e["text"])[:160], "pct": e.get("pct"),
                                  "zeit": datetime.fromtimestamp(e["t"] / 1000, timezone.utc).isoformat()}
    return sorted(letzte.values(), key=lambda m: m["zeit"])[-5:]


def lauf(l):
    puls = putz = nah = 0; gesehen = live = None; gesendet, geraete = {}, {}
    def raus():  # zählt nur für Geräte, bei denen die App gerade offen ist
        for g, z in geraete.items():
            if datetime.now(timezone.utc) - datetime.fromisoformat(z.replace("Z", "+00:00")) < timedelta(minutes=3):
                gesendet[g] = gesendet.get(g, 0) + 1
    while True:
        try:
            if time.time() - puls > 60:
                l.stand("pc", {"an": True}); puls = time.time()
            f = HIER / "stand.js"
            if f.exists() and f.stat().st_mtime != gesehen:
                roh = f.read_text(encoding="utf-8")
                l.stand("zentrale", json.loads(roh.split("=", 1)[1].rstrip().rstrip(";"))); gesehen = f.stat().st_mtime; raus()
            if time.time() - nah > 12:
                nah = time.time()
                for z in l.db("jarvis_stand?select=schluessel,zeit&schluessel=like.geraet:*") or []:
                    if z["schluessel"][7:] in ("handy", "ipad"):
                        geraete[z["schluessel"][7:]] = z["zeit"]
                try:
                    neu = hud_meldungen()
                except (OSError, ValueError, KeyError):
                    neu = live  # HUD ist zu: letzte Meldungen stehen lassen
                if neu and neu != live:
                    l.stand("live", neu); live = neu; raus()
                leitung_schreiben(gesendet, geraete)
            for frage in l.db("jarvis_post?select=id,inhalt&von=eq.handy&status=eq.neu&order=id&limit=5") or []:
                beantworten(l, frage); raus()
            if time.time() - putz > 21600:
                alt = lambda t: urllib.parse.quote((datetime.now(timezone.utc) - timedelta(days=t)).isoformat())
                l.db("jarvis_post?zeit=lt." + alt(14), methode="DELETE"); l.db("jarvis_post?audio=not.is.null&zeit=lt." + alt(2), {"audio": None}, "PATCH"); putz = time.time()
        except urllib.error.HTTPError as e:
            print("Verbindung:", e.code)
            if e.code in (400, 401, 403):
                sys.exit("Bitte neu anmelden: python verbindung_pc.py --anmelden")
            time.sleep(30)
        except (OSError, ValueError, KeyError) as e:
            print("Kurz weg:", type(e).__name__); time.sleep(20)
        time.sleep(4)


if __name__ == "__main__":
    leitung = Leitung()
    if "--anmelden" in sys.argv:
        leitung.anmelden(); print("Angemeldet.")
    elif not SITZUNG.exists():
        sys.exit("Zuerst: python verbindung_pc.py --anmelden")
    else:
        lauf(leitung)
