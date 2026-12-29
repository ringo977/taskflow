# CLAUDE.md — TaskFlow

Guida per chi lavora su questo repository con Claude Code. In caso di conflitto con `README.md` o
`DEVELOPMENT.md` valgono il codice e questo file: quei due documenti sono in parte superati
(vedi "Stato attuale").

## Scopo

Web app di project management per il MiMic Lab (Politecnico di Milano), multi-organizzazione e
bilingue IT/EN. Oltre alle funzioni in stile Asana (task, board, lista, calendario, timeline,
regole, form) copre la gestione di progetti di ricerca e grant: workpackage, milestone, deliverable,
partner, budget e periodi di rendicontazione, timesheet, supervisione.

- Produzione: https://ringo977.github.io/taskflow/ (GitHub Pages, base path `/taskflow/`)
- Repository **pubblico**: tutto ciò che viene committato è visibile a chiunque.

## Architettura

SPA React 18 + Vite 6, JavaScript (niente TypeScript), react-router-dom 7, Zod 4, Recharts, jsPDF,
PWA con vite-plugin-pwa. Backend interamente Supabase: Postgres con RLS, Auth con TOTP, Storage,
Realtime. Non c'è un server applicativo. Alias di import: `@` → `src/`.

```
src/
  App.jsx          orchestratore: bootstrap, provider, layout
  layout/          AuthGate, Sidebar, MobileNav, MainContent (sceglie la vista), ModalLayer
  hooks/           logica applicativa (stato, azioni, regole, realtime)
  lib/db/          accesso ai dati Supabase, un modulo per dominio
  context/         toast, undo, inbox, utenti dell'organizzazione, azioni
  pages/           schermate intere e TaskPanel (dettaglio task)
  views/           viste di progetto, budget (budgetMath), timesheet (sheetMath, globalMath)
  supervision/     deliverable, controlli ricorrenti, scadenze
  components/      componenti condivisi, widget, editor delle regole
  utils/           funzioni pure: permessi, filtri, routing, selettori, export
  i18n/            it.js ed en.js
supabase/
  migrations/      001–068, numerazione continua; vincoli in INVARIANTS.md
  functions/       calendar-feed (feed iCal)
e2e/               Playwright; selettori in fixtures/sel.js
```

Flussi da conoscere:

- **Stato**: nessun Redux/Zustand. `useAppBootstrap` carica sessione e dati, `useAppActions` compone
  le azioni di dominio e le collega a `useRuleEngine`.
- **Scritture**: aggiornamento ottimistico, poi persistenza; se fallisce si ripristina lo stato e si
  mostra un toast. Il DB è la fonte di verità, `localStorage` (chiavi `tf_*`) è solo cache.
- **Forma dei dati**: `lib/db/adapters.js` converte le righe DB in oggetti client, `lib/db/schemas.js`
  valida le scritture. Un campo nuovo va aggiunto in entrambi.
- **Routing**: `/:nav/:pid/:view/:taskId` sincronizzato con lo stato in `useUIState`. Le viste si
  chiamano `board`, `lista`, `timeline`, `calendario`, `overview`, `dashboard`, `workpackages`,
  `settings`, `supervision`.
- **Cambio progetto**: `selProj` mantiene la vista corrente passando da un progetto all'altro; torna
  alla board solo arrivando da un'altra sezione o dalle impostazioni. È voluto e coperto da test.
- **Permessi**: ruoli di organizzazione (admin, manager, member, guest) e di progetto (owner, editor,
  viewer), risolti in `utils/permissions.js`. La sicurezza vera è nella RLS: i controlli UI non bastano.
- **Regole**: le azioni delle regole usano le funzioni non avvolte, per evitare cicli.

## Comandi

