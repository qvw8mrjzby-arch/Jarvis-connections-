"""Sammelt die Daten für den Reiter „Zentrale“ und schreibt stand.js (neben dieser Datei).

  python zentrale_daten.py            einmal
  python zentrale_daten.py --dauer    alle 15 Minuten (für den Autostart zusammen mit dem HUD)

- YouTube-Zahlen: kostenlose YouTube Data API. Key selbst in die Umgebungsvariable YOUTUBE_API_KEY legen
  (nie in diese Datei und nie in ein öffentliches Repo). Ohne Key bleiben die letzten Zahlen stehen, mit altem Datum.
- Märkte, Termine, News: öffentliche Daten aus dem eigenen Repo edge-lab-replay.
- Kanäle und Upload-Termine: kanaele.json (pflegt Claude, wenn neue Videos eingeplant werden).
Kontostände stehen NICHT hier, die bleiben nur im Browser auf dem eigenen Gerät.
"""
import json, os, sys, time, urllib.parse, urllib.request
from datetime import datetime, timezone
from pathlib import Path

HIER = Path(__file__).resolve().parent
EL = os.environ.get("EDGELAB_DATA") or "https://raw.githubusercontent.com/qvw8mrjzby-arch/edge-lab-replay/HEAD/data"
STATUS = os.environ.get("SYSTEM_STATUS") or "https://raw.githubusercontent.com/qvw8mrjzby-arch/Visual-Netz-/HEAD/system/status.json"
MARKT = [("NQ~F", "Nasdaq 100 Future"), ("_GSPC", "S&P 500"), ("_GDAXI", "DAX"), ("GC~F", "Gold Future"),
         ("BTC-USD", "Bitcoin"), ("ETH-USD", "Ethereum"), ("NVDA", "Nvidia"), ("EURUSD~X", "Euro / Dollar")]


def hole(ort):
    if ort.startswith("http"):
        with urllib.request.urlopen(ort, timeout=20) as r:
            return json.load(r)
    return json.loads(Path(ort).read_text(encoding="utf-8"))


def versuch(fn, sonst):
    try:
        return fn()
    except Exception as e:  # eine tote Quelle darf den Rest nicht aufhalten
        print("  übersprungen:", type(e).__name__, str(e)[:120].split("key=")[0])
        return sonst


def markt(sym, name):
    d = hole(f"{EL}/markets/{sym}.json")
    return {"sym": sym, "name": name, "w": d["meta"]["currency"], "zeit": d["meta"]["time"], "preis": d["meta"]["price"],
            "d": [[x[0], x[4]] for x in d["d1"] if x[4] is not None][-260:]}


def youtube(kanaele, key):
    ids = [k["yt"] for k in kanaele if k.get("yt")]
    q = urllib.parse.urlencode({"part": "statistics", "id": ",".join(ids), "key": key})
    antwort = hole("https://www.googleapis.com/youtube/v3/channels?" + q)
    heute, jetzt = datetime.now().strftime("%Y-%m-%d"), datetime.now(timezone.utc).isoformat(timespec="seconds")
    for item in antwort.get("items", []):
        k, s = next(x for x in kanaele if x.get("yt") == item["id"]), item["statistics"]
        k.update(views=int(s["viewCount"]), beitraege=int(s["videoCount"]), stand=jetzt)
        if not s.get("hiddenSubscriberCount"):
            k["follower"] = int(s["subscriberCount"])
        k["verlauf"] = [v for v in k.get("verlauf", []) if v[0] != heute][-60:] + [[heute, k["views"], k["follower"]]]


def vom_pc(basis):
    """Am PC: Follower aus dem HUD (tools/social-live.json) und die geplanten Soldier-of-God-Shorts dazunehmen."""
    jarvis = HIER.parent.parent
    d = json.loads((jarvis / "tools" / "social-live.json").read_text(encoding="utf-8"))
    heute = datetime.now().strftime("%Y-%m-%d")
    for kid, name in (("faith", "instagram"), ("nexora", "instagram_nexora"), ("tiktok", "tiktok")):
        q = d.get(name) or {}
        for k in basis["kanaele"]:
            if k["id"] == kid and q.get("follower") is not None:
                k["follower"] = q["follower"]
                k["beitraege"] = q.get("beitraege") or q.get("videos") or k.get("beitraege")
                k["stand"] = datetime.fromisoformat(q["stand"]).astimezone().isoformat(timespec="seconds")
    st = jarvis.parent / "soldier-of-god-shorts" / "state.json"
    if st.exists():
        termine = sorted(x["geplant_fuer"] for x in json.loads(st.read_text(encoding="utf-8"))["shorts"] if x.get("geplant_fuer"))
        for u in basis["uploads"]:
            if u["id"] == "sog" and termine:
                u.update(termine=[t for t in termine if t[:10] >= heute[:8] + "01"][-60:], status="laeuft", quelle="Shorts-Automatik auf dem PC")


def lauf():
    kpfad = HIER / "kanaele.json"
    basis = json.loads(kpfad.read_text(encoding="utf-8"))
    alt = {}
    if (HIER / "stand.js").exists():
        alt = json.loads((HIER / "stand.js").read_text(encoding="utf-8").split("=", 1)[1].rstrip().rstrip(";"))
    key = os.environ.get("YOUTUBE_API_KEY")
    if key:
        versuch(lambda: youtube(basis["kanaele"], key), None)
        tmp = kpfad.with_suffix(".tmp"); tmp.write_text(json.dumps(basis, ensure_ascii=False, indent=1), encoding="utf-8"); tmp.replace(kpfad)
    if (HIER.parent / "modules").is_dir():
        versuch(lambda: vom_pc(basis), None)
    altm = {m["sym"]: m for m in alt.get("maerkte", [])}
    stand = {**basis, "erstellt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
             "maerkte": [m for s, n in MARKT if (m := versuch(lambda: markt(s, n), altm.get(s)))],
             "termine": versuch(lambda: [e for e in hole(f"{EL}/calendar.json")["events"] if e["impact"] in ("High", "Medium")], alt.get("termine", [])),
             "news": versuch(lambda: [{k: n[k] for k in ("title", "url", "t", "src")} for n in hole(f"{EL}/news.json")["items"][:12]], alt.get("news", [])),
             "system": versuch(lambda: hole(STATUS), alt.get("system"))}
    text = "window.STAND=" + json.dumps(stand, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + ";\n"
    orte = [HIER / "stand.js"] + ([HIER.parent / "modules" / "zentrale-stand.js"] if (HIER.parent / "modules").is_dir() else [])
    for ort in orte:
        tmp = ort.with_suffix(".tmp"); tmp.write_text(text, encoding="utf-8"); tmp.replace(ort)
    print("stand.js geschrieben", datetime.now().strftime("%H:%M"), "·", len(stand["maerkte"]), "Märkte")


if __name__ == "__main__":
    while True:
        lauf()
        if "--dauer" not in sys.argv:
            break
        time.sleep(900)
