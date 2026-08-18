# Specifiche Tecniche (SDD) — Applicazione Gestione Listino, Vendite, Magazzino e Costi (Progetto ONG, Malawi)

Questo documento traduce in progettazione tecnica quanto raccolto nel Documento dei Requisiti e negli Scenari BDD: definisce i dati che il sistema deve gestire, le interfacce (API) con cui i moduli comunicano, le regole di funzionamento e i criteri con cui si potrà verificare che il sistema sia stato costruito correttamente. Serve come base per chi dovrà sviluppare e testare l'applicazione. Tutte le assunzioni di design proposte in fase di stesura sono state successivamente validate dal cliente (vedi sezione 8).

---

## 1. Modelli dati

Di seguito le tabelle dei dati (entità) che il sistema deve gestire, con il tipo di ciascun campo, se è obbligatorio e note utili a chi implementerà il database.

**Utente**

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| username | Testo | Sì | Univoco, usato per il login (RF-22) |
| password_hash | Testo | Sì | Mai restituito dalle API; salvato con hash sicuro, mai in chiaro |
| ruolo | Enumerazione: CEO, Amministratore, Responsabile finanziario, Responsabile produzione, Supervisor Italia | Sì | Determina i permessi (RF-23) |
| attivo | Sì/No | Sì | Default Sì; disattivazione anziché cancellazione fisica |
| data_creazione | Data e ora | Sì | Per audit |

**Prodotto (a listino)**

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| nome | Testo | Sì | Univoco, es. "Scamorza", "Aged Cheese" (RF-01) |
| unita_misura | Enumerazione: kg, pezzo | Sì | Fissata alla creazione, usata in listino, vendite e magazzino (RF-08, RF-18) |
| attivo | Sì/No | Sì | Disattivazione logica invece di cancellazione |

**Prezzo di Listino** *(combinazione prodotto + tipologia cliente, RF-02)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| prodotto_id | Riferimento a Prodotto | Sì | — |
| tipologia_cliente | Enumerazione: Wholesale/B2B, Retail/B2C | Sì | Coppia (prodotto_id, tipologia_cliente) univoca |
| prezzo | Numero decimale (2 cifre) | Sì | In MWK, valore > 0 (RF-01) |
| ultima_modifica | Data e ora | Sì | — |
| modificato_da | Riferimento a Utente | Sì | Solo CEO o Amministratore possono scrivere (RF-01) |

**Cliente B2B** *(RF-13; i clienti B2C non generano un record, vedi RF-14)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| nome | Testo | Sì | Non salvabile vuoto |
| indirizzo | Testo | Sì | — |
| referente_nome | Testo | Sì | — |
| referente_email | Testo (formato email) | Sì | Validazione formato email standard (RF-13, confermato) |
| referente_telefono | Testo | Sì | — |

**Vendita** *(RF-04, RF-06, RF-09, RF-10)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria / numero transazione |
| cliente_id | Riferimento a Cliente B2B | Condizionale | Nullo se tipo_cliente = Retail/B2C |
| tipo_cliente | Enumerazione: Wholesale/B2B, Retail/B2C | Sì | (RF-09) |
| data_vendita | Data | Sì | Salvata in formato standard, visualizzata gg/mm/aaaa (RF-10) |
| sconto_totale_tipo | Enumerazione: Percentuale, Importo fisso | No (default: Percentuale) | Determina come interpretare sconto_totale_valore (RF-06, confermato: entrambi i formati supportati) |
| sconto_totale_valore | Numero decimale (2 cifre) | No (default 0) | Se tipo=Percentuale: 0-100; se tipo=Importo fisso: 0 ≤ valore ≤ somma delle righe già scontate |
| totale_netto | Numero decimale (2 cifre) | Sì | Calcolato automaticamente (RF-07) |
| utente_id | Riferimento a Utente | Sì | Chi ha registrato la vendita |
| creato_il | Data e ora | Sì | — |
| max_righe | Vincolo tecnico | — | Limite di dimensionamento: 50 righe per vendita (assunzione confermata) |

