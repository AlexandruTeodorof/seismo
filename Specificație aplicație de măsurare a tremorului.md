# Specificație: aplicație de măsurare a tremorului

Dec 5, 2026

## Scop

Construim o aplicație personală care măsoară tremorul degetelor din camera telefonului sau a PC-ului și din accelerometru. Ea produce date obiective (frecvență, amplitudine, regularitate, postură) pe care pacientul le duce la neurolog. Nu pune diagnostic și nu înlocuiește EMG-ul de suprafață cu accelerometrie făcut în clinică.

**Cum folosești documentul cu Claude Code**

1. Exportă documentul ca Markdown și salvează-l în rădăcina unui folder nou ca `SPEC.md`.
2. Rulează `git init`, apoi pornește `claude` în acel folder.
3. Primul mesaj: „Citește SPEC.md. Propune structura proiectului pentru Etapa 1, apoi implementeaz-o cu teste. Nu trece la etapa următoare fără să întrebi.”
4. După prima etapă, cere-i lui Claude să rezume deciziile durabile într-un `CLAUDE.md` (stack, comenzi de build și test, convenții).

Prototipul web existent („Jurnal de tremor”) urmărește un singur punct prin template matching pe un video încărcat și citește CSV-uri de accelerometru din phyphox. Aplicația nouă îl înlocuiește cu urmărire live a mâinii.

## Context clinic

Diagnosticul de etapă (august 2026) este **sindrom hiperkinetic brahial distal drept (tremor distonic)**. Aplicația trebuie să urmărească în timp exact elementele pe care s-a sprijinit diagnosticul și diagnosticul diferențial.

**Istoric și examen**

- Debut subacut, gradual, cu mișcări predominant tremorigene la degetele III–V ale mâinii drepte; ulterior platou evolutiv.
- Tremor neregulat ("jerky"), predominant postural, cu tendință de flexie în articulațiile metacarpofalangiene (MCF) ale degetelor afectate.
- „Încleștare” intermitentă a degetelor pe mouse; accentuare în anumite poziții.
- Conform aparținătorilor, manifestările persistă în somn (neobișnuit pentru distonie; de documentat).
- Examen neurologic: fără deficit motor, normotonie, fără bradikinezie, coordonare și sensibilitate normale, reflexe normale.

**Investigații**

- ENG (august 2026): fără afectare de fibre groase senzitive sau motorii.
- IRM cerebral și cervical (august 2026): fără leziuni relevante, conform medicului.
- Analize: funcție hepatică și electroliți normali; limfocite și creatinină ușor crescute.

**Diagnostic diferențial notat de medic**

| Ipoteză | De ce a fost considerată puțin probabilă |
| --- | --- |
| Tremor fiziologic accentuat | Asimetrie și postură în flexie |
| Tremor esențial | Nu e bilateral, evoluție scurtă |
| Parkinsonian / neurodegenerativ | Fără bradikinezie sau rigiditate |
| Tremor periferic | Fără atrofii sau deficit motor |
| Tremor funcțional | Fără variabilitate sau entrainment |
| Mioclonus cortical, SCA12, alte cauze genetice | Discutate, mai puțin probabile |

**Simptome apărute ulterior**

- Amorțeala inelarului și a degetului mic în timpul exercițiilor ulnar glides (palma departe de față, mișcări de apropiere și depărtare de cap): sugerează un nerv ulnar iritabil la întindere.
- Perioadă de burnout și stres, posibil factor agravant.

**Plan medical**: dozare TSH, ceruloplasmină, cupru seric, feritină, alfafetoproteină; reevaluare cu IRM oficial; probă cu doză mică de levodopa, apoi, la nevoie, trihexifenidil, clonazepam sau toxină botulinică în flexorii superficiali ai degetelor. Aplicația trebuie să poată compara sesiunile **înainte și după** fiecare tratament.

## Ce măsoară aplicația

Fiecare metrică răspunde unei întrebări din diagnosticul diferențial. Toate se calculează pe degetele III, IV și V separat, iar degetul II servește drept control.

| Metrică | Unitate | Ce arată pentru medic |
| --- | --- | --- |
| Frecvența dominantă | Hz | Tipul tremorului; distonicul e de obicei 4–7 Hz și variabil |
| Amplitudinea | % din lungimea mâinii, grade, mm | Severitatea și efectul tratamentului |
| Regularitatea (puterea în ±1 Hz de vârf, entropie spectrală) | %, 0–1 | Tremor regulat față de mișcări neregulate |
| Variabilitatea frecvenței pe ferestre de 4 s | ±Hz | Variabilitatea e criteriu pentru tremorul funcțional |
| Evenimente bruște (jerks) pe minut | /min | Separă tremorul de mioclonii |
| Unghiul mediu de flexie MCF și deriva lui | grade | Postura distonică în flexie, „încleștarea” |
| Coerența între degete | 0–1 | Dacă degetele III–V se mișcă împreună sau independent |
| Asimetria dreapta–stânga | raport | Asimetria a exclus tremorul esențial; mâna stângă e control |
| Frecvența în testul de entrainment | Hz | Dacă tremorul se sincronizează cu ritmul bătut de cealaltă mână |
| Activitate în repaus sau somn (doar accelerometru) | evenimente/oră | Verifică persistența în somn raportată |

