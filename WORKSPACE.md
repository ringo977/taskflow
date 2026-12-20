# TaskFlow 2.3 · Anteprima

Parti dalla 2.2.1 con la migrazione 054 già applicata. Non occorrono nuove migrazioni o dipendenze. Applica la patch nella cartella del repository oppure estrai lo ZIP separatamente e copia .env.local. Verifica la scritta TaskFlow 2.3 in alto nella barra laterale.

## Prove della 2.3

1. Apri Anteprima collaboratore con un account amministratore e scegli una persona. Verifica le tre viste. L’anteprima usa le attività disponibili nella sessione amministrativa e controlla le appartenenze ai progetti tramite get_project_members. Resta una simulazione. Non apre l'account del collaboratore, non legge il suo archivio locale e non verifica i suoi permessi effettivi sul server. L'evento di assegnazione è quello registrato a partire dalla 054. Per controllare una nuova assegnazione ricarica prima l’app. Aggiorna accessi rilegge solo le appartenenze. Esci con il pulsante o Esc.
2. In Home seleziona un indicatore per visualizzare la lista associata. Premi di nuovo per chiuderla.
3. Apri Team nella barra laterale. Usa Nuovo team per creare un gruppo. Clicca su Administration e poi Gestisci membri per verificare la configurazione originale.
4. Su telefono apri Assegnate a me e premi + per portare il cursore sulla creazione rapida. Controlla il calendario e le colonne Kanban.
5. Esegui node scripts/check-workspace.mjs, npm test e npm run build prima di pubblicare.

# TaskFlow 2.2 · Anteprima
Aggiornamento dalla 2.1 con migrazioni fino alla 053. Conserva .env.local e non aggiungerlo a Git. Se usi la patch, applicala una sola volta dalla root del branch 2.2. Se usi lo ZIP completo estrailo separatamente e copia .env.local. In entrambi i casi esegui in Supabase SQL Editor il contenuto di supabase/migrations/054_workspace.sql prima di avviare la nuova versione. La migrazione aggiunge campi e trigger. Non cambia le policy di lettura né concede accessi ai progetti.

## Verifica
- Con le dipendenze della 2.1 esegui node scripts/check-workspace.mjs e npm run dev. Per una nuova installazione esegui prima npm ci. Verifica anche npm test e npm run build prima di pubblicare.
- Apri Administration, espandi Membri e come amministratore salva membri e responsabile. Il responsabile è un riferimento organizzativo e non riceve privilegi aggiuntivi.
- Crea due task di seguito premendo Invio. Seleziona Intero team per assegnare un solo task agli attuali membri presenti nella rubrica. Variazioni successive del gruppo non riscrivono le assegnazioni. Controlla che i destinatari abbiano già accesso al progetto.
- Nella lista usa la matita, gli avatar, scadenza e priorità. Per collegare un task indipendente scegli progetto e sezione da + Progetto. Il collegamento è unidirezionale. Le attività legate a WP si modificano dal dettaglio per rispettare i controlli specifici.
- Usa la maniglia a sinistra per riordinare nel gruppo. Il rilascio sopra una riga la precede. L’ordine è salvato nel browser per utente e organizzazione. In Kanban trascina tra colonne o cambia stato dal menu. In corso è uno stato del workspace indipendente dalle sezioni del progetto. Il completamento è condiviso. Il calendario usa la scadenza.
- Controlla l’Inbox di un altro destinatario dopo sincronizzazione o ricarica. Le nuove assegnazioni dal momento della migrazione generano avvisi in app, senza email o push. L'Inbox è locale al browser e separata per account. Non vengono recuperati i vecchi avvisi locali condivisi. Un'assegnazione rimossa prima della sincronizzazione può non essere notificata.
- Per ripristinare il frontend precedente torna al branch 2.1 dopo aver salvato le modifiche 2.2. Il cambio di branch non annulla lo schema SQL.
