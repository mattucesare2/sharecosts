import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { q, one } from '../../../lib/db';
import { getUser, setSession, clearSession } from '../../../lib/auth';

export const dynamic = 'force-dynamic';

const json = (d, s = 200) => NextResponse.json(d, { status: s, headers: { 'Cache-Control': 'no-store' } });
const bad = (error, s = 400) => json({ error }, s);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USER = /^[a-z0-9_.-]{3,20}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const money = v => {
  const n = Math.round(parseFloat(String(v ?? '').replace(',', '.')) * 100) / 100;
  return n > 0 && n < 1e8 ? n : null;
};
const text = (v, max) => {
  const s = String(v ?? '').trim();
  return s && s.length <= max ? s : null;
};

const EXP_COLS = `id, list_id, user_id, username, description, amount::float8 as amount, shared_with,
  to_char(spent_on, 'YYYY-MM-DD') as spent_on, created_at`;

// "Per chi" di una spesa: elenco di nomi utente, oppure null = tutti i partecipanti.
async function sharedWith(listId, v) {
  if (v === undefined) return { keep: true };
  if (v === null) return { value: null };
  if (!Array.isArray(v)) return { error: 'Elenco "per chi" non valido' };
  const names = [...new Set(v.map(x => String(x).toLowerCase()))];
  if (!names.length) return { error: 'Scegli almeno una persona per cui è la spesa' };
  const mem = (await q('select username from list_members where list_id = $1', [listId])).map(r => r.username);
  if (names.some(n => !mem.includes(n))) return { error: 'Puoi scegliere solo partecipanti dell\'elenco' };
  return { value: mem.every(n => names.includes(n)) ? null : names };
}

async function visibleList(id, u) {
  if (!UUID.test(id)) return null;
  return one(
    `select l.*, (l.user_id = $2) as is_owner from lists l
     where l.id = $1 and (l.user_id = $2 or exists
       (select 1 from list_members m where m.list_id = l.id and m.username = $3))`,
    [id, u.id, u.username]);
}
const isParty = async (listId, key) => key.startsWith('@')
  ? UUID.test(key.slice(1)) && !!(await one('select 1 from list_groups where id=$1 and list_id=$2', [key.slice(1), listId]))
  : isMember(listId, key);
const isMember = async (listId, name) =>
  !!(await one('select 1 from list_members where list_id=$1 and username=$2', [listId, name]));

