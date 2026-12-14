'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useApp, useListData, settle, eur, num, api, today, fmtDate, dayLabel, Avatar, NoList, unitsOf, ForWhom, forLabel } from '../lib/app';

export default function Spese() {
  const { me, uid, cur, isOwner, curList } = useApp();
  const [data, reload] = useListData(cur);
  const [desc, setDesc] = useState(''); const [amt, setAmt] = useState('');
  const [day, setDay] = useState(today()); const [payer, setPayer] = useState('');
  const [ed, setEd] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [find, setFind] = useState('');
  const [forW, setForW] = useState(null);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState('');
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  const act = async (fn, ok) => {
    setErr(''); setBusy(true);
    try { await fn(); await reload(); if (ok) setToast(ok); return true; }
    catch (e) { setErr(e.message); setToast(''); } finally { setBusy(false); }
  };
  const addExp = e => {
    e.preventDefault();
    const a = num(amt);
    if (!desc.trim()) return setErr('Scrivi cosa hai comprato');
    if (!(a > 0)) return setErr('Importo non valido');
    act(async () => {
      await api(`lists/${cur}/expenses`, 'POST', { description: desc.trim(), amount: a, spentOn: day, paidBy: payer || me, sharedWith: forW });
      setDesc(''); setAmt(''); setForW(null); setOpen(false);
    }, `✓ Spesa "${desc.trim()}" aggiunta`);
  };
  const saveExp = () => {
    const a = num(ed.amt);
    if (!ed.desc.trim() || !(a > 0)) return setErr('Descrizione o importo non validi');
    act(async () => {
      await api('expenses/' + ed.id, 'PATCH', { description: ed.desc.trim(), amount: a, spentOn: ed.day, paidBy: ed.payer, sharedWith: ed.forW });
      setEd(null);
    }, '✓ Spesa aggiornata');
  };
  const delExp = id => confirm('Eliminare questa spesa?') && act(() => api('expenses/' + id, 'DELETE'), 'Spesa eliminata');
  const markPaid = o => confirm(`Confermi che ${o.from} ha dato ${eur(o.v)} a ${o.to}?`) &&
    act(() => api(`lists/${cur}/payments`, 'POST', { from: o.fromKey, to: o.toKey, amount: o.v }), '✓ Rimborso registrato');
  const delPay = id => confirm('Annullare questo rimborso?') && act(() => api('payments/' + id, 'DELETE'), 'Rimborso annullato');

  if (!cur) return <NoList />;
  if (!data) return <div className="card"><div className="spin" /></div>;
  const { expenses: exp, members: mem, payments: pay, groups = [] } = data;
  const s = settle(exp, mem, pay, groups);
  const canEdit = e => isOwner || e.user_id === uid || e.username === me;
  const names = mem.map(m => m.username);
  const units = unitsOf(mem, groups);
  const validFor = v => v && v.filter(n => names.includes(n)).length ? v.filter(n => names.includes(n)) : null;
  const mine = s.rows.find(r => r.people.includes(me));
  const involved = o => isOwner || o.fromPeople.includes(me) || o.toPeople.includes(me);

  const q = find.trim().toLowerCase();
  const shown = q ? exp.filter(e => e.description.toLowerCase().includes(q) || e.username.includes(q)) : exp;
  const byDay = []; shown.forEach(e => {
    const last = byDay[byDay.length - 1];
    if (last && last.day === e.spent_on) last.items.push(e); else byDay.push({ day: e.spent_on, items: [e] });
  });

  return (
    <>
      <div className="card hero">
        <small>{curList?.name} · {exp.length} {exp.length === 1 ? 'spesa' : 'spese'}</small>
        <div className="big">{eur(s.total)}</div>
        {mine && exp.length > 0 && (
          <span className="mine">
            {mine.group ? `${mine.n}: ` : 'Tu: '}
            {mine.v > 0 ? `devi ricevere ${eur(mine.v / 100)}` : mine.v < 0 ? `devi dare ${eur(-mine.v / 100)}` : 'sei in pari ✓'}
          </span>
        )}
      </div>

      {!open ? (
        <button className="addbtn" onClick={() => { setOpen(true); setErr(''); setDay(today()); }}>＋ Aggiungi una spesa</button>
      ) : (
      <form className="card addform" onSubmit={addExp}>
        <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Nuova spesa</h3>
          <button type="button" className="g sm" onClick={() => setOpen(false)}>Chiudi</button>
        </div>
        <div style={{ height: 8 }} />
        <div className="f">
          <input autoFocus placeholder="Cosa? (es. spesa, benzina…)" value={desc} maxLength={120} onChange={e => setDesc(e.target.value)} />
          <input className="amt" placeholder="0,00 €" inputMode="decimal" value={amt} onChange={e => setAmt(e.target.value)} />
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
        </div>
        <div style={{ marginTop: 10 }}>
          <small><b>Per chi è?</b> Togli la spunta a chi non ne usufruisce.</small>
          <div style={{ marginTop: 6 }}><ForWhom units={units} value={validFor(forW)} onChange={setForW} /></div>
        </div>
        <div className="f" style={{ marginTop: 10, justifyContent: 'flex-end' }}>
          <button type="submit" disabled={busy}>Aggiungi spesa</button>
        </div>
        {err && <p className="err">{err}</p>}
      </form>
      )}
      {!open && err && <p className="err">{err}</p>}

      {!exp.length && (
        <div className="card steps">
          <h3>Come si comincia</h3>
          <ol>
            <li className={mem.length > 1 ? 'done' : ''}><Link href="/quote">Aggiungi i partecipanti</Link> (e, se vuoi, raggruppali in famiglie con un peso)</li>
            <li>Ognuno aggiunge le spese che paga, con il pulsante qui sopra</li>
            <li>Sharecosts calcola da solo <b>chi deve dare quanto a chi</b></li>
          </ol>
        </div>
      )}

      {exp.length > 0 && <>
        <div className="card hl">
          <h3>Chi deve a chi</h3>
          {!s.out.length && <small>Tutti in pari 🎉 Nessuno deve niente a nessuno.</small>}
          {s.out.length > 0 && <small>Quando uno paga l'altro, premi <b>✓ Saldato</b> e i conti si aggiornano.</small>}
          {s.out.map((o, i) => (
            <div className="row" key={i}>
              <span className="who"><Avatar name={o.from} group={o.fromKey.startsWith('@')} />
                <span><b>{o.from}</b> deve dare <b className="neg">{eur(o.v)}</b> a <b>{o.to}</b></span></span>
              {involved(o) && <button className="g sm" disabled={busy} title="Segna questo debito come saldato" onClick={() => markPaid(o)}>✓ Saldato</button>}
            </div>
          ))}
        </div>
        <div className="card">
          <h3>Saldi <small>· chi ha speso più o meno della sua parte</small></h3>
          {s.rows.map(r => (
            <div className="row" key={r.key}>
              <span className="who">
                <Avatar name={r.n} group={r.group} />
                <span>{r.n} {r.group && <span className="chip">peso {String(r.w).replace('.', ',')}</span>}<br />
                  <small>{r.group && `${r.people.join(', ')} · `}speso {eur(r.paid)} · quota {eur(r.owed)}{r.refunds ? ` · rimborsi ${r.refunds > 0 ? '+' : ''}${eur(r.refunds)}` : ''}</small></span>
              </span>
              <span className="bal"><b className={r.v > 0 ? 'pos' : r.v < 0 ? 'neg' : ''}>{r.v > 0 ? '+' : ''}{eur(r.v / 100)}</b>
                <small>{r.v > 0 ? 'riceve' : r.v < 0 ? 'deve dare' : 'in pari'}</small></span>
            </div>
          ))}
        </div>
      </>}

      <div className="card cmp">
        <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <h3 style={{ margin: 0 }}>Spese</h3>
          {exp.length > 6 && <input placeholder="🔍 Cerca…" value={find} onChange={e => setFind(e.target.value)} style={{ maxWidth: 180, minWidth: 0 }} />}
        </div>
        {!exp.length && <small>Nessuna spesa. Aggiungi la prima qui sopra.</small>}
        {q && !shown.length && <small>Nessuna spesa trovata.</small>}
        {byDay.map(g => (
          <div key={g.day}>
            <div className="day">{dayLabel(g.day)}</div>
            {g.items.map(e => ed?.id === e.id ? (
              <div className="row" key={e.id}>
                <div className="f" style={{ flex: 1 }}>
                  <input value={ed.desc} maxLength={120} onChange={x => setEd({ ...ed, desc: x.target.value })} />
                  <input className="amt" inputMode="decimal" value={ed.amt} onChange={x => setEd({ ...ed, amt: x.target.value })} />
                  <select value={ed.payer} onChange={x => setEd({ ...ed, payer: x.target.value })} style={{ maxWidth: 140 }}>
                    {[...new Set([...names, ed.payer])].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                  <input type="date" value={ed.day} style={{ maxWidth: 160 }} onChange={x => setEd({ ...ed, day: x.target.value })} />
                  <div style={{ flexBasis: '100%' }}><ForWhom units={units} value={validFor(ed.forW)} onChange={v => setEd({ ...ed, forW: v })} /></div>
                  <button disabled={busy} onClick={saveExp}>Salva</button>
                  <button className="g" onClick={() => setEd(null)}>Annulla</button>
                </div>
              </div>
            ) : (
              <div className="row" key={e.id}>
                <span className="who"><Avatar name={e.username} size={24} /><span>{e.description} <small>— {e.username}</small>{forLabel(e, mem, groups) && <><br /><span className="chip">{forLabel(e, mem, groups)}</span></>}</span></span>
                <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                  <b>{eur(Number(e.amount))}</b>
                  {canEdit(e) && <>
                    <button className="g" title="Modifica" onClick={() => setEd({ id: e.id, desc: e.description, amt: String(e.amount).replace('.', ','), day: e.spent_on, payer: e.username, forW: e.shared_with || null })}>✎</button>
                    <button className="g" title="Elimina" onClick={() => delExp(e.id)}>🗑</button>
                  </>}
                </span>
              </div>
            ))}
          </div>
        ))}
      </div>

      {pay.length > 0 && (
        <div className="card cmp">
          <h3>Rimborsi registrati</h3>
          {pay.map(p => (
            <div className="row" key={p.id}>
              <span>{s.label(p.from_user)} → {s.label(p.to_user)} <small>· {fmtDate(p.created_at)}</small></span>
              <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
                <b>{eur(Number(p.amount))}</b>
                {(isOwner || [p.created_by, p.from_user, p.to_user].includes(me)) &&
                  <button className="g" title="Annulla rimborso" onClick={() => delPay(p.id)}>🗑</button>}
              </span>
            </div>
          ))}
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