**Riga di Vendita** *(RF-04, RF-05, RF-08)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| vendita_id | Riferimento a Vendita | Sì | — |
| prodotto_id | Riferimento a Prodotto | Sì | — |
| quantita | Numero (intero se "pezzo", fino a 3 decimali se "kg") | Sì | Coerente con unità di misura del prodotto (RF-08, confermato) |
| prezzo_unitario_applicato | Numero decimale (2 cifre) | Sì | Copiato dal Prezzo di Listino al momento della vendita: è lo storico prezzi richiesto da RF-03, immutabile dopo il salvataggio |
| sconto_riga_tipo | Enumerazione: Percentuale, Importo fisso | No (default: Percentuale) | (RF-05, confermato: entrambi i formati supportati) |
| sconto_riga_valore | Numero decimale (2 cifre) | No (default 0) | Se tipo=Percentuale: 0-100; se tipo=Importo fisso: 0 ≤ valore ≤ totale riga lordo (prezzo × quantità) |
| totale_riga | Numero decimale (2 cifre) | Sì | Calcolato automaticamente |

**Giacenza di Magazzino** *(RF-15, RF-16, RF-17, RF-18 — solo prodotti finiti, nessuno storico)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| prodotto_id | Riferimento a Prodotto | Sì | Chiave primaria (1 riga per prodotto) |
| giacenza_corrente | Numero (stessa precisione della quantità) | Sì | Aggiornata da vendite e carichi (RF-16, RF-17); nessun meccanismo di locking distribuito richiesto, dato il basso volume di transazioni/utenti (confermato) |
| unita_misura | Enumerazione: kg, pezzo | Sì | Deve coincidere con quella del Prodotto (RF-18) |
| ultimo_aggiornamento | Data e ora | Sì | — |

**Movimento di Magazzino** *(registro tecnico interno dei carichi/scarichi, a supporto di RF-16/RF-17; non è lo "storico giacenze" escluso da RF-15)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| prodotto_id | Riferimento a Prodotto | Sì | — |
| tipo | Enumerazione: Carico da produzione, Scarico da vendita | Sì | — |
| quantita | Numero | Sì | Sempre positiva; il segno è dato dal campo "tipo" |
| riferimento_vendita_id | Riferimento a Vendita | Condizionale | Valorizzato solo per gli scarichi da vendita |
| data | Data e ora | Sì | — |
| utente_id | Riferimento a Utente | Sì | — |

**Spesa** *(RF-19, RF-20)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| tipo | Enumerazione: Spesa generale, Stipendio | Sì | — |
| descrizione | Testo | Condizionale | Obbligatorio se tipo = Spesa generale |
| dipendente_nome | Testo | Condizionale | Obbligatorio se tipo = Stipendio |
| periodo_riferimento | Testo (mese/anno) | Condizionale | Obbligatorio se tipo = Stipendio, cadenza mensile |
| importo | Numero decimale (2 cifre) | Sì | In MWK, valore > 0 |
| data | Data | Sì | — |
| categoria_id | Riferimento a Categoria di Spesa | Sì | (RF-20) |
| utente_id | Riferimento a Utente | Sì | Chi l'ha registrata (Responsabile finanziario) |

**Categoria di Spesa** *(RF-20)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| nome | Testo | Sì | Univoco. Set iniziale: Materie prime, Imballaggi, Stipendi, Utenze, Manutenzione, Altro |
| attiva | Sì/No | Sì | Solo l'Amministratore può aggiungere/rimuovere categorie |

**Voce di Log Azioni (Audit Log)** *(RF-24)*

| Campo | Tipo | Obbligatorio | Note |
|---|---|---|---|
| id | Identificativo univoco | Sì | Chiave primaria |
| utente_id | Riferimento a Utente | Sì | Chi ha eseguito l'azione |
| tipo_azione | Enumerazione: Creazione/Modifica prezzo, Registrazione vendita, Carico magazzino, Registrazione spesa, Gestione utenti | Sì | — |
| entita_riferimento | Testo | Sì | Es. "Vendita #123" |
| timestamp | Data e ora | Sì | — |
| *(nessun campo valore precedente/nuovo valore)* | — | — | Escluso volutamente, come confermato in RF-24 |
| *(retention)* | Regola automatica | — | Le voci più vecchie di 90 giorni (3 mesi) vengono **eliminate automaticamente** dal sistema (confermato dal cliente) |

