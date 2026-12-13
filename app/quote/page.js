'use client';
import { useState } from 'react';
import { useApp, useListData, settle, num, api, NoList } from '../../lib/app';

export default function Quote() {
  const { cur, curList, isOwner, loadLists } = useApp();
  const [data, reload] = useListData(cur);
  const [mName, setMName] = useState(''); const [mW, setMW] = useState('1');
  const [msg, setMsg] = useState(''); const [err, setErr] = useState('');

  const setWeight = async (username, v) => {
    setErr(''); setMsg('');
    const w = num(v);
    if (!(w > 0)) { setErr('La quota deve essere un numero maggiore di 0'); return reload(); }
    try {
      const d = await api(`lists/${cur}/members`, 'PUT', { username, weight: w });
      if (d.warning) setMsg(d.warning);
      return true;
    } catch (e) { setErr(e.message); }
    finally { reload(); }
  };
  const addMember = async e => {
    e.preventDefault();
    const n = mName.trim().toLowerCase();
    if (!n) return;
    if (await setWeight(n, mW || '1')) { setMName(''); setMW('1'); loadLists(); }
  };
  const delMember = async username => {
    if (!confirm(`Togliere ${username} dai partecipanti? Non vedrà più l'elenco.`)) return;
    setErr('');
    try { await api(`lists/${cur}/members?username=${encodeURIComponent(username)}`, 'DELETE'); }
    catch (e) { setErr(e.message); }
    reload();
  };

  if (!cur) return <NoList />;
  if (!data) return <div className="card"><small>Caricamento…</small></div>;
  const { expenses: exp, members: mem, payments: pay } = data;
  const s = settle(exp, mem, pay);
  const reg = Object.fromEntries(mem.map(m => [m.username, m.registered]));
  const inMem = n => n in reg;
  const creator = curList?.username;

  return (
    <div className="card">
      <h3>Partecipanti e quote{curList ? ` — ${curList.name}` : ''}</h3>
      <small>
        {isOwner
          ? 'Solo gli utenti elencati qui possono vedere questo elenco e aggiungere spese: scrivi il nome utente esatto. La quota è un peso: chi ha 2 paga il doppio di chi ha 1 (es. 0,5 per un bambino). Puoi aggiungere anche persone senza account: contano nelle quote.'
          : `Solo ${creator}, che ha creato l'elenco, può aggiungere o togliere partecipanti e cambiare le quote.`}
      </small>
      {s.rows.map(r => (
        <div className="row" key={r.n + r.w} style={{ alignItems: 'center' }}>
          <span>
            {r.n}
            {r.n === creator && <small> (creatore)</small>}
            {inMem(r.n) && !reg[r.n] && <small> (senza account)</small>}
            {!inMem(r.n) && <small> (non più partecipante)</small>}
          </span>
          <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
            {isOwner ? (
              <input style={{ maxWidth: 70, minWidth: 0 }} inputMode="decimal" defaultValue={String(r.w).replace('.', ',')}
                onBlur={x => num(x.target.value) !== r.w && setWeight(r.n, x.target.value)} />
            ) : <b>{String(r.w).replace('.', ',')}</b>}
            {isOwner && inMem(r.n) && r.n !== creator &&
              <button className="g" title="Rimuovi (non vedrà più l'elenco)" onClick={() => delMember(r.n)}>✕</button>}
          </span>
        </div>
      ))}
      {isOwner && (
        <form className="f" style={{ marginTop: 10 }} onSubmit={addMember}>
          <input placeholder="Nome utente da aggiungere…" autoCapitalize="none" value={mName} onChange={e => setMName(e.target.value)} />
          <input inputMode="decimal" value={mW} onChange={e => setMW(e.target.value)} style={{ maxWidth: 70, minWidth: 0 }} title="Quota" />
          <button type="submit">Aggiungi</button>
        </form>
      )}
      {msg && <p><small>ℹ️ {msg}</small></p>}
      {err && <p className="err">{err}</p>}
    </div>
  );
}
