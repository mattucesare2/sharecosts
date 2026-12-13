'use client';
import { useState } from 'react';
import { useApp, useListData, settle, eur, num, api, Avatar, NoList } from '../../lib/app';

const w2s = w => String(w).replace('.', ',');

export default function Quote() {
  const { cur, curList, isOwner, loadLists } = useApp();
  const [data, reload] = useListData(cur);
  const [mName, setMName] = useState(''); const [mW, setMW] = useState('1');
  const [gName, setGName] = useState(''); const [gW, setGW] = useState('2');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');

  const run = async (fn, ok) => {
    setErr(''); setMsg('');
    try { const d = await fn(); if (d?.warning) setMsg(d.warning); ok && ok(); return true; }
    catch (e) { setErr(e.message); }
    finally { reload(); }
  };
  const setWeight = (username, v) => {
    const w = num(v);
    if (!(w > 0)) { setErr('Il peso deve essere un numero maggiore di 0'); return reload(); }
    return run(() => api(`lists/${cur}/members`, 'PUT', { username, weight: w }));
  };
  const addMember = async e => {
    e.preventDefault();
    const n = mName.trim().toLowerCase();
    if (!n) return;
    if (await setWeight(n, mW || '1')) { setMName(''); setMW('1'); loadLists(); }
  };
  const delMember = username => confirm(`Togliere ${username} dai partecipanti? Non vedrà più l'elenco.`) &&
    run(() => api(`lists/${cur}/members?username=${encodeURIComponent(username)}`, 'DELETE'));
  const setGroup = (username, groupId) => run(() => api(`lists/${cur}/members/group`, 'PUT', { username, groupId: groupId || null }));
  const addGroup = e => {
    e.preventDefault();
    const w = num(gW);
    if (!gName.trim()) return;
    if (!(w > 0)) return setErr('Il peso deve essere un numero maggiore di 0');
    run(() => api(`lists/${cur}/groups`, 'POST', { name: gName.trim(), weight: w }), () => { setGName(''); setGW('2'); });
  };
  const patchGroup = (id, body) => run(() => api('groups/' + id, 'PATCH', body));
  const delGroup = g => confirm(`Eliminare il gruppo "${g.name}"? Le persone torneranno a contare singolarmente.`) &&
    run(() => api('groups/' + g.id, 'DELETE'));

  if (!cur) return <NoList />;
  if (!data) return <div className="card"><div className="spin" /></div>;
  const { expenses: exp, members: mem, payments: pay, groups = [] } = data;
  const s = settle(exp, mem, pay, groups);
  const creator = curList?.username;
  const gById = Object.fromEntries(groups.map(g => [g.id, g]));
  const W = s.rows.reduce((a, r) => a + r.w, 0);

  return (
    <>
      <div className="card">
        <h3>Come si divide{curList ? ` — ${curList.name}` : ''}</h3>
        <small>Ogni persona o gruppo paga in proporzione al suo peso. {s.total > 0 && `Su ${eur(s.total)} di spese:`}</small>
        {s.rows.map(r => (
          <div className="row" key={r.key}>
            <span className="who"><Avatar name={r.n} group={r.group} />
              <span>{r.n} {r.group && <small>({r.people.join(', ') || 'vuoto'})</small>}</span></span>
            <span><span className="chip">peso {w2s(r.w)} · {W ? Math.round((r.w / W) * 100) : 0}%</span> {s.total > 0 && <b>{eur(r.owed)}</b>}</span>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Partecipanti</h3>
        <small>
          {isOwner
            ? 'Solo chi è qui vede l\'elenco e può aggiungere spese: scrivi il nome utente esatto. Il peso vale per chi non è in un gruppo (es. 0,5 per un bambino). Puoi aggiungere anche persone senza account.'
            : `Solo ${creator}, che ha creato l'elenco, può gestire partecipanti, gruppi e pesi.`}
        </small>
        {mem.map(m => {
          const g = m.group_id && gById[m.group_id];
          return (
            <div className="row mw" key={m.username + m.weight + m.group_id}>
              <span className="who"><Avatar name={m.username} />
                <span>{m.username}
                  {m.username === creator && <small> (creatore)</small>}
                  {!m.registered && <small> (senza account)</small>}</span></span>
              <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                {isOwner && groups.length > 0 && (
                  <select value={m.group_id || ''} onChange={e => setGroup(m.username, e.target.value)} style={{ maxWidth: 130, minWidth: 0, padding: '6px 8px' }} title="Gruppo">
                    <option value="">da solo</option>
                    {groups.map(x => <option key={x.id} value={x.id}>👪 {x.name}</option>)}
                  </select>
                )}
                {!isOwner && g && <span className="chip">👪 {g.name}</span>}
                {g ? <small title="Conta il peso del gruppo">—</small> : isOwner ? (
                  <input style={{ maxWidth: 64, minWidth: 0, padding: '6px 8px' }} inputMode="decimal" defaultValue={w2s(m.weight)} title="Peso"
                    onBlur={x => num(x.target.value) !== m.weight && setWeight(m.username, x.target.value)} />
                ) : <b>{w2s(m.weight)}</b>}
                {isOwner && m.username !== creator &&
                  <button className="g" title="Rimuovi (non vedrà più l'elenco)" onClick={() => delMember(m.username)}>✕</button>}
              </span>
            </div>
          );
        })}
        {isOwner && (
          <form className="f" style={{ marginTop: 10 }} onSubmit={addMember}>
            <input placeholder="Nome utente da aggiungere…" autoCapitalize="none" value={mName} onChange={e => setMName(e.target.value)} />
            <input inputMode="decimal" value={mW} onChange={e => setMW(e.target.value)} style={{ maxWidth: 64, minWidth: 0 }} title="Peso" />
            <button type="submit">Aggiungi</button>
          </form>
        )}
      </div>

      <div className="card">
        <h3>👪 Gruppi</h3>
        <small>Un gruppo (es. una famiglia) paga come un'unica unità con il suo peso, qualunque sia il numero di persone dentro. Le spese dei suoi membri si sommano nel gruppo.</small>
        {!groups.length && <p><small>Nessun gruppo.</small></p>}
        {groups.map(g => {
          const people = mem.filter(m => m.group_id === g.id).map(m => m.username);
          return (
            <div className="row" key={g.id + g.weight + g.name}>
              <span className="who"><Avatar name={g.name} group />
                <span>{isOwner
                  ? <input defaultValue={g.name} maxLength={40} style={{ minWidth: 0, padding: '6px 8px' }}
                      onBlur={x => x.target.value.trim() && x.target.value.trim() !== g.name && patchGroup(g.id, { name: x.target.value.trim() })} />
                  : <b>{g.name}</b>}
                  <br /><small>{people.length ? people.join(', ') : 'nessuno dentro: assegna le persone qui sopra'}</small></span></span>
              <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                {isOwner ? (
                  <input style={{ maxWidth: 64, minWidth: 0, padding: '6px 8px' }} inputMode="decimal" defaultValue={w2s(g.weight)} title="Peso del gruppo"
                    onBlur={x => { const w = num(x.target.value); if (w > 0 && w !== g.weight) patchGroup(g.id, { weight: w }); }} />
                ) : <span className="chip">peso {w2s(g.weight)}</span>}
                {isOwner && <button className="g" title="Elimina gruppo" onClick={() => delGroup(g)}>✕</button>}
              </span>
            </div>
          );
        })}
        {isOwner && (
          <form className="f" style={{ marginTop: 10 }} onSubmit={addGroup}>
            <input placeholder="Nome del gruppo (es. Famiglia Rossi)…" maxLength={40} value={gName} onChange={e => setGName(e.target.value)} />
            <input inputMode="decimal" value={gW} onChange={e => setGW(e.target.value)} style={{ maxWidth: 64, minWidth: 0 }} title="Peso" />
            <button type="submit">Crea gruppo</button>
          </form>
        )}
      </div>
      {msg && <p><small>ℹ️ {msg}</small></p>}
      {err && <p className="err">{err}</p>}
    </>
  );
}