---

## 2. Contratti / Interfacce (API)

Ogni funzione dell'applicazione è esposta come un servizio (endpoint) richiamabile dal browser. Per leggibilità, ogni gruppo di endpoint è diviso in due tabelle: la prima descrive cosa riceve e cosa restituisce, la seconda le condizioni di utilizzo.

### 2.1 Autenticazione e Utenti (RF-22, RF-23)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/auth/login | POST | username, password | Token di sessione, ruolo utente |
| /api/auth/logout | POST | Token di sessione | Conferma disconnessione |
| /api/users | GET | Token di sessione (Amministratore) | Elenco utenti e ruoli |
| /api/users | POST | Token, dati nuovo utente (username, password, ruolo) | Utente creato |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/auth/login | Utente esistente e attivo | Sessione valida creata; credenziali errate o campi vuoti → accesso negato (RF-22) |
| /api/auth/logout | Sessione attiva | Sessione invalidata |
| /api/users (GET/POST) | Ruolo = Amministratore | Solo l'Amministratore gestisce utenti e ruoli (RF-23) |

### 2.2 Listino Prezzi (RF-01, RF-02)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/products | GET | Token di sessione | Elenco prodotti con prezzi per tipologia cliente |
| /api/products | POST | Token (CEO/Amministratore), nome, unità di misura | Prodotto creato |
| /api/products/{id}/prices | PUT | Token (CEO/Amministratore), tipologia_cliente, prezzo | Prezzo aggiornato |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/products (GET) | Sessione valida (qualsiasi ruolo) | Restituisce sempre i prezzi correnti per entrambe le tipologie cliente, se presenti |
| /api/products (POST) | Ruolo = CEO o Amministratore | Prodotto disponibile in listino con unità di misura fissata |
| /api/products/{id}/prices (PUT) | Ruolo = CEO o Amministratore; valore numerico ≥ 0 con 2 decimali | Prezzo aggiornato immediatamente visibile a tutti i ruoli; le vendite già registrate non cambiano (RF-03) |

### 2.3 Vendite (RF-04–RF-12)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/sales | POST | Token, cliente_id o "Retail", data, righe [prodotto, quantità, sconto_riga_tipo, sconto_riga_valore], sconto_totale_tipo, sconto_totale_valore | Vendita registrata con totale calcolato, oppure errore con elenco campi mancanti |
| /api/sales | GET | Token, filtri opzionali (data, cliente) | Elenco vendite |
| /api/sales/{id} | GET | Token | Dettaglio vendita con righe e prezzi storicizzati |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/sales (POST) | Ruolo = Responsabile produzione (o CEO/Amministratore); almeno 1 riga prodotto (max 50); cliente o "Retail" indicato; data valida; prezzo di listino esistente per prodotto+tipologia cliente; quantità ≤ giacenza disponibile per ogni riga; sconti (percentuale o importo fisso) entro i limiti ammessi | Vendita e righe salvate; magazzino scaricato automaticamente (RF-16); voce di log creata (RF-24); in caso di violazione di una qualsiasi pre-condizione, l'intera operazione è rifiutata (nessun salvataggio parziale) |
| /api/sales, /api/sales/{id} (GET) | Sessione valida | Prezzo restituito è sempre quello storicizzato sulla riga, non l'attuale prezzo di listino |

### 2.4 Anagrafica Clienti (RF-13, RF-14)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/customers | GET | Token | Elenco clienti B2B |
| /api/customers | POST | Token, nome, indirizzo, referente (nome, email, telefono) | Cliente creato |
| /api/customers/{id} | PUT | Token, campi da aggiornare | Cliente aggiornato |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/customers (POST/PUT) | Nome cliente non vuoto; email referente in formato valido | Cliente selezionabile nelle vendite; email non valida → salvataggio rifiutato (RF-13) |

*Nota: le vendite B2C non richiedono alcuna chiamata a questo endpoint: si usa direttamente il valore "Retail" nel campo tipo_cliente della vendita (RF-14).*

