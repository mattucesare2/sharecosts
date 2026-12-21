'use client';
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { CHANGELOG } from './changelog';
export const VERSION = 'v2.5';
export const eur = n => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
export const num = s => parseFloat(String(s).replace(',', '.'));
export const today = () => {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};
export const fmtDate = s => s ? new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString('it-IT') : '';

const HUES = [172, 200, 262, 330, 24, 45, 140, 290];
export function Avatar({ name, group, size = 28 }) {
  let h = 0; for (const c of name || '?') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const ini = group ? '👪' : (name || '?').replace(/[^a-z0-9]/gi, '').slice(0, 2).toUpperCase() || '?';
  return <span className="av" style={{ width: size, height: size, fontSize: size * 0.4, '--h': HUES[h % HUES.length] }} aria-hidden>{ini}</span>;
}
export const dayLabel = s => {
  const t = today(); const y = new Date(Date.now() - 864e5); y.setMinutes(y.getMinutes() - y.getTimezoneOffset());
  if (s === t) return 'Oggi';
  if (s === y.toISOString().slice(0, 10)) return 'Ieri';
  return new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
};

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

// Saldi. Ogni "unità" è un gruppo (con il suo peso) oppure una persona da sola (con il suo peso).
// Le spese dei membri di un gruppo vanno al gruppo; poi si tolgono i rimborsi già fatti.
// Nei rimborsi from_user/to_user è un nome utente oppure '@' + id del gruppo.
export function settle(exp, mem, pay = [], groups = []) {
  const gById = Object.fromEntries(groups.map(g => [g.id, g]));
  const unitOf = {};             // username -> chiave unità
  const units = {};              // chiave -> { key, n, w, people, group }
  const unit = (key, n, w, group = false) => (units[key] ||= { key, n, w, people: [], group, paid: 0, adj: 0 });
  mem.forEach(m => {
    const g = m.group_id && gById[m.group_id];
    const key = g ? '@' + g.id : m.username;
    unit(key, g ? g.name : m.username, g ? Number(g.weight) : Number(m.weight), !!g).people.push(m.username);
    unitOf[m.username] = key;
  });
  const keyOf = name => {
    if (name.startsWith('@')) { const g = gById[name.slice(1)]; if (!g) return null; unit(name, g.name, Number(g.weight), true); return name; }
    if (!unitOf[name]) { unit(name, name, 1).people.push(name); unitOf[name] = name; }
    return unitOf[name];
  };
  exp.forEach(e => { units[keyOf(e.username)].paid += Math.round(Number(e.amount) * 100); });
  pay.forEach(p => {
    const c = Math.round(Number(p.amount) * 100), f = keyOf(p.from_user), t = keyOf(p.to_user);
    if (!f || !t || f === t) return;
    units[f].adj += c; units[t].adj -= c;
  });
  // i gruppi vuoti e senza movimenti non contano
  const list = Object.values(units).filter(u => u.people.length || u.paid || u.adj);
  const total = list.reduce((a, u) => a + u.paid, 0);
  // ogni spesa si divide, in base al peso, solo tra le unità "per chi" (null = tutte)
  const owedC = {}; list.forEach(u => { owedC[u.key] = 0; });
  exp.forEach(e => {
    const amt = Math.round(Number(e.amount) * 100);
    let ben = list;
    if (Array.isArray(e.shared_with) && e.shared_with.length) {
      const sel = list.filter(u => u.people.some(p => e.shared_with.includes(p)));
      if (sel.length) ben = sel;
    }
    const W = ben.reduce((a, u) => a + u.w, 0);
    ben.forEach(u => { owedC[u.key] += W ? (amt * u.w) / W : 0; });
  });
  const rows = list.map(u => {
    const owed = owedC[u.key];
    return { key: u.key, n: u.n, w: u.w, people: u.people, group: u.group,
      paid: u.paid / 100, owed: owed / 100, refunds: u.adj / 100, v: Math.round(u.paid - owed + u.adj) };
  }).sort((a, b) => a.n.localeCompare(b.n));
  const diff = rows.reduce((a, r) => a + r.v, 0); // arrotondamenti: il centesimo avanzato va al saldo più grande
  if (diff && rows.length) rows.reduce((m, r) => Math.abs(r.v) > Math.abs(m.v) ? r : m).v -= diff;
  const cr = rows.filter(r => r.v > 0).map(r => ({ ...r })).sort((a, b) => b.v - a.v);
  const db = rows.filter(r => r.v < 0).map(r => ({ ...r, v: -r.v })).sort((a, b) => b.v - a.v);
  const out = []; let i = 0, j = 0;
  while (i < db.length && j < cr.length) {
    const m = Math.min(db[i].v, cr[j].v);
    if (m > 0) out.push({ from: db[i].n, to: cr[j].n, fromKey: db[i].key, toKey: cr[j].key,
      fromPeople: db[i].people, toPeople: cr[j].people, v: m / 100 });
    db[i].v -= m; cr[j].v -= m;
    if (!db[i].v) i++;
    if (!cr[j].v) j++;
  }
  const label = k => k.startsWith('@') ? (gById[k.slice(1)]?.name || 'gruppo eliminato') : k;
  return { rows, total: total / 100, out, label };
}

