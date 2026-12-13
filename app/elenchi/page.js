'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp, api, fmtDate, Avatar } from '../../lib/app';

export default function Elenchi() {
  const { lists, cur, pick, loadLists } = useApp();
  const router = useRouter();
  const [name, setName] = useState(''); const [err, setErr] = useState('');
  const [ren, setRen] = useState(null);
  const [pw, setPw] = useState({ old: '', nw: '' }); const [pwMsg, setPwMsg] = useState('');

  const run = async fn => { setErr(''); try { await fn(); } catch (e) { setErr(e.message); } };
  const addList = e => {
    e.preventDefault();
    if (!name.trim()) return;
    run(async () => {
      const { list } = await api('lists', 'POST', { name: name.trim() });
      setName(''); await loadLists(); pick(list.id); router.push('/quote');
    });
  };
  const rename = () => run(async () => {
    await api('lists/' + ren.id, 'PATCH', { name: ren.name.trim() });
    setRen(null); loadLists();
  });
  const remove = l => {
    const typed = prompt(`Eliminare "${l.name}" con tutte le sue spese? Non si può annullare.\nScrivi il nome dell'elenco per confermare:`);
    if (typed === null) return;
    if (typed.trim() !== l.name) return setErr('Il nome non corrisponde: elenco non eliminato.');
    run(async () => { await api('lists/' + l.id, 'DELETE'); await loadLists(); });
  };
  const open = id => { pick(id); router.push('/'); };
  const changePw = async e => {
    e.preventDefault(); setPwMsg('');
    try {
      await api('auth/password', 'POST', { oldPassword: pw.old, newPassword: pw.nw });
      setPw({ old: '', nw: '' }); setPwMsg('✓ Password cambiata');
    } catch (x) { setPwMsg(x.message); }
  };

  return (
    <>
      <form className="card" onSubmit={addList}>
        <h3>Nuovo elenco</h3>
        <div className="f">
          <input placeholder="Nome dell'elenco… (es. Vacanza Sardegna)" maxLength={80} value={name} onChange={e => setName(e.target.value)} />
          <button type="submit">Crea</button>
        </div>
      </form>
      <div className="card">
        <h3>Elenchi a cui hai accesso</h3>
        {!lists.length && <small>Nessun elenco. Crea il tuo, oppure chiedi a chi ne ha uno di aggiungerti tra i partecipanti.</small>}
        {lists.map(l => ren?.id === l.id ? (
          <div className="row" key={l.id}>
            <div className="f" style={{ flex: 1 }}>
              <input value={ren.name} maxLength={80} onChange={e => setRen({ ...ren, name: e.target.value })} />
              <button onClick={rename}>Salva</button>
              <button className="g" onClick={() => setRen(null)}>Annulla</button>
            </div>
          </div>
        ) : (
          <div className="row" key={l.id} style={{ alignItems: 'center' }}>
            <span className="who"><Avatar name={l.name} /><span><b>{l.name}</b><br /><small>di {l.username} · {fmtDate(l.created_at)}</small></span></span>
            <span className="f" style={{ flexWrap: 'nowrap', alignItems: 'center' }}>
              {l.id === cur ? <small>✓ in uso</small> : <button className="g" onClick={() => open(l.id)}>Apri</button>}
              {l.is_owner && <>
                <button className="g" title="Rinomina" onClick={() => setRen({ id: l.id, name: l.name })}>✎</button>
                <button className="g" title="Elimina elenco" onClick={() => remove(l)}>🗑</button>
              </>}
            </span>
          </div>
        ))}
        {err && <p className="err">{err}</p>}
      </div>
      <form className="card" onSubmit={changePw}>
        <h3>Il tuo account</h3>
        <div className="f">
          <input type="password" placeholder="Password attuale" autoComplete="current-password" value={pw.old} onChange={e => setPw({ ...pw, old: e.target.value })} />
          <input type="password" placeholder="Nuova password (min 6)" autoComplete="new-password" value={pw.nw} onChange={e => setPw({ ...pw, nw: e.target.value })} />
          <button type="submit">Cambia password</button>
        </div>
        {pwMsg && <p><small>{pwMsg}</small></p>}
      </form>
    </>
  );
}