### 2.5 Magazzino (RF-15–RF-18)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/stock | GET | Token | Giacenza corrente per prodotto, con unità di misura |
| /api/stock/loads | POST | Token, prodotto_id, quantità | Giacenza incrementata |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/stock (GET) | Sessione valida | Mostra solo il valore corrente, nessuno storico (RF-15) |
| /api/stock/loads (POST) | Ruolo = Responsabile produzione; prodotto e quantità indicati; unità di misura coerente con quella di listino | Giacenza aggiornata; unità incoerente o campo mancante → operazione rifiutata (RF-17, RF-18) |

### 2.6 Costi/Spese (RF-19, RF-20)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/expenses | POST | Token (Responsabile finanziario), tipo, importo, data, categoria, (descrizione o dipendente+periodo) | Spesa registrata |
| /api/expenses | GET | Token | Elenco spese |
| /api/expense-categories | GET | Token | Elenco categorie attive |
| /api/expense-categories | POST | Token (Amministratore), nome categoria | Categoria aggiunta |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/expenses (POST) | Ruolo = Responsabile finanziario; importo e categoria presenti; campi specifici per tipo spesa completi | Spesa salvata e inclusa nel calcolo del margine (RF-21); dati incompleti → salvataggio bloccato |
| /api/expense-categories (POST) | Ruolo = Amministratore | Nuova categoria selezionabile per le spese future |

### 2.7 Statistiche (RF-21)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/stats/summary | GET | Token (CEO, Responsabile finanziario, Amministratore, Supervisor Italia) | Totale vendite, totale costi, margine/utile in MWK |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/stats/summary (GET) | Ruolo abilitato: CEO, Responsabile finanziario, Amministratore, Supervisor Italia (Responsabile produzione escluso — confermato) | Margine = vendite − costi registrati nel sistema (inclusi stipendi e spese indirette); ruolo non abilitato → accesso negato |

### 2.8 Registro Azioni / Audit Log (RF-24)

| Endpoint | Metodo | Input | Output |
|---|---|---|---|
| /api/audit-log | GET | Token (solo Amministratore), filtri opzionali (data, utente) | Elenco voci di log (utente, azione, data/ora) |

| Endpoint | Pre-condizione | Post-condizione |
|---|---|---|
| /api/audit-log (GET) | Ruolo = Amministratore | Qualsiasi altro ruolo (incluso CEO e Supervisor Italia) → accesso negato; voci più vecchie di 90 giorni non incluse (eliminate automaticamente — confermato) |

---

## 3. Pre e post-condizioni

Regole di funzionamento chiave, in linguaggio semplice ma vincolante per lo sviluppo:

- **Apertura di una vendita:** una vendita esiste solo se ha almeno una riga prodotto (fino a un massimo di 50 righe), un cliente (B2B selezionato oppure "Retail"), una data valida in formato gg/mm/aaaa, e per ogni riga un prezzo di listino esistente per la combinazione prodotto + tipologia cliente. Se una qualsiasi di queste condizioni non è soddisfatta, l'intera vendita viene rifiutata in blocco (nessun salvataggio parziale), e il sistema indica tutti i campi mancanti insieme, non solo il primo trovato.
- **Verifica di giacenza:** per ogni riga vendita, la quantità richiesta deve essere minore o uguale alla giacenza corrente del prodotto al momento della conferma. Il caso limite "quantità richiesta = giacenza disponibile" è ammesso (giacenza risultante = 0); un solo kg/pezzo in più blocca l'intera vendita. Dato il basso volume di transazioni e utenti contemporanei previsto dal progetto, non è necessario alcun meccanismo di locking distribuito: è sufficiente una verifica sincrona nell'ambito della stessa transazione di database (confermato dal cliente).
- **Calcolo sconti in cascata (percentuale o importo fisso):** ogni sconto (di riga e di totale) può essere espresso come **percentuale (0-100%)** oppure come **importo fisso in MWK** (confermato dal cliente). Lo sconto di riga si applica per primo su ciascuna riga (percentuale sul totale della riga, oppure importo fisso sottratto dal totale della riga); lo sconto di totale si applica poi sulla somma delle righe già scontate (percentuale su tale somma, oppure importo fisso sottratto da essa). In entrambi i casi, nessun totale (di riga o complessivo) può risultare negativo: un importo fisso superiore al totale disponibile, così come una percentuale fuori intervallo, viene rifiutato.
- **Storicizzazione del prezzo:** il prezzo applicato a ogni riga vendita viene copiato dal listino al momento della conferma e non cambia più, anche se il prezzo di listino viene modificato successivamente. Questo valore, sommato nel tempo, costituisce lo storico prezzi richiesto senza bisogno di una schermata dedicata.
- **Scarico/carico di magazzino:** ogni vendita confermata scarica automaticamente la giacenza dei prodotti coinvolti; ogni carico da produzione la incrementa. L'unità di misura di ogni movimento deve sempre coincidere con quella fissata per il prodotto a listino; in caso contrario il movimento è rifiutato. Le quantità "a pezzo" devono essere numeri interi; le quantità "a kg" ammettono fino a 3 cifre decimali (confermato).
- **Gestione permessi (RBAC):** ogni operazione di scrittura passa da un controllo di ruolo prima di essere eseguita. Sintesi dei permessi:

