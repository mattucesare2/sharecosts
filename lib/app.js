'use client';
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export const VERSION = 'v2.0';
export const eur = n => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
export const num = s => parseFloat(String(s).replace(',', '.'));
export const today = () => {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
export const fmtDate = s => s ? new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('it-IT') : '';

export async function api(path, method = 'GET', body) {
  const r = await fetch('/api/' + path, {
    method, cache: 'no-store',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || 'Errore di rete'); e.status = r.status; throw e; }
  return d;
}

// Saldi: spese divise per quota (peso), poi si tolgono i rimborsi già fatti.
export function settle(exp, mem, pay = []) {
  const paid = {}, w = {};
  mem.forEach(m => { w[m.username] = Number(m.weight); paid[m.username] = 0; });
  exp.forEach(e => {
    paid[e.username] = (paid[e.username] || 0) + Math.round(Number(e.amount) * 100);
    if (!(e.username in w)) w[e.username] = 1;
  });
  const names = Object.keys(paid);
  const total = names.reduce((a, n) => a + paid[n], 0);
  const W = names.reduce((a, n) => a + w[n], 0);
  const adj = {}; names.forEach(n => { adj[n] = 0; });
  pay.forEach(p => {
    const c = Math.round(Number(p.amount) * 100);
    if (p.from_user in adj) adj[p.from_user] += c;
    if (p.to_user in adj) adj[p.to_user] -= c;
  });
  const rows = names.map(n => {
    const owed = W ? (total * w[n]) / W : 0;
    return { n, w: w[n], paid: paid[n] / 100, owed: owed / 100, refunds: adj[n] / 100, v: Math.round(paid[n] - owed + adj[n]) };
  });
  const cr = rows.filter(r => r.v > 0).map(r => ({ ...r })).sort((a, b) => b.v - a.v);
  const db = rows.filter(r => r.v < 0).map(r => ({ ...r, v: -r.v })).sort((a, b) => b.v - a.v);
  const out = []; let i = 0, j = 0;
  while (i < db.length && j < cr.length) {
    const m = Math.min(db[i].v, cr[j].v);
    if (m > 0) out.push({ from: db[i].n, to: cr[j].n, v: m / 100 });
    db[i].v -= m; cr[j].v -= m;
    if (!db[i].v) i++;
    if (!cr[j].v) j++;
  }
  return { rows, total: total / 100, out };
}

// Dati dell'elenco aperto, aggiornati da soli ogni pochi secondi (quando la pagina è visibile).
export function useListData(cur, every = 5000) {
  const [data, setData] = useState(null);
  const busy = useRef(false);
  const load = useCallback(async () => {
    if (!cur) return setData(null);
    if (busy.current) return; busy.current = true;
    try { setData(await api('lists/' + cur)); } catch (e) { if (e.status === 404) setData(null); }
    finally { busy.current = false; }
  }, [cur]);
  useEffect(() => {
    setData(null); load();
    const t = setInterval(() => { if (document.visibilityState === 'visible') load(); }, every);
    const v = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', v);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [load, every]);
  return [data, load];
}

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const NoList = () => (
  <div className="card">Nessun elenco. Creane uno nella pagina <Link href="/elenchi"><b>Elenchi</b></Link>.</div>
);

function Login({ onIn }) {
  const [u, setU] = useState(''); const [p, setP] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async mode => {
    setErr('');
    const name = u.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,20}$/.test(name)) return setErr('Nome utente: 3-20 caratteri (lettere, numeri, . _ -)');
    if (p.length < 6) return setErr('La password deve avere almeno 6 caratteri');
    setBusy(true);
    try { const d = await api('auth/' + mode, 'POST', { username: name, password: p }); onIn(d.user); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  return (
    <form className="card" onSubmit={e => { e.preventDefault(); go('login'); }}>
      <h3>Entra</h3>
      <div className="f">
        <input placeholder="Nome utente" autoCapitalize="none" autoComplete="username" value={u} onChange={e => setU(e.target.value)} />
        <input type="password" placeholder="Password (min 6)" autoComplete="current-password" value={p} onChange={e => setP(e.target.value)} />
      </div>
      <div className="f" style={{ marginTop: 10 }}>
        <button type="submit" disabled={busy}>Accedi</button>
        <button type="button" className="g" disabled={busy} onClick={() => go('register')}>Registrati</button>
      </div>
      {err && <p className="err">{err}</p>}
    </form>
  );
}

export function Shell({ children }) {
  const [user, setUser] = useState(undefined);
  const [lists, setLists] = useState([]);
  const [cur, setCur] = useState('');
  const path = usePathname();
  const uid = user?.id;

  useEffect(() => {
    api('me').then(d => setUser(d.user)).catch(() => setUser(null));
  }, []);

  const loadLists = useCallback(async () => {
    if (!uid) return;
    try {
      const { lists: all } = await api('lists');
      setLists(all);
      let saved = ''; try { saved = localStorage.getItem('sc_list') || ''; } catch {}
      setCur(c => { const want = c || saved; return all.some(l => l.id === want) ? want : all[0]?.id || ''; });
    } catch (e) { if (e.status === 401) setUser(null); }
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    loadLists();
    const t = setInterval(() => { if (document.visibilityState === 'visible') loadLists(); }, 20000);
    return () => clearInterval(t);
  }, [uid, loadLists]);

  const pick = id => { setCur(id); try { localStorage.setItem('sc_list', id); } catch {} };
  const logout = async () => { await api('auth/logout', 'POST').catch(() => {}); setUser(null); setLists([]); setCur(''); };

  if (user === undefined) return <main><div className="hd"><h1>Sharecosts</h1></div><small>Caricamento…</small></main>;
  if (!user) return (
    <main>
      <div className="hd"><h1>Sharecosts</h1></div>
      <small>by Cesare Mattu {VERSION}</small>
      <Login onIn={setUser} />
    </main>
  );

  const me = user.username;
  const curList = lists.find(l => l.id === cur);
  const isOwner = !!curList?.is_owner;
  const tab = (href, label) => <Link href={href} className={path === href ? 'tab on' : 'tab'}>{label}</Link>;
  return (
    <Ctx.Provider value={{ me, uid, lists, cur, pick, loadLists, isOwner, curList }}>
      <main>
        <div className="hd np">
          <h1>Sharecosts</h1>
          <select className="ls" value={cur} onChange={e => pick(e.target.value)} title="Elenco spese">
            {!lists.length && <option value="">Nessun elenco</option>}
            {lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
        </div>
        <div className="f np" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <small>by Cesare Mattu {VERSION} · ciao, <b>{me}</b></small>
          <button className="g" onClick={logout}>Esci</button>
        </div>
        <nav className="nav np">
          {tab('/', 'Spese')}{tab('/quote', 'Partecipanti e quote')}{tab('/elenchi', 'Elenchi e account')}{tab('/riepilogo', 'Riepilogo PDF')}
        </nav>
        {children}
      </main>
    </Ctx.Provider>
  );
}
