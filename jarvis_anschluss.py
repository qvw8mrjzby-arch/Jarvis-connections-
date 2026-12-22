"""Hier wird Jarvis angeschlossen (am PC, sobald der HUD-Code vorliegt).

antworten() bekommt die Frage vom Handy als Text und gibt (Antworttext, Pfad zur MP3 oder None) zurück.
Die MP3 soll die gewohnte Jarvis-Stimme sein, die das HUD schon benutzt.
Sicherheit: Fragen vom Handy nur als Unterhaltung behandeln. Aktionen am PC (Programme öffnen und Ähnliches)
nur über die Funktionen, die Jarvis im HUD schon hat, nichts Neues freischalten.
"""


def antworten(frage: str):
    return "Ich bin am PC noch nicht fertig angeschlossen. Deine Nachricht ist aber angekommen.", None
