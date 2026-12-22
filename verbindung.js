/* Verbindung zwischen App (Handy, iPad), Datenbank und PC.
   Der PC schreibt seinen letzten Stand hinein, die App liest ihn auch dann, wenn der PC aus ist.
   Fragen an Jarvis warten in der Datenbank, bis der PC sie holt. Der Schlüssel unten ist der öffentliche:
   ohne Login mit Elianos Konto gibt die Datenbank nichts heraus (Zeilenregeln „nur_eliano“). */
window.VERBINDUNG = (() => {
  const URL = 'https://qgyfuriqzfzydfoyvxca.supabase.co', KEY = 'sb_publishable_uAl-yxWTTvCduOBOnCkMvg_lpmaxAhA', ORT = 'jarvis.sitzung';
  let s = null; try { s = JSON.parse(localStorage.getItem(ORT)); } catch { }
  const merken = (x) => { s = x; try { x ? localStorage.setItem(ORT, JSON.stringify(x)) : localStorage.removeItem(ORT); } catch { } };
  const auth = async (pfad, body) => {
    const r = await fetch(`${URL}/auth/v1/${pfad}`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.msg || j.error_description || j.message || 'Fehler'); e.code = j.error_code || j.error || r.status; e.status = r.status; throw e; } return j;
  };
  const setzen = (j) => merken({ a: j.access_token, r: j.refresh_token, bis: Date.now() + (j.expires_in - 60) * 1000 });
  let laeuft = null;
  const frisch = () => { if (s && Date.now() < s.bis) return Promise.resolve(); if (!s) return Promise.reject(new Error('abgemeldet'));
    return laeuft ||= auth('token?grant_type=refresh_token', { refresh_token: s.r }).then(setzen, (e) => { if (e.status === 400 || e.status === 401 || e.status === 403) merken(null); throw e; }).finally(() => { laeuft = null; }); };
  const db = async (pfad, o = {}) => {
    await frisch(); const r = await fetch(`${URL}/rest/v1/${pfad}`, { method: o.method || 'GET', headers: { apikey: KEY, Authorization: 'Bearer ' + s.a, 'Content-Type': 'application/json', Prefer: o.prefer || 'return=minimal' }, body: o.body ? JSON.stringify(o.body) : undefined });
    if (!r.ok) throw new Error('Datenbank ' + r.status); const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  return {
    an: () => !!s, db,
    anmelden: (email, password) => auth('token?grant_type=password', { email, password }).then(setzen),
    registrieren: async (email, password) => { const j = await auth('signup', { email, password }); if (j.access_token) { setzen(j); return true; } return false; },
    abmelden: () => merken(null),
    stand: () => db('jarvis_stand?select=schluessel,daten,zeit'),
    schreiben: (k, daten) => db('jarvis_stand?on_conflict=schluessel', { method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: { schluessel: k, daten, zeit: new Date().toISOString() } }),
    weg: (k) => db('jarvis_stand?schluessel=eq.' + encodeURIComponent(k), { method: 'DELETE' }),
    fragen: (t) => db('jarvis_post', { method: 'POST', prefer: 'return=representation', body: { von: 'handy', inhalt: t } }).then((x) => x[0]),
    post: () => db('jarvis_post?select=id,von,inhalt,antwort_auf,status,zeit&order=id.desc&limit=30'),
    ton: (id) => db(`jarvis_post?select=audio&id=eq.${+id}`).then((x) => x[0]?.audio || null),
  };
})();
