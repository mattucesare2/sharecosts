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
  const [pf, setPf] = useState(null); // modulo "registra un pagamento": { from, to, amt }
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
    act(() => api(`lists/${cur}/payments`, 'POST', { from: o.fromKey, to: o.toKey, amount: o.v }), '✓ Pagamento registrato');
  const delPay = id => confirm('Annullare questo pagamento?') && act(() => api('payments/' + id, 'DELETE'), 'Pagamento annullato');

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
  const myKey = units.find(u => u.people.includes(me))?.key || '';
  const openPay = (from = myKey, to = '', amt = '') => {
    setOpen(false); setErr('');
    setPf({ from, to: to || units.find(u => u.key !== from)?.key || '', amt: amt ? String(amt).replace('.', ',') : '' });
  };
  const savePay = e => {
    e.preventDefault();
    const a = num(pf.amt);
    if (pf.from === pf.to) return setErr('Chi dà e chi riceve devono essere diversi');
    if (!(a > 0)) return setErr('Importo non valido');
    const lab = k => units.find(u => u.key === k)?.n || k;
    act(async () => {
      await api(`lists/${cur}/payments`, 'POST', { from: pf.from, to: pf.to, amount: a });
      setPf(null);
    }, `✓ Registrato: ${lab(pf.from)} ha dato ${eur(a)} a ${lab(pf.to)}`);
  };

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
        <>
          <button className="addbtn" onClick={() => { setPf(null); setOpen(true); setErr(''); setDay(today()); }}>＋ Aggiungi una spesa</button>
          {units.length > 1 && !pf && <button className="g paybtn" onClick={() => openPay()}>💵 Registra un pagamento (contanti, bonifico, acconto…)</button>}
        </>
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
      {pf && (
        <form className="card addform" onSubmit={savePay}>
          <div className="f" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0 }}>💵 Registra un pagamento</h3>
            <button type="button" className="g sm" onClick={() => setPf(null)}>Chiudi</button>
          </div>
          <small>Quando qualcuno dà soldi a un altro per pareggiare i conti. Non è una spesa: aggiorna solo i saldi.</small>
          <div className="f" style={{ marginTop: 10 }}>
            <label className="lb">Chi ha dato
              <select value={pf.from} onChange={e => setPf({ ...pf, from: e.target.value })}>
                {units.map(u => <option key={u.key} value={u.key}>{u.group ? '👪 ' : ''}{u.n}{u.people.includes(me) ? ' (io)' : ''}</option>)}
              </select>
            </label>
            <label className="lb">A chi
              <select value={pf.to} onChange={e => setPf({ ...pf, to: e.target.value })}>
                {units.map(u => <option key={u.key} value={u.key}>{u.group ? '👪 ' : ''}{u.n}{u.people.includes(me) ? ' (io)' : ''}</option>)}
              </select>
            </label>
          </div>
          <div className="f" style={{ marginTop: 10, alignItems: 'flex-end' }}>
            <label className="lb">Quanto
              <input autoFocus className="amt" style={{ maxWidth: 'none' }} placeholder="0,00 €" inputMode="decimal" value={pf.amt} onChange={e => setPf({ ...pf, amt: e.target.value })} />
            </label>
            <button type="submit" disabled={busy}>Registra</button>
          </div>
          {(() => {
            const o = s.out.find(x => x.fromKey === pf.from && x.toKey === pf.to);
            return o ? <p style={{ margin: '8px 0 0' }}><small>Debito attuale: {eur(o.v)} · <a href="#" onClick={e => { e.preventDefault(); setPf({ ...pf, amt: String(o.v).replace('.', ',') }); }}>usa tutto l'importo</a></small></p> : null;
          })()}
          {err && <p className="err">{err}</p>}
        </form>
      )}
      {!open && !pf && err && <p className="err">{err}</p>}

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
          {s.out.length > 0 && <small>Se ha pagato tutto premi <b>✓ Saldato</b>; se ha dato solo una parte premi <b>Parte</b> e scrivi quanto.</small>}
          {s.out.map((o, i) => (
            <div className="row" key={i}>
              <span className="who"><Avatar name={o.from} group={o.fromKey.startsWith('@')} />
                <span><b>{o.from}</b> deve dare <b className="neg">{eur(o.v)}</b> a <b>{o.to}</b></span></span>
              {involved(o) && <span className="f" style={{ flexWrap: 'nowrap', gap: 4 }}>
                <button className="g sm" disabled={busy} title="Segna tutto il debito come saldato" onClick={() => markPaid(o)}>✓ Saldato</button>
                <button className="g sm" disabled={busy} title="Ha dato solo una parte" onClick={() => { openPay(o.fromKey, o.toKey); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Parte</button>
              </span>}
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
                  <small>{r.group && `${r.people.join(', ')} · `}speso {eur(r.paid)} · quota {eur(r.owed)}{r.refunds ? ` · pagamenti ${r.refunds > 0 ? '+' : ''}${eur(r.refunds)}` : ''}</small></span>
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
          <h3>Pagamenti registrati</h3>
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
