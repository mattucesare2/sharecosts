'use client';
import { useEffect, useState, useCallback } from 'react';
import { useApp, api, fmtDate, Avatar } from '../../lib/app';

export default function Utenti() {
  const { isAdmin, uid } = useApp();
  const [users, setUsers] = useState(null);
  const [err, setErr] = useState(''); const [msg, setMsg] = useState('');
  const [nu, setNu] = useState({ username: '', password: '', isAdmin: false });
  const [find, setFind] = useState('');

  const load = useCallback(async () => {
    try { setUsers((await api('admin/users')).users); } catch (e) { setErr(e.message); }
  }, []);
  useEffect(() => { if (isAdmin) load(); }, [isAdmin, load]);

  const run = async (fn, ok) => {
    setErr(''); setMsg('');
    try { await fn(); if (ok) setMsg(ok); } catch (e) { setErr(e.message); }
    load();
  };
  const patch = (u, body, ok) => run(() => api('admin/users/' + u.id, 'PATCH', body), ok);
  const toggleAdmin = u => confirm(u.is_admin ? `Togliere a ${u.username} il ruolo di amministratore?` : `Rendere ${u.username} amministratore? Potrà gestire tutti gli utenti.`) &&
    patch(u, { isAdmin: !u.is_admin }, u.is_admin ? `${u.username} non è più amministratore` : `${u.username} ora è amministratore`);
  const toggleBlock = u => confirm(u.disabled ? `Sbloccare ${u.username}?` : `Bloccare ${u.username}? Non potrà più entrare finché non lo sblocchi. I suoi dati restano.`) &&
    patch(u, { disabled: !u.disabled }, u.disabled ? `${u.username} sbloccato` : `${u.username} bloccato`);
  const resetPw = u => {
    const p = prompt(`Nuova password per ${u.username} (min 6 caratteri).\nComunicagliela tu: potrà cambiarla in "Elenchi".`);
    if (p === null) return;
    if (p.length < 6) return setErr('La password deve avere almeno 6 caratteri');
    patch(u, { password: p }, `Password di ${u.username} cambiata`);
  };
  const remove = u => confirm(`Eliminare definitivamente l'account ${u.username}?`) &&
    run(() => api('admin/users/' + u.id, 'DELETE'), `${u.username} eliminato`);
  const create = e => {
    e.preventDefault();
    run(async () => {
      await api('admin/users', 'POST', { username: nu.username.trim().toLowerCase(), password: nu.password, isAdmin: nu.isAdmin });
      setNu({ username: '', password: '', isAdmin: false });
    }, `Utente ${nu.username.trim().toLowerCase()} creato`);
  };

  if (!isAdmin) return <div className="card">Questa pagina è riservata agli amministratori.</div>;
  if (!users) return <div className="card">{err ? <p className="err">{err}</p> : <div className="spin" />}</div>;
  const q = find.trim().toLowerCase();
  const shown = q ? users.filter(u => u.username.includes(q)) : users;
  const nAdmin = users.filter(u => u.is_admin).length;

  return (
    <>
      <div className="card">
        <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>🛡️ Utenti <small>({users.length} · {nAdmin} admin)</small></h3>
          {users.length > 6 && <input placeholder="🔍 Cerca…" value={find} onChange={e => setFind(e.target.value)} style={{ maxWidth: 180, minWidth: 0 }} />}
        </div>
        <small>Gli amministratori vedono questa pagina e possono creare utenti, cambiare password, bloccare account e decidere chi è admin.</small>
        {shown.map(u => (
          <div className="row mw" key={u.id} style={{ opacity: u.disabled ? 0.6 : 1 }}>
            <span className="who"><Avatar name={u.username} />
              <span>
                <b>{u.username}</b>{u.id === uid && <small> (tu)</small>}{' '}
                {u.is_admin && <span className="chip">admin</span>}{' '}
                {u.disabled && <span className="chip" style={{ color: 'var(--neg)' }}>bloccato</span>}
                <br /><small>dal {fmtDate(u.created_at)} · {u.lists_owned} elenchi creati · in {u.memberships} elenchi · {u.expenses} spese</small>
              </span>
            </span>
            <span className="f" style={{ alignItems: 'center', justifyContent: 'flex-end' }}>
              <button className="g sm" onClick={() => toggleAdmin(u)} disabled={u.id === uid}>{u.is_admin ? 'Togli admin' : 'Rendi admin'}</button>
              <button className="g sm" onClick={() => resetPw(u)}>Password</button>
              <button className="g sm" onClick={() => toggleBlock(u)} disabled={u.id === uid}>{u.disabled ? 'Sblocca' : 'Blocca'}</button>
              {u.id !== uid && !u.lists_owned && !u.expenses &&
                <button className="g sm" title="Elimina account" onClick={() => remove(u)}>🗑</button>}
            </span>
          </div>
        ))}
        {msg && <p><small>✓ {msg}</small></p>}
        {err && <p className="err">{err}</p>}
      </div>

      <form className="card" onSubmit={create}>
        <h3>Nuovo utente</h3>
        <div className="f">
          <input placeholder="Nome utente" autoCapitalize="none" autoComplete="off" value={nu.username} onChange={e => setNu({ ...nu, username: e.target.value })} />
          <input placeholder="Password (min 6)" autoComplete="new-password" value={nu.password} onChange={e => setNu({ ...nu, password: e.target.value })} />
        </div>
        <div className="f" style={{ marginTop: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={nu.isAdmin} onChange={e => setNu({ ...nu, isAdmin: e.target.checked })} style={{ flex: 'none', minWidth: 0, width: 18, height: 18 }} />
            <span>Amministratore</span>
          </label>
          <button type="submit">Crea utente</button>
        </div>
      </form>
    </>
  );
}
