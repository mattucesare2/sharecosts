# Sharecosts v2

Dividi le spese di gruppo: elenchi condivisi, quote (pesi), rimborsi, riepilogo PDF.

**Stack:** Next.js 14 (Vercel) + Postgres su **Neon** (piano gratuito). Il login è gestito dall'app
(password cifrate con bcrypt, sessione in cookie firmato).

## Variabili d'ambiente
| Nome | Cosa |
|---|---|
| `DATABASE_URL` | stringa di connessione Neon (pooled) |
| `AUTH_SECRET` | stringa casuale di almeno 32 caratteri |

## Database
Lo schema è in `schema.sql` (tabelle `users`, `lists`, `list_members`, `expenses`, `payments`).

## Novità v2.5
- Tocca il numero di versione per vedere lo storico delle novità (lib/changelog.js)

## Novità v2.4
- "💵 Registra un pagamento": contanti, bonifici o acconti di qualsiasi importo tra persone o gruppi
- In "Chi deve a chi" il pulsante "Parte" registra un pagamento parziale

## Novità v2.3
- "Per chi è?": ogni spesa parte con tutti spuntati, si toglie chi non ne usufruisce (i pesi contano tra chi resta)
- Interfaccia più guidata: pulsante grande "Aggiungi una spesa", "X deve dare Y a Z", conferme a comparsa, primi passi per gli elenchi nuovi

## Novità v2.2
- Gestione utenti (pagina "Utenti", solo per amministratori): crea utenti, reimposta password, blocca/sblocca, scegli chi è admin
- Deve restare sempre almeno un amministratore attivo; un admin non può togliersi il ruolo da solo

## Novità v2.1
- Gruppi con peso (es. famiglie): il gruppo paga come un'unica unità, qualunque sia il numero di persone
- Nuova grafica: barra in basso sul telefono, avatar, riquadro con il tuo saldo, spese raggruppate per giorno, ricerca

## Novità v2
- Database su Neon al posto di Supabase (niente più pausa dopo 7 giorni)
- "Pagato da": si può registrare una spesa pagata da un altro partecipante
- Data della spesa modificabile
- Rimborsi: tasto "✓ Pagato" su "Chi deve a chi", con storico annullabile
- Rinomina ed elimina elenco (solo creatore)
- Partecipanti senza account (es. bambini) segnalati come tali
- Cambio password
- Aggiornamento automatico ogni 5 secondi
- Installabile sul telefono (Aggiungi a schermata Home)