| Ruolo | Listino | Vendite/Magazzino | Spese | Statistiche | Log Azioni | Utenti |
|---|---|---|---|---|---|---|
| CEO | Modifica e consulta | Consulta | Consulta | Consulta | No | No |
| Amministratore di sistema | Modifica e consulta | Consulta | Consulta | Consulta | Sì (unico ruolo) | Gestisce |
| Responsabile finanziario | Solo consulta | Consulta | Registra | Consulta | No | No |
| Responsabile produzione | Solo consulta | Registra | No | No | No | No |
| Supervisor Italia | Solo consulta | Solo consulta | Solo consulta | Consulta | No | No |

- **Recupero dati da sistemi esterni:** non risultano integrazioni con sistemi esterni nei requisiti; tutti i dati (listino, vendite, magazzino, costi, anagrafica, utenti, log) risiedono nell'archivio dati persistente interno all'applicazione.
- **Persistenza e affidabilità:** ogni operazione di scrittura (vendita, carico, spesa, modifica prezzo) è trattata come atomica: viene salvata per intero oppure non salvata affatto (transazione singola a livello di database), per evitare dati parziali in caso di interruzione di rete durante il salvataggio (confermato).
- **Audit log:** ogni creazione/modifica su listino, vendite, magazzino e spese genera una voce di log con utente, tipo azione e data/ora (mai il valore precedente/nuovo); le voci più vecchie di 90 giorni (3 mesi) vengono **eliminate automaticamente** (confermato dal cliente).
- **Messaggistica di blocco:** in tutti i casi di blocco operazione (giacenza insufficiente, dati mancanti, sconto non valido, unità di misura incoerente) il sistema mostra all'utente un messaggio chiaro che ne spiega il motivo (confermato).
- **Prestazioni su connessioni lente:** ogni operazione utente principale richiede una sola interazione end-to-end client-server; come riferimento di design è adottata una soglia di caricamento iniziale ≤ 3 secondi su connessione 3G simulata (confermato).

---

## 4. Criteri di accettazione misurabili