Pe lângă metrici, fiecare sesiune notează condiția (repaus, postură, mouse, acțiune, după ulnar glides), mâna, factorii zilei (cafea, nicotină, somn, stres, medicație) și simptomele senzitive, de exemplu amorțeală pe inelar și degetul mic.

## Arhitectură și stack

Aplicația e un PWA local-first, în TypeScript. Rulează în browser pe PC și pe telefon, iar datele nu pleacă de pe dispozitiv. Analiza de validare se face separat, în Python.

| Componentă | Alegere | Motiv |
| --- | --- | --- |
| Front-end | Vite + TypeScript + Svelte sau React | Rapid, ușor de instalat ca PWA |
| Urmărirea mâinii | MediaPipe Tasks Vision, Hand Landmarker (21 de puncte, coordonate 3D) | Rulează local în browser, pe GPU |
| Captură | `getUserMedia` la 60 fps dacă se poate; `requestVideoFrameCallback` pentru timpi exacți | Peste 60 fps vede frecvențe până la 30 Hz |
| Accelerometru | `DeviceMotionEvent` (pe iOS cere permisiune), plus import CSV din phyphox | Eșantionare mai mare decât video |
| Procesare | Web Worker, fără să blocheze UI-ul | Analiza nu încetinește captura |
| Stocare | IndexedDB (Dexie): sesiuni, semnale brute, metrici | Totul rămâne local |
| Export | JSON și CSV brute, raport PDF pentru medic | De dus la consultație |
| Grafice | uPlot sau Observable Plot | Ușoare, rapide pe serii lungi |
| Analiză offline | `analysis/` cu Python: numpy, scipy, pandas, Jupyter | Validează algoritmii pe aceleași date |
| Teste | Vitest pe semnale sintetice; pytest în `analysis/` | Algoritmii se verifică pe valori cunoscute |

Structura de pornire:

```
app/            PWA (src/capture, src/tracking, src/dsp, src/storage, src/report, src/ui)
analysis/       notebook-uri și scripturi Python de validare
fixtures/       semnale sintetice și înregistrări anonime de test
SPEC.md         acest document
CLAUDE.md       deciziile și comenzile proiectului
```

Fluxul de date merge într-o singură direcție: captură → puncte ale mâinii cu timp → semnale per deget → filtrare → metrici → sesiune salvată → raport.

## Procesarea semnalului

Semnalele se normalizează la mărimea mâinii, ca sesiunile să fie comparabile oricare ar fi distanța față de cameră. Pașii merg în ordine:

1. **Puncte**: din Hand Landmarker se folosesc încheietura (0), MCF-urile (5, 9, 13, 17) și vârfurile (8, 12, 16, 20), fiecare cu timpul cadrului.
2. **Normalizare**: împarte la distanța încheietură–MCF III (landmark 0–9) și scade mișcarea încheieturii, ca să rămână doar mișcarea degetelor.
3. **Semnale per deget**: unghiul de flexie MCF (între vectorii încheietură→MCF și MCF→PIP) și deplasarea vârfului pe axa principală (PCA).
4. **Reeșantionare** la rată uniformă, prin interpolare liniară; cadrele pierdute se marchează, nu se inventează. Peste 10% cadre lipsă înseamnă sesiune nevalidă.
5. **Filtrare**: bandă 2–20 Hz (Butterworth ordin 4, zero-fază) pentru tremor; trece-jos sub 1 Hz separat, pentru postura lentă și deriva în flexie.
6. **Spectru**: Welch (ferestre Hann de 4 s, suprapunere 50%), apoi frecvența de vârf, lățimea la jumătate de putere, puterea în ±1 Hz și entropia spectrală.
7. **Variabilitate**: frecvența de vârf pe ferestre de 4 s, cu pas de 1 s; abaterea standard și coeficientul de variație.
8. **Jerks**: vârfuri de viteză peste mediană + 5×MAD, cu durată sub 150 ms; numărate pe minut.
9. **Coerență**: coerența spectrală între perechile de degete la frecvența de vârf.
10. **Calitate**: încrederea medie a detecției, procentul de cadre valide, lumina; sub prag, sesiunea se marchează ca nesigură.

Regularitatea se calculează astfel:

```latex
R = \frac{\sum_{|f - f_p| \le 1\,\mathrm{Hz}} P(f)}{\sum_{2 \le f \le 20\,\mathrm{Hz}} P(f)}
```

