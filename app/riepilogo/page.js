'use client';
import { useApp, useListData, settle, eur, fmtDate, NoList, VERSION, forLabel } from '../../lib/app';

export default function Riepilogo() {
  const { cur, curList } = useApp();
  const [data] = useListData(cur, 30000);

  if (!cur) return <NoList />;
  if (!data) return <div className="card"><div className="spin" /></div>;
  const exp = [...data.expenses].reverse();
  const { members: mem, payments: pay, groups = [] } = data;
  const s = settle(exp, mem, pay, groups);
  const d = new Date().toLocaleDateString('it-IT');

  return (
    <div className="card">
      <div className="f noprint" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <small>Anteprima del riepilogo</small>
        <button onClick={() => window.print()}>Stampa / Salva PDF</button>
      </div>
      <h2 style={{ margin: '12px 0 2px' }}>Sharecosts — {curList?.name}</h2>
      <small>Riepilogo del {d}</small>

      <h3 style={{ marginTop: 16 }}>Spese</h3>
      <table className="tb">
        <thead><tr><th>Data</th><th>Descrizione</th><th>Pagato da</th><th className="r">Importo</th></tr></thead>
        <tbody>
          {exp.map(e => (
            <tr key={e.id}>
              <td>{fmtDate(e.spent_on)}</td>
              <td>{e.description}{forLabel(e, mem, groups) && <small> ({forLabel(e, mem, groups)})</small>}</td><td>{e.username}</td><td className="r">{eur(Number(e.amount))}</td>
            </tr>
          ))}
          <tr><td colSpan={3}><b>Totale</b></td><td className="r"><b>{eur(s.total)}</b></td></tr>
        </tbody>
      </table>

      <h3 style={{ marginTop: 16 }}>Per persona / gruppo</h3>
      <table className="tb">
        <thead><tr><th>Nome</th><th className="r">Quota</th><th className="r">Ha speso</th><th className="r">Deve sostenere</th><th className="r">Pagamenti</th><th className="r">Saldo</th></tr></thead>
        <tbody>
          {s.rows.map(r => (
            <tr key={r.key}>
              <td>{r.n}{r.group && <small> ({r.people.join(', ')})</small>}</td><td className="r">{String(r.w).replace('.', ',')}</td><td className="r">{eur(r.paid)}</td>
              <td className="r">{eur(r.owed)}</td><td className="r">{r.refunds ? eur(r.refunds) : '—'}</td>
              <td className="r">{r.v > 0 ? '+' : ''}{eur(r.v / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {pay.length > 0 && <>
        <h3 style={{ marginTop: 16 }}>Pagamenti già fatti</h3>
        <table className="tb">
          <thead><tr><th>Data</th><th>Da</th><th>A</th><th className="r">Importo</th></tr></thead>
          <tbody>
            {pay.map(p => <tr key={p.id}><td>{fmtDate(p.created_at)}</td><td>{s.label(p.from_user)}</td><td>{s.label(p.to_user)}</td><td className="r">{eur(Number(p.amount))}</td></tr>)}
          </tbody>
        </table>
      </>}

      <h3 style={{ marginTop: 16 }}>Chi deve a chi</h3>
      {!s.out.length && <small>Tutto pareggiato.</small>}
      {s.out.map((o, i) => <div className="row" key={i}><span>{o.from} → {o.to}</span><b>{eur(o.v)}</b></div>)}

      <p style={{ marginTop: 24 }}><small>Generato con Sharecosts by Cesare Mattu {VERSION}</small></p>
    </div>
  );
}