| ID Requisito | Criterio verificabile |
|---|---|
| RF-01 | Il 100% dei tentativi di modifica prezzo da ruoli diversi da CEO/Amministratore restituisce un rifiuto esplicito; ogni prezzo salvato ha esattamente 2 cifre decimali in MWK |
| RF-02 | Ogni prodotto supporta 2 prezzi indipendenti (Wholesale/B2B, Retail/B2C); il prezzo selezionato in vendita corrisponde al tipo_cliente nel 100% dei casi testati |
| RF-03 | Il campo prezzo storicizzato sulla riga vendita resta invariato nel 100% dei casi anche dopo una successiva modifica del prezzo di listino |
| RF-04 | Una vendita accetta da 1 a 50 righe prodotto sotto un solo id transazione; il tentativo di conferma con 0 righe è rifiutato nel 100% dei test |
| RF-05 | Sconto di riga accettato sia come percentuale (0-100%) sia come importo fisso (0 ≤ valore ≤ totale riga lordo); ogni combinazione che porterebbe il totale riga sotto zero è rifiutata nel 100% dei casi, indipendentemente dal tipo di sconto usato |
| RF-06 | Lo sconto totale (percentuale o importo fisso) è sempre calcolato sull'importo già scontato riga per riga, con scostamento massimo di 0,01 MWK per arrotondamento; ogni valore che porterebbe il totale sotto zero è rifiutato nel 100% dei casi |
| RF-07 | Il ricavo finale coincide, con 2 cifre decimali, con la formula generalizzata: Σ(applica_sconto_riga(prezzo × quantità)) poi applica_sconto_totale(...), verificato su almeno 4 combinazioni (percentuale/percentuale, percentuale/fisso, fisso/percentuale, fisso/fisso) |
| RF-08 | Quantità "pezzo" sempre intera (0 valori decimali accettati); quantità "kg" fino a 3 cifre decimali; ogni valore incoerente rifiutato nel 100% dei casi |
| RF-09 | Il 100% delle vendite salvate ha cliente_id valorizzato oppure tipo_cliente = Retail/B2C; nessuna vendita è salvabile senza uno dei due |
| RF-10 | Date non calendariali (es. 31/02) sono rifiutate nel 100% dei test; le date valide sono visualizzate in formato gg/mm/aaaa |
| RF-11 | Il 100% dei tentativi con quantità > giacenza disponibile è bloccato; la giacenza resta invariata nel 100% dei blocchi; il caso limite (quantità = giacenza) è accettato con giacenza risultante 0 |
| RF-12 | Il 100% delle vendite con almeno un campo obbligatorio mancante (prodotto, quantità, cliente, data) o senza prezzo di listino per la tipologia cliente è bloccato, con elenco di tutti i campi mancanti riportato in un'unica risposta |
| RF-13 | Salvataggio cliente B2B rifiutato nel 100% dei casi se il nome è vuoto o l'email del referente non rispetta un formato email valido |
| RF-14 | Una vendita Retail/B2C richiede 0 campi cliente aggiuntivi rispetto alla selezione della voce generica |
| RF-15 | La giacenza mostrata riflette l'ultima transazione confermata entro un ritardo massimo di 1 secondo; nessuno storico di giacenza è esposto |
| RF-16 | Per il 100% delle vendite confermate vale l'uguaglianza: giacenza_prima − quantità_venduta = giacenza_dopo |
| RF-17 | Per il 100% dei carichi confermati vale: giacenza_prima + quantità_caricata = giacenza_dopo; quantità decimali fino a 3 cifre supportate |
| RF-18 | Il 100% dei tentativi di carico o vendita con unità di misura diversa da quella di listino del prodotto è rifiutato |
| RF-19 | Il 100% delle spese generali incomplete (manca descrizione, importo, data o categoria) è bloccato; gli stipendi richiedono solo nome dipendente, importo e periodo mensile |
| RF-20 | Il 100% delle spese salvate ha una categoria valorizzata tra quelle attive; solo l'Amministratore può aggiungere/rimuovere le 6 categorie iniziali o successive |
| RF-21 | Margine = vendite totali − costi totali (inclusi stipendi e spese indirette), ricalcolato ad ogni richiesta con dati aggiornati, espresso con 2 cifre decimali; accesso consentito nel 100% dei test per CEO, Responsabile finanziario, Amministratore, Supervisor Italia; negato nel 100% dei test per Responsabile produzione |
| RF-22 | Il 100% delle richieste API (eccetto login) richiede un token di sessione valido; credenziali errate o campi vuoti restituiscono un rifiuto di accesso nel 100% dei casi |
| RF-23 | La matrice dei permessi per i 5 ruoli produce l'esito atteso (consentito/negato) nel 100% degli almeno 8 casi di test derivati dagli scenari BDD |
| RF-24 | Ogni creazione/modifica su listino, vendite, magazzino e spese genera esattamente 1 voce di log; l'accesso al log è negato nel 100% dei tentativi da ruoli diversi da Amministratore; le voci più vecchie di 90 giorni risultano eliminate automaticamente nel 100% dei controlli effettuati, senza traccia residua |
| RF-25 | 0 perdite di dati confermati rilevate in test di interruzione di rete simulata durante il salvataggio; ogni operazione risulta atomica (tutto o niente) |
| NFR (formato dati) | Il 100% degli importi mostrati in interfaccia è espresso in MWK con 2 cifre decimali; il 100% delle date è mostrato in formato gg/mm/aaaa; il 100% dei testi di interfaccia è in inglese (EN-US) |
| NFR (connettività/leggerezza) | Ogni operazione utente (es. registrazione vendita) richiede una sola interazione end-to-end client-server; caricamento iniziale ≤ 3 secondi su connessione 3G simulata |