Pragurile de interpretare (regulat, moderat, neregulat) sunt orientative și se pot ajusta. Aplicația arată numere și tendințe, fără etichete de diagnostic.

## Protocoale, date și raport

O sesiune standard durează aproximativ 5 minute și are aceiași pași de fiecare dată. Aplicația ghidează pașii cu numărătoare inversă și instrucțiuni pe ecran.

| Pas | Durată | Poziție |
| --- | --- | --- |
| Repaus | 30 s | Mâna sprijinită pe masă, relaxată |
| Postură | 30 s | Brațele întinse înainte, palmele în jos, degetele depărtate |
| Postură laterală | 30 s | Coatele îndoite, mâinile în fața pieptului |
| Mouse | 60 s | Mâna pe mouse, sarcină standard de click și deplasare pe ecran |
| Acțiune | 30 s | Atingeri deget–nas sau prindere repetată |
| Entrainment | 30 s | Mâna stângă bate un ritm de 3 Hz cu metronomul, mâna dreaptă în postură |
| Mâna stângă, postură | 30 s | Control pentru asimetrie |

Protocoale opționale: după ulnar glides (cu întrebarea „a apărut amorțeala? pe ce degete?”), înainte și la 60–90 min după o doză de medicament, și înregistrare de noapte cu accelerometru, dacă există un senzor sau un smartwatch care exportă date brute.

**Model de date (IndexedDB)**

- `Session`: id, dată și oră locală, protocol, pași, versiunea algoritmului, dispozitiv, fps real.
- `Step`: id sesiune, tip, mână, durată, scor de calitate, puncte brute comprimate (Float32Array), metrici per deget.
- `Context`: cafea (ore de la ultima), nicotină, ore de somn, stres 0–10, medicație și doza, simptome senzitive (degete, durată), note libere.

Versiunea algoritmului se salvează în fiecare sesiune, ca datele vechi să poată fi recalculate după o schimbare.

**Raport pentru medic (PDF, o pagină)**

- Tabel cu ultimele sesiuni: frecvență, amplitudine, regularitate, variabilitate, jerks/min, flexie MCF, pe condiție.
- Grafic al tendinței în timp, cu marcaje pentru începerea sau oprirea tratamentelor.
- Comparație dreapta–stânga și repaus–postură–mouse.
- Rezultatul testului de entrainment și notele despre simptomele senzitive.
- Mențiunea că măsurătorile sunt orientative, făcute cu o aplicație personală, nevalidată clinic.

Raportul nu conține date de identificare. Pacientul le completează pe hârtie, dacă vrea.

## Etape, validare și limite

Dezvoltarea merge în cinci etape. Fiecare se încheie cu teste care trec și cu o demonstrație pe o înregistrare reală.

1. **Nucleu DSP**: modulul `dsp` (filtre, Welch, metrici) și generator de semnale sintetice: sinus 5 Hz, sinus cu frecvență variabilă, zgomot, sinus cu jerks injectați. Testele verifică frecvența în ±0,1 Hz și numărul de jerks.
2. **Urmărire din video**: Hand Landmarker pe fișier video și pe camera live, overlay cu punctele, export de puncte brute. Se verifică fps-ul real și cadrele pierdute.
3. **Sesiuni ghidate**: protocolul standard, formularul de context, stocare IndexedDB, istoric.
4. **Accelerometru**: `DeviceMotion` live și import CSV phyphox, aliniat în timp cu videoul când ambele rulează deodată.
5. **Raport și tendințe**: graficele în timp, marcajele de tratament, PDF-ul pentru medic.

**Validare**

- Semnale sintetice cu valori cunoscute, în testele automate.
- Video și accelerometru înregistrate simultan: frecvențele trebuie să coincidă la ±0,3 Hz.
- Test–retest: aceeași condiție de 3 ori în aceeași zi; variația metricilor se raportează.
- Aceleași date recalculate în Python (`analysis/`), ca verificare independentă a codului TypeScript.
- Dacă medicul face EMG de suprafață cu accelerometrie, se compară cu o sesiune din aceeași zi.

**Limite și reguli**

- Nu e dispozitiv medical. Interfața nu afișează diagnostice, doar măsurători și tendințe.
- Camera la 30 fps vede doar până la 15 Hz, iar estimarea punctelor adaugă zgomot de ordinul pixelilor. Amplitudinile mici trebuie confirmate cu accelerometrul.
- Telefonul prins pe mână îi adaugă greutate și poate reduce tremorul; se compară doar sesiuni făcute la fel.
- Aplicația nu poate separa sigur tremorul de mioclonii sau de spasmele distonice; le semnalează doar ca evenimente.
- Datele rămân local: fără cont, fără server, fără telemetrie. Exportul e manual.
- Testele și fixture-urile din repo nu conțin date de identificare; înregistrările reale rămân în afara git-ului (`.gitignore`).