CI usa Node 20. Serve `.env.local` con `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (modello in
`.env.example`): senza, l'app si ferma all'avvio.

```bash
npm ci                    # dipendenze dal lockfile
npm run dev               # http://localhost:5173/taskflow/ — usa il Supabase di .env.local
npm run build             # dist/
npm run test              # unit test (Vitest)
npx vitest run <file>     # un solo file
npx eslint src            # lint del codice
npm run migration:lint    # numerazione e vincoli delle migrazioni
npm run bundle-size       # dopo la build: confronto con bundle-budget.json
node scripts/check-budget.mjs       # calcoli del budget       ┐
node scripts/check-timesheets.mjs   # timesheet, bilanci, Excel │ non sono in CI:
node scripts/check-workspace.mjs    # visibilità, inbox, gruppi ┘ lanciarli a mano
```

- `npm run lint` esclude gli artefatti generati (`dist/`, `coverage/`, `playwright-report/`). Gli errori
  attesi sono 0; i warning su `src` sono noti.
- E2E: `npm run e2e:smoke` non richiede login; `npm run e2e:auth` accede al **Supabase reale** con le
  credenziali di `.env.e2e`. Lanciarli solo su richiesta.
- Gli E2E con login non pubblicano artefatti: tracce, report e screenshot contengono credenziali, token
  e dati reali, e il repository è pubblico. Per il debug rieseguirli in locale, dove la traccia dei test
  (non del login) resta in `test-results/`, ignorata da git.
- `e2e/supervision.spec.js` non rientra in nessun progetto di `playwright.config.js`: oggi non gira.

## Rilascio

1. Branch `release/x.y` (o `feat/…`, `fix/…`) e PR verso `main`.
2. CI (`ci.yml`): audit, migration lint, lint, test, coverage, build, bundle size, E2E smoke; E2E auth
   se `E2E_ENABLED=true`.
3. Le migrazioni non vengono applicate da nessun workflow: vanno eseguite a parte su Supabase, prima
   di pubblicare codice che le richiede.
4. **Ogni push su `main` pubblica in produzione** (`deploy.yml`). Il deploy attende solo il job
   `validate`, non gli E2E.
5. Tag `vX.Y` sul merge commit.

La versione mostrata agli utenti è scritta a mano in `src/layout/Sidebar.jsx`.

### Alias locali

Definiti in `.git/config` sul Mac di Marco: non sono versionati e in un nuovo clone vanno ricreati.

- `git tf-inizia X.Y`: con albero pulito, aggiorna `main` in fast-forward e crea `release/X.Y`.
  Non fa push.
- `git tf-pubblica`: da `release/X.Y`, con tutte le modifiche in stage e la versione aggiornata in
  `Sidebar.jsx`, esegue i controlli, crea il commit, fa push del solo ramo release e apre la pagina
  della PR.

Nessuno dei due fa push su `main`. `tf-pubblica` rende però pubblico il ramo: Claude lo esegue solo
su richiesta di Marco. Il merge della PR pubblica in produzione e richiede un via esplicito e
separato: il via a `tf-pubblica` non vale come via al merge.

### Keepalive

`keepalive.yml` committa su `main` ogni 3 giorni (`chore: keepalive ping [skip ci]`): fare
`git pull --ff-only` prima di iniziare. Un commit con `[skip ci]` non avvia né CI né deploy.

## Convenzioni

- Prettier: niente punto e virgola, apici singoli, virgole finali, 100 colonne. Parte del codice
  recente non è formattata: non riformattare file interi dentro modifiche funzionali.
- Testi dell'interfaccia in italiano e inglese; le chiavi di `it.js` ed `en.js` restano allineate.
- Colori, spaziature e font dai token CSS di `src/index.css`, compatibili con il tema scuro.
- Log con `logger('Modulo')` da `utils/logger.js`; nessun `catch` silenzioso.
- Accesso ai dati da `lib/db/`; le scritture rilevanti passano dall'audit (`lib/db/audit.js`). Alcune
  viste della 2.25 (budget, timesheet, revisione staff, timeline) e alcuni hook e context chiamano
  `supabase` direttamente: non estendere questo schema al codice nuovo.
- Test accanto al file (`x.test.js`). Hook nuovi o modificati richiedono un test con `renderHook`.
- E2E: selettori `data-testid` centralizzati in `e2e/fixtures/sel.js`, niente attese a tempo fisso.
- Migrazioni solo in avanti: nuovo file `NNN_nome.sql` con il numero successivo; i vincoli di ordine
  vanno in `INVARIANTS.md` e in `scripts/migration-lint.js`.
- Funzioni `SECURITY DEFINER`: controllano chi chiama, fissano `search_path` e revocano `EXECUTE` a
  `public` e `anon` (Supabase lo concede da solo a ogni funzione nuova).
- Commit in stile convenzionale (`fix(pwa): …`), di norma in italiano.
- Dimensione dei file: oltre 300 righe segnalarlo nella PR, oltre 500 motivarlo, oltre 700 evitare.
  Regole complete in `docs/CONSOLIDATION.md`.

## Stato attuale (29 dicembre 2026)

- `main` contiene la **2.25** (PR #6, tag `v2.25`, 23 dicembre 2026), pubblicata con CI verde: budget,
  timesheet individuali e globali, revisione ore dello staff, Gantt interattivo, supervisione,
  migrazioni 051–065.
- 823 unit test in 39 file, tutti verdi; coverage dei file misurati circa 80%.
- `package.json` riporta ancora `0.5.4`: non è la versione del prodotto.
- `README.md` e `DEVELOPMENT.md` non descrivono la 2.25 (migrazioni, router, numero di test) e
  parlano di valori Supabase predefiniti che non esistono più.
- Migrazioni 066, 067 e 068 (permessi sui membri e sulle funzioni `SECURITY DEFINER`) applicate in
  produzione il 29/12/2026.
- Le nuove registrazioni sono chiuse in Supabase dal 29/12/2026. Prima di riaprirle servono la
  variante B (iscrizione solo con approvazione di un admin, tramite `org_join_requests`: nuova
  migrazione 069) e la schermata "in attesa di approvazione" nell'app.
- Il ramo `fix/sicurezza-ci-demo-membri` va pubblicato con una sola PR. Finché non è su `main`, non
  rilanciare la CI su `main`: il workflow precedente pubblica artefatti con credenziali e token.
- Difetti noti, non corretti:
  - in People, "Projects" mostra i progetti con task assegnati, non le appartenenze (`MemberCard.jsx`,
    `PeopleView.jsx`, anche nel filtro per progetto);
  - nei progetti semplici non si gestiscono i membri: il pannello è solo in Overview, che lì è
    nascosta. Per ora: passare ad avanzato, aggiungere i membri, tornare a semplice.
- Le funzioni AI sono state rimosse; `VITE_AI_PROXY_URL` resta solo come nome storico per l'invio email.
- La password di test è nella cronologia pubblica di git dal 20/03/2026. La cronologia non viene
  riscritta: gli account che la usavano sono stati eliminati o hanno cambiato password il 29/12/2026.

## Da non fare

- Non fare push o merge su `main` senza il via esplicito di Marco: equivale a pubblicare.
- Non toccare il Supabase remoto (migrazioni, SQL, deploy di funzioni, script su account e TOTP) senza
  richiesta esplicita.
- Non aprire, copiare o committare `.env.local`, `.env.e2e`, `passwords/` ed `e2e/.auth/`.
- Non scrivere credenziali, nemmeno di test, in codice, documentazione o commit. Nel frontend va solo
  la anon key, mai la `service_role`.
- Non reintrodurre dati dimostrativi scritti dal client: anche `npm run dev` e gli E2E usano il
  Supabase reale. Un'organizzazione senza progetti resta vuota.
- Non modificare o rinumerare migrazioni esistenti, e non indebolire la RLS per far funzionare la UI.
- Non aggiornare `bundle-budget.json` solo per far passare la CI: prima capire la crescita.
- Non aggiungere dipendenze senza verificarne il peso sul bundle.
- Non cancellare o unire i branch `backup/*` senza conferma.
