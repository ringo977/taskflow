# TaskFlow 2.1 · Anteprima
Da 2.0 con migrazioni 051 e 052 già applicate, chiudi la vecchia app e usa solo INSTALLA-053.sql in Supabase SQL Editor. Su un database fermo alla 050 esegui prima INSTALLA-051-052.sql. La 053 sposta i riferimenti di tipo team dalla colonna partner_id a team_id sui task, mantenendo gli ID. Aggiorna i client prima di riprendere le modifiche.

Estrai in una cartella nuova, copia .env.local, esegui npm ci e npm run dev. Controlla il titolo «Assegnate a me» e il collegamento Administration nella barra laterale.
- Assegnate a me comprende i task su cui sei assegnatario.
- Delegate da me comprende i task creati da te con almeno un altro assegnatario.
- Create da me comprende tutte le attività di cui risulti autore, anche assegnate a te stesso. Le attività senza autore storico non vengono attribuite.
- Tutte le attività è la vista amministratore dell’organizzazione.
- Team apre direttamente le attività visibili di quel gruppo, senza filtro personale. Selezionare un team nel menu delle viste personali combina invece i due filtri.
- Nel dettaglio delle attività, Team e Partner sono due campi distinti. La rubrica sottostante è comune. I team non sono gruppi di autorizzazione e non assegnano automaticamente i task a ogni membro.
- Le attività senza progetto sono condivise con l'organizzazione.

Verifiche locali con node scripts/check-workspace.mjs, npm test e npm run build.