---

## 5. Matrice di tracciabilità

| ID Requisito | Sezione SDD che lo copre | Coperto (Sì/No) | Note |
|---|---|---|---|
| RF-01 | Modelli dati (Prezzo di Listino) — API 2.2 — Pre/post cond. — Criteri acc. | Sì | — |
| RF-02 | Modelli dati (Prezzo di Listino) — API 2.2 — Pre/post cond. — Criteri acc. | Sì | — |
| RF-03 | Modelli dati (Riga di Vendita) — Pre/post cond. — Criteri acc. | Sì | Nessun endpoint di consultazione dedicato, come da requisito |
| RF-04 | Modelli dati (Vendita/Riga) — API 2.3 — Pre/post cond. — Criteri acc. | Sì | Limite di 50 righe confermato |
| RF-05 | Modelli dati (Riga di Vendita) — API 2.3 — Pre/post cond. — Criteri acc. | Sì | Percentuale e importo fisso, confermato |
| RF-06 | Modelli dati (Vendita) — API 2.3 — Pre/post cond. — Criteri acc. | Sì | Percentuale e importo fisso, confermato |
| RF-07 | Modelli dati (Vendita/Riga) — Pre/post cond. — Criteri acc. | Sì | — |
| RF-08 | Modelli dati (Prodotto/Riga) — Pre/post cond. — Criteri acc. | Sì | Regola intero/decimale confermata |
| RF-09 | Modelli dati (Vendita) — API 2.3 — Criteri acc. | Sì | — |
| RF-10 | Modelli dati (Vendita) — Criteri acc. | Sì | — |
| RF-11 | Modelli dati (Giacenza) — API 2.3 — Pre/post cond. — Criteri acc. | Sì | — |
| RF-12 | API 2.3 — Pre/post cond. — Criteri acc. | Sì | — |
| RF-13 | Modelli dati (Cliente B2B) — API 2.4 — Criteri acc. | Sì | Validazione email confermata |
| RF-14 | API 2.4 (nota) — Criteri acc. | Sì | — |
| RF-15 | Modelli dati (Giacenza) — API 2.5 — Criteri acc. | Sì | — |
| RF-16 | Modelli dati (Movimento Magazzino) — Pre/post cond. — Criteri acc. | Sì | — |
| RF-17 | Modelli dati (Movimento Magazzino) — API 2.5 — Criteri acc. | Sì | — |
| RF-18 | Pre/post cond. — API 2.5 — Criteri acc. | Sì | — |
| RF-19 | Modelli dati (Spesa) — API 2.6 — Criteri acc. | Sì | — |
| RF-20 | Modelli dati (Categoria di Spesa) — API 2.6 — Criteri acc. | Sì | — |
| RF-21 | API 2.7 — Pre/post cond. — Criteri acc. | Sì | Ruoli abilitati confermati |
| RF-22 | Modelli dati (Utente) — API 2.1 — Criteri acc. | Sì | — |
| RF-23 | Modelli dati (Utente) — Pre/post cond. (tabella RBAC) — API 2.1 — Criteri acc. | Sì | — |
| RF-24 | Modelli dati (Log Azioni) — API 2.8 — Pre/post cond. — Criteri acc. | Sì | Retention ed eliminazione automatica confermate |
| RF-25 | Pre/post cond. — Criteri acc. | Sì | Atomicità a livello di transazione applicativa confermata; tecnologia DB resta scelta implementativa aperta |
| NFR (tipo app web, no offline) | Pre/post cond. (Recupero dati/persistenza) | Sì | — |
| NFR (lingua EN-US) | Criteri acc. | Sì | — |
| NFR (formato data/valuta) | Modelli dati — Criteri acc. | Sì | — |
| NFR (connettività limitata) | Pre/post cond. — Criteri acc. | Sì | Soglia di 3 secondi confermata come riferimento di design |
| NFR (sicurezza) | Modelli dati (Utente) — Pre/post cond. (RBAC) | Sì | — |
| NFR (usabilità) | — | No | Requisito qualitativo, non traducibile in una specifica tecnica misurabile in questa versione |