// Unità (gruppi o persone singole) tra cui scegliere "per chi" è una spesa.
export function unitsOf(mem, groups = []) {
  const g = Object.fromEntries(groups.map(x => [x.id, { key: '@' + x.id, n: x.name, group: true, people: [] }]));
  const solo = [];
  mem.forEach(m => m.group_id && g[m.group_id] ? g[m.group_id].people.push(m.username)
    : solo.push({ key: m.username, n: m.username, group: false, people: [m.username] }));
  return [...Object.values(g).filter(x => x.people.length), ...solo].sort((a, b) => a.n.localeCompare(b.n));
}

export function ForWhom({ units, value, onChange }) {
  // value: array di nomi utente oppure null (= tutti)
  const all = units.flatMap(u => u.people);
  const sel = value || all;
  const on = u => u.people.some(p => sel.includes(p));
  const toggle = u => {
    let next = on(u) ? sel.filter(p => !u.people.includes(p)) : [...sel, ...u.people];
    if (!next.length) return;                       // almeno uno
    onChange(all.every(p => next.includes(p)) ? null : next);
  };
  return (
    <div className="fw">
      {units.map(u => (
        <label key={u.key} className={on(u) ? 'tg on' : 'tg'}>
          <input type="checkbox" checked={on(u)} onChange={() => toggle(u)} />
          {u.group ? '👪 ' : ''}{u.n}
        </label>
      ))}
      {value && <button type="button" className="g sm" onClick={() => onChange(null)}>Tutti</button>}
    </div>
  );
}

export const forLabel = (e, mem, groups = []) => {
  if (!Array.isArray(e.shared_with) || !e.shared_with.length) return '';
  const names = unitsOf(mem, groups).filter(u => u.people.some(p => e.shared_with.includes(p))).map(u => u.n);
  return names.length ? 'per ' + names.join(', ') : '';
};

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

function Version() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const k = e => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      <button type="button" className="ver" onClick={() => setOpen(true)} title="Novità delle versioni">{VERSION}</button>
      {open && (
        <div className="modal" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-label="Storico versioni" onClick={e => e.stopPropagation()}>
            <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Novità di Sharecosts</h3>
              <button className="g sm" onClick={() => setOpen(false)}>Chiudi</button>
            </div>
            {CHANGELOG.map((c, i) => (
              <div key={c.v} className="cl">
                <div><b>{c.v}</b> {i === 0 && <span className="chip">attuale</span>} <small>· {c.d}</small></div>
                <ul>{c.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Brand({ small }) {
  return <div className={small ? 'brand sm' : 'brand'}><img src="/icon.svg" alt="" /><span>Sharecosts</span></div>;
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

  if (user === undefined) return <main className="center"><Brand /><div className="spin" /></main>;
  if (!user) return (
    <main className="center">
      <Brand />
      <p className="tag">Dividi le spese di gruppo, senza calcoli.</p>
      <Login onIn={setUser} />
      <small>by Cesare Mattu <Version /></small>
    </main>
  );

  const me = user.username;
  const curList = lists.find(l => l.id === cur);
  const isOwner = !!curList?.is_owner;
  const tab = (href, icon, label) => (
    <Link href={href} className={path === href ? 'tab on' : 'tab'}><span className="ti">{icon}</span><span>{label}</span></Link>
  );
  return (
    <Ctx.Provider value={{ me, uid, isAdmin: !!user.is_admin, lists, cur, pick, loadLists, isOwner, curList }}>
      <header className="top np">
        <div className="topin">
          <Brand small />
          <select className="ls" value={cur} onChange={e => pick(e.target.value)} title="Elenco spese">
            {!lists.length && <option value="">Nessun elenco</option>}
            {lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <button className="g me" onClick={logout} title="Esci"><Avatar name={me} size={24} /><span>Esci</span></button>
        </div>
      </header>
      <main>
        <nav className="nav np">
          {tab('/', '💸', 'Spese')}{tab('/quote', '👥', 'Quote')}{tab('/elenchi', '📋', 'Elenchi')}{tab('/riepilogo', '🖨️', 'Riepilogo')}{user.is_admin && tab('/utenti', '🛡️', 'Utenti')}
        </nav>
        {children}
        <p className="foot np"><small>Sharecosts by Cesare Mattu <Version /> · ciao, <b>{me}</b></small></p>
      </main>
    </Ctx.Provider>
  );
}