async function handle(req, path) {
  const m = req.method;
  const body = ['POST', 'PUT', 'PATCH'].includes(m) ? await req.json().catch(() => ({})) : {};
  const [a, b, c] = path;

  // ---------- autenticazione ----------
  if (a === 'auth') {
    if (b === 'logout' && m === 'POST') { clearSession(); return json({ ok: true }); }
    if ((b === 'login' || b === 'register') && m === 'POST') {
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!USER.test(username)) return bad('Nome utente: 3-20 caratteri (lettere, numeri, . _ -)');
      if (password.length < 6 || password.length > 100) return bad('La password deve avere almeno 6 caratteri');
      if (b === 'register') {
        const hash = await bcrypt.hash(password, 10);
        const user = await one(
          `insert into users (username, password_hash) values ($1, $2)
           on conflict (username) do nothing returning id, username`, [username, hash]);
        if (!user) return bad('Nome utente già in uso');
        await setSession(user);
        return json({ user: { ...user, is_admin: false } });
      }
      const row = await one('select id, username, password_hash, disabled, is_admin from users where username = $1', [username]);
      if (!row || !(await bcrypt.compare(password, row.password_hash))) {
        await new Promise(r => setTimeout(r, 400));
        return bad('Nome utente o password errati', 401);
      }
      if (row.disabled) return bad('Account bloccato: contatta un amministratore', 403);
      await setSession(row);
      return json({ user: { id: row.id, username: row.username, is_admin: row.is_admin } });
    }
  }

  const u = await getUser();
  if (!u) return bad('Non autenticato', 401);
  const acc = await one('select username, is_admin, disabled from users where id = $1', [u.id]);
  if (!acc || acc.disabled) { clearSession(); return bad('Non autenticato', 401); }
  u.is_admin = acc.is_admin;

  if (a === 'me' && m === 'GET') return json({ user: u });

  // ---------- amministrazione utenti (solo admin) ----------
  if (a === 'admin') {
    if (!u.is_admin) return bad('Solo gli amministratori possono farlo', 403);
    if (b === 'users' && !c) {
      if (m === 'GET') {
        const users = await q(
          `select u.id, u.username, u.is_admin, u.disabled, u.created_at,
             (select count(*)::int from lists l where l.user_id = u.id) as lists_owned,
             (select count(*)::int from list_members m where m.username = u.username) as memberships,
             (select count(*)::int from expenses e where e.user_id = u.id) as expenses
           from users u order by u.is_admin desc, u.username`);
        return json({ users });
      }
      if (m === 'POST') {
        const username = String(body.username || '').trim().toLowerCase();
        const password = String(body.password || '');
        if (!USER.test(username)) return bad('Nome utente: 3-20 caratteri (lettere, numeri, . _ -)');
        if (password.length < 6 || password.length > 100) return bad('La password deve avere almeno 6 caratteri');
        const nu = await one(
          `insert into users (username, password_hash, is_admin) values ($1, $2, $3)
           on conflict (username) do nothing returning id`, [username, await bcrypt.hash(password, 10), !!body.isAdmin]);
        if (!nu) return bad('Nome utente già in uso');
        return json({ id: nu.id });
      }
    }
    if (b === 'users' && c && UUID.test(c)) {
      const t = await one('select id, username, is_admin, disabled from users where id = $1', [c]);
      if (!t) return bad('Utente non trovato', 404);
      const self = t.id === u.id;
      const otherAdmins = async () => (await one(
        'select count(*)::int as n from users where is_admin and not disabled and id <> $1', [t.id])).n;
      if (m === 'PATCH') {
        if (body.isAdmin !== undefined) {
          const v = !!body.isAdmin;
          if (!v && self) return bad('Non puoi toglierti da solo il ruolo di amministratore');
          if (!v && t.is_admin && !(await otherAdmins())) return bad('Deve restare almeno un amministratore');
          await q('update users set is_admin = $2 where id = $1', [c, v]);
        }
        if (body.disabled !== undefined) {
          const v = !!body.disabled;
          if (v && self) return bad('Non puoi bloccare il tuo account');
          if (v && t.is_admin && !(await otherAdmins())) return bad('Deve restare almeno un amministratore attivo');
          await q('update users set disabled = $2 where id = $1', [c, v]);
        }
        if (body.password !== undefined) {
          const np = String(body.password);
          if (np.length < 6 || np.length > 100) return bad('La password deve avere almeno 6 caratteri');
          await q('update users set password_hash = $2 where id = $1', [c, await bcrypt.hash(np, 10)]);
        }
        return json({ ok: true });
      }
      if (m === 'DELETE') {
        if (self) return bad('Non puoi eliminare il tuo account');
        if (t.is_admin && !(await otherAdmins())) return bad('Deve restare almeno un amministratore');
        const used = await one(
          `select (select count(*)::int from lists where user_id = $1) + (select count(*)::int from expenses where user_id = $1) as n`, [c]);
        if (used.n > 0) return bad('Questo utente ha creato elenchi o spese: eliminarlo cancellerebbe dati di altri. Bloccalo invece.', 409);
        await q('delete from users where id = $1', [c]);
        return json({ ok: true });
      }
    }
    return bad('Richiesta non valida', 404);
  }

  if (a === 'auth' && b === 'password' && m === 'POST') {
    const np = String(body.newPassword || '');
    if (np.length < 6 || np.length > 100) return bad('La nuova password deve avere almeno 6 caratteri');
    const row = await one('select password_hash from users where id = $1', [u.id]);
    if (!row || !(await bcrypt.compare(String(body.oldPassword || ''), row.password_hash)))
      return bad('La password attuale non è corretta');
    await q('update users set password_hash = $2 where id = $1', [u.id, await bcrypt.hash(np, 10)]);
    return json({ ok: true });
  }

  // ---------- elenchi ----------
  if (a === 'lists' && !b) {
    if (m === 'GET') {
      const lists = await q(
        `select l.id, l.name, l.user_id, l.username, l.created_at, (l.user_id = $1) as is_owner
         from lists l where l.user_id = $1 or exists
           (select 1 from list_members m where m.list_id = l.id and m.username = $2)
         order by l.created_at desc`, [u.id, u.username]);
      return json({ lists });
    }
    if (m === 'POST') {
      const name = text(body.name, 80);
      if (!name) return bad('Scrivi un nome (max 80 caratteri)');
      const list = await one(
        `with l as (insert into lists (name, user_id, username) values ($1, $2, $3) returning *),
              mm as (insert into list_members (list_id, username, weight) select id, $3, 1 from l)
         select id, name, user_id, username, created_at, true as is_owner from l`,
        [name, u.id, u.username]);
      return json({ list });
    }
  }

  if (a === 'lists' && b) {
    const list = await visibleList(b, u);
    if (!list) return bad('Elenco non trovato', 404);
    const owner = list.is_owner;

    if (!c) {
      if (m === 'GET') {
        const [expenses, members, payments, groups] = await Promise.all([
          q(`select ${EXP_COLS} from expenses where list_id = $1 order by spent_on desc, created_at desc`, [b]),
          q(`select m.username, m.weight::float8 as weight, m.group_id, (u.id is not null) as registered
             from list_members m left join users u on u.username = m.username
             where m.list_id = $1 order by m.username`, [b]),
          q(`select id, from_user, to_user, amount::float8 as amount, created_by, created_at
             from payments where list_id = $1 order by created_at desc`, [b]),
          q(`select id, name, weight::float8 as weight from list_groups where list_id = $1 order by name`, [b]),
        ]);
        return json({ list, expenses, members, payments, groups });
      }
      if (!owner) return bad('Solo chi ha creato l\'elenco può farlo', 403);
      if (m === 'PATCH') {
        const name = text(body.name, 80);
        if (!name) return bad('Scrivi un nome (max 80 caratteri)');
        await q('update lists set name = $2 where id = $1', [b, name]);
        return json({ ok: true });
      }
      if (m === 'DELETE') { await q('delete from lists where id = $1', [b]); return json({ ok: true }); }
    }

    if (c === 'expenses' && m === 'POST') {
      const description = text(body.description, 120);
      const amount = money(body.amount);
      const payer = String(body.paidBy || u.username).toLowerCase();
      const spent = DATE.test(body.spentOn || '') ? body.spentOn : null;
      if (!description) return bad('Scrivi cosa hai comprato');
      if (!amount) return bad('Importo non valido');
      if (!(await isMember(b, payer))) return bad('Chi ha pagato deve essere tra i partecipanti');
      const sw = await sharedWith(b, body.sharedWith ?? null);
      if (sw.error) return bad(sw.error);
      const e = await one(
        `insert into expenses (list_id, user_id, username, description, amount, spent_on, shared_with)
         values ($1, $2, $3, $4, $5, coalesce($6::date, current_date), $7) returning id`,
        [b, u.id, payer, description, amount, spent, sw.value]);
      return json({ id: e.id });
    }

    if (c === 'groups' && m === 'POST') {
      if (!owner) return bad('Solo chi ha creato l\'elenco può gestire i gruppi', 403);
      const name = text(body.name, 40);
      const w = money(body.weight ?? 1);
      if (!name) return bad('Scrivi un nome per il gruppo (max 40 caratteri)');
      if (!w || w > 9999) return bad('Peso non valido');
      const g = await one(`insert into list_groups (list_id, name, weight) values ($1, $2, $3)
                           on conflict (list_id, name) do nothing returning id`, [b, name, w]);
      if (!g) return bad('Esiste già un gruppo con questo nome');
      return json({ id: g.id });
    }

    if (c === 'members' && path[3] === 'group' && m === 'PUT') {
      if (!owner) return bad('Solo chi ha creato l\'elenco può gestire i gruppi', 403);
      const name = String(body.username || '').toLowerCase();
      const gid = body.groupId || null;
      if (gid && !(UUID.test(gid) && await one('select 1 from list_groups where id=$1 and list_id=$2', [gid, b])))
        return bad('Gruppo non trovato');
      const r = await q('update list_members set group_id = $3 where list_id = $1 and username = $2 returning 1', [b, name, gid]);
      if (!r.length) return bad('Partecipante non trovato');
      return json({ ok: true });
    }

    if (c === 'members') {
      if (!owner) return bad('Solo chi ha creato l\'elenco può gestire i partecipanti', 403);
      const name = String(body.username || req.nextUrl.searchParams.get('username') || '').trim().toLowerCase();
      if (!USER.test(name)) return bad('Nome utente non valido');
      if (m === 'PUT') {
        const w = money(body.weight);
        if (!w || w > 9999) return bad('Quota non valida');
        await q(`insert into list_members (list_id, username, weight) values ($1, $2, $3)
                 on conflict (list_id, username) do update set weight = excluded.weight`, [b, name, w]);
        const reg = await one('select 1 from users where username = $1', [name]);
        return json({ ok: true, warning: reg ? null :
          `"${name}" non è ancora registrato: conta nelle quote e, se si registrerà con questo nome, vedrà l'elenco.` });
      }
      if (m === 'DELETE') {
        if (name === list.username) return bad('Il creatore non può essere rimosso');
        await q('delete from list_members where list_id = $1 and username = $2', [b, name]);
        return json({ ok: true });
      }
    }

    if (c === 'payments' && m === 'POST') {
      const from = String(body.from || '').toLowerCase(), to = String(body.to || '').toLowerCase();
      const amount = money(body.amount);
      if (!amount) return bad('Importo non valido');
      if (from === to || !(await isParty(b, from)) || !(await isParty(b, to)))
        return bad('Scegli due partecipanti diversi');
      await q(`insert into payments (list_id, from_user, to_user, amount, created_by)
               values ($1, $2, $3, $4, $5)`, [b, from, to, amount, u.username]);
      return json({ ok: true });
    }
  }

  // ---------- singolo gruppo ----------
  if (a === 'groups' && b && UUID.test(b)) {
    const g = await one('select * from list_groups where id = $1', [b]);
    const list = g && await visibleList(g.list_id, u);
    if (!list) return bad('Gruppo non trovato', 404);
    if (!list.is_owner) return bad('Solo chi ha creato l\'elenco può gestire i gruppi', 403);
    if (m === 'DELETE') {
      await q(`delete from payments where list_id = $1 and (from_user = $2 or to_user = $2)`, [g.list_id, '@' + b]);
      await q('delete from list_groups where id = $1', [b]);
      return json({ ok: true });
    }
    if (m === 'PATCH') {
      const name = body.name === undefined ? g.name : text(body.name, 40);
      const w = body.weight === undefined ? Number(g.weight) : money(body.weight);
      if (!name) return bad('Nome del gruppo non valido');
      if (!w || w > 9999) return bad('Peso non valido');
      try { await q('update list_groups set name = $2, weight = $3 where id = $1', [b, name, w]); }
      catch { return bad('Esiste già un gruppo con questo nome'); }
      return json({ ok: true });
    }
  }

  // ---------- singola spesa / rimborso ----------
  if ((a === 'expenses' || a === 'payments') && b && UUID.test(b)) {
    const tbl = a === 'expenses' ? 'expenses' : 'payments';
    const row = await one(`select * from ${tbl} where id = $1`, [b]);
    const list = row && await visibleList(row.list_id, u);
    if (!list) return bad('Non trovato', 404);
    const mine = a === 'expenses'
      ? row.user_id === u.id || row.username === u.username
      : row.created_by === u.username || row.from_user === u.username || row.to_user === u.username;
    if (!mine && !list.is_owner) return bad('Non puoi modificare questa voce', 403);

    if (m === 'DELETE') { await q(`delete from ${tbl} where id = $1`, [b]); return json({ ok: true }); }
    if (m === 'PATCH' && a === 'expenses') {
      const description = text(body.description, 120);
      const amount = money(body.amount);
      const spent = DATE.test(body.spentOn || '') ? body.spentOn : null;
      const payer = String(body.paidBy || row.username).toLowerCase();
      if (!description || !amount) return bad('Descrizione o importo non validi');
      if (payer !== row.username && !(await isMember(row.list_id, payer)))
        return bad('Chi ha pagato deve essere tra i partecipanti');
      const sw = await sharedWith(row.list_id, body.sharedWith);
      if (sw.error) return bad(sw.error);
      await q(`update expenses set description = $2, amount = $3, username = $4,
               spent_on = coalesce($5::date, spent_on),
               shared_with = case when $6 then shared_with else $7::text[] end where id = $1`,
        [b, description, amount, payer, spent, !!sw.keep, sw.keep ? null : sw.value]);
      return json({ ok: true });
    }
  }

  return bad('Richiesta non valida', 404);
}

async function run(req, { params }) {
  try {
    return await handle(req, params.path || []);
  } catch (e) {
    console.error(e);
    return bad('Errore del server, riprova', 500);
  }
}
export { run as GET, run as POST, run as PUT, run as PATCH, run as DELETE };
