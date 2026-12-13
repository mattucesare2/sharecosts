'use client';
import { useState } from 'react';
import { useApp, useListData, settle, eur, num, api, today, fmtDate, NoList } from '../lib/app';

export default function Spese() {
  const { me, uid, cur, isOwner } = useApp();
  const [data, reload] = useListData(cur);
  const [desc, setDesc] = useState(''); const [amt, setAmt] = useState('');
  const [day, setDay] = useState(today()); const [payer, setPayer] = useState('');
  const [ed, setEd] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);

  const act = async fn => {
    setErr(''); setBusy(true);
    try { await fn(); await reload(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const addExp = e => {
    e.preventDefault();
    const a = num(amt);
    if (!desc.trim()) return setErr('Scrivi cosa hai comprato');
    if (!(a > 0)) return setErr('Importo non valido');
    act(async () => {
      await api(`lists/${cur}/expenses`, 'POST', { description: desc.trim(), amount: a, spentOn: day, paidBy: payer || me });
      setDesc(''); setAmt('');
    });
  };
  const saveExp = () => {
    const a = num(ed.amt);
    if (!ed.desc.trim() || !(a > 0)) return setErr('Descrizione o importo non validi');
    act(async () => {
      await api('expenses/' + ed.id, 'PATCH', { description: ed.desc.trim(), amount: a, spentOn: ed.day, paidBy: ed.payer });
      setEd(null);
    });
  };
  const delExp = id => confirm('Eliminare questa spesa?') && act(() => api('expenses/' + id, 'DELETE'));
  const markPaid = o => confirm(`Registrare che ${o.from} ha dato ${eur(o.v)} a ${o.to}?`) &&
    act(() => api(`lists/${cur}/payments`, 'POST', { from: o.from, to: o.to, amount: o.v }));
  const delPay = id => confirm('Annullare questo rimborso?') && act(() => api('payments/' + id, 'DELETE'));

  if (!cur) return <NoList />;
  if (!data) return <div className="card"><small>Caricamento…</small></div>;
  const { expenses: exp, members: mem, payments: pay } = data;
  const s = settle(exp, mem, pay);
  const canEdit = e => isOwner || e.user_id === uid || e.username === me;
  const names = mem.map(m => m.username);

  return (
    <>
      <form className="card" onSubmit={addExp}>
        <h3>Nuova spesa</h3>
        <div className="f">
          <input placeholder="Cosa?" value={desc} maxLength={120} onChange={e => setDesc(e.target.value)} />
          <input placeholder="€" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} style={{ maxWidth: 100 }} />
        </div>
        <div className="f" style={{ marginTop: 8 }}>
          <label className="lb">Pagato da
            <select value={payer || me} onChange={e => setPayer(e.target.value)}>
              {names.map(n => <option key={n} value={n}>{n === me ? `${n} (io)` : n}</option>)}
            </select>
          </label>
          <label className="lb">Data
            <input type="date" value={day} onChange={e => setDay(e.target.value)} />
          </label>
          <button type="submit" disabled={busy} style={{ alignSelf: 'flex-end' }}>Aggiungi</button>
        </div>
        {err && <p className="err">{err}</p>}
      </form>

      {exp.length > 0 && <>
        <div className="card hl">
          <h3>Totale: {eur(s.total)}</h3>
          {s.rows.map(r => (
            <div className="row" key={r.n}>
              <span>{r.n} <small>ha speso {eur(r.paid)} · quota {eur(r.owed)}{r.refunds ? ` · rimborsi ${r.refunds > 0 ? '+' : ''}${eur(r.refunds)}` : ''}</small></span>
              <b className={r.v > 0 ? 'pos' : r.v < 0 ? 'neg' : ''}>{r.v > 0 ? '+' : ''}{eur(r.v / 100)}</b>
            </div>
          ))}
        </div>
        <div className="card hl">
          <h3>Chi deve a chi</h3>
          {!s.out.length && <small>Tutto pareggiato 🎉</small>}
          {s.out.map((o, i) => (
            <div className="row" key={i} style={{ alignItems: 'center' }}>
              <span>{o.from} → {o.to}</span>
              <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                <b>{eur(o.v)}</b>
                {(isOwner || o.from === me || o.to === me) &&
                  <button className="g sm" disabled={busy} title="Registra il rimborso" onClick={() => markPaid(o)}>✓ Pagato</button>}
              </span>
            </div>
          ))}
        </div>
      </>}

      <div className="card cmp">
        <h3>Spese {exp.length > 0 && <small>({exp.length})</small>}</h3>
        {!exp.length && <small>Nessuna spesa. Aggiungi la prima qui sopra.</small>}
        {exp.map(e => ed?.id === e.id ? (
          <div className="row" key={e.id}>
            <div className="f" style={{ flex: 1 }}>
              <input value={ed.desc} maxLength={120} onChange={x => setEd({ ...ed, desc: x.target.value })} />
              <input inputMode="decimal" value={ed.amt} style={{ maxWidth: 90 }} onChange={x => setEd({ ...ed, amt: x.target.value })} />
              <select value={ed.payer} onChange={x => setEd({ ...ed, payer: x.target.value })} style={{ maxWidth: 140 }}>
                {[...new Set([...names, ed.payer])].map(n => <option key={n} value={n}>{n}</option>)}
              </select>
              <input type="date" value={ed.day} style={{ maxWidth: 150 }} onChange={x => setEd({ ...ed, day: x.target.value })} />
              <button disabled={busy} onClick={saveExp}>Salva</button>
              <button className="g" onClick={() => setEd(null)}>Annulla</button>
            </div>
          </div>
        ) : (
          <div className="row" key={e.id}>
            <span>{e.description} <small>— {e.username} · {fmtDate(e.spent_on)}</small></span>
            <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
              <b>{eur(Number(e.amount))}</b>
              {canEdit(e) && <>
                <button className="g" title="Modifica" onClick={() => setEd({ id: e.id, desc: e.description, amt: String(e.amount).replace('.', ','), day: e.spent_on, payer: e.username })}>✎</button>
                <button className="g" title="Elimina" onClick={() => delExp(e.id)}>🗑</button>
              </>}
            </span>
          </div>
        ))}
      </div>

      {pay.length > 0 && (
        <div className="card cmp">
          <h3>Rimborsi registrati</h3>
          {pay.map(p => (
            <div className="row" key={p.id}>
              <span>{p.from_user} → {p.to_user} <small>· {fmtDate(p.created_at)}</small></span>
              <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                <b>{eur(Number(p.amount))}</b>
                {(isOwner || [p.created_by, p.from_user, p.to_user].includes(me)) &&
                  <button className="g" title="Annulla rimborso" onClick={() => delPay(p.id)}>🗑</button>}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