---

## 6. Esiti della revisione

- **Copertura:** tutti i 25 requisiti funzionali (RF-01 → RF-25) e la quasi totalità dei requisiti non funzionali risultano coperti da almeno una sezione della SDD (modelli dati, API, regole o criteri di accettazione), coerentemente con la copertura già rilevata negli Scenari BDD forniti come input.
- **Gap identificato:** il solo requisito "Usabilità" (interfaccia semplice per operatori con competenze di base) resta qualitativo e non è stato tradotto in una specifica tecnica misurabile, coerentemente con quanto già segnalato negli Scenari BDD stessi.
- **Aree di attenzione residue:**
  - **Meccanismo tecnico di atomicità (RF-25):** nessuna tecnologia di database specifica è stata indicata dal cliente; la scelta implementativa (es. motore relazionale con transazioni ACID) resta aperta in fase di sviluppo.
  - **Dimensionamento (limite 50 righe per vendita, soglia 3 secondi di caricamento):** adottati come riferimenti di design confermati dal cliente, non derivati da un vincolo esplicito nei requisiti originali.
- Tutte le altre aree precedentemente segnalate come aperte (retention log, formato sconti, ruoli abilitati alle statistiche, gestione della concorrenza sulla giacenza) sono state chiarite e confermate dal cliente nel corso della revisione.

---

## 7. Assunzioni e Domande aperte

**Assunzioni di design — tutte confermate dal cliente:**

1. **Confermato:** decorsi i 90 giorni (3 mesi) di conservazione del log azioni (RF-24), le voci più vecchie vengono **eliminate automaticamente**, senza archiviazione separata né intervento manuale dell'Amministratore.
2. **Confermato:** gli sconti di riga e di totale (RF-05, RF-06) sono supportati sia in **percentuale** sia come **importo fisso** in MWK.
3. **Confermato:** l'accesso alle statistiche di base (RF-21) è limitato a CEO, Responsabile finanziario, Amministratore di sistema e Supervisor Italia; il Responsabile produzione è escluso.
4. **Confermato:** non è necessaria alcuna gestione avanzata della concorrenza sulla giacenza (locking distribuito), dato il numero esiguo di transazioni e utenti coinvolti nel progetto.
5. **Confermato:** quando il sistema blocca una vendita per giacenza insufficiente (RF-11) o dati mancanti (RF-12), viene mostrato un messaggio esplicativo del motivo del blocco.
6. **Confermato:** per i prodotti venduti "a pezzo" la quantità deve essere un numero intero; per i prodotti "a kg" sono ammessi valori decimali fino a 3 cifre.
7. **Confermato:** la validazione dell'email del referente commerciale (RF-13) segue un formato email standard.
8. **Confermato:** l'atomicità del salvataggio (RF-25) è garantita a livello di singola transazione applicativa (tutto o niente); la tecnologia di database specifica resta una scelta implementativa aperta.
9. **Confermato:** il limite tecnico di 50 righe per vendita è adottato come vincolo di dimensionamento.
10. **Confermato:** la soglia di caricamento iniziale ≤ 3 secondi su connessione 3G simulata è adottata come riferimento di design per il requisito di leggerezza dell'interfaccia.

**Domande aperte per il cliente:**

Nessuna. Tutti i punti precedentemente segnalati come "da confermare" — inclusa l'eventuale copertura dei test BDD, qui integralmente considerata poiché entrambi i documenti di input (Requisiti e Scenari BDD) erano disponibili — sono stati chiariti e validati dal cliente nel corso di questa revisione. L'unico aspetto non coperto da una specifica tecnica misurabile resta il requisito qualitativo di "Usabilità", per sua natura non esprimibile in criteri quantitativi.
