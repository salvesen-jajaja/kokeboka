# Kokeboka – arbeidsregler for Claude

Appen er en statisk PWA på GitHub Pages (`index.html` + `store.js` + `sw.js`), satt opp på samme måte som `cocktailbibliotek`. Det finnes ingen server: appen skriver selv til `data/*.json` og `images/` gjennom GitHub Contents API, med en nøkkel brukeren har limt inn på hver enhet. Brukeren skriver norsk; svar på norsk.

## Før du endrer noe
- Kjør alltid `git pull` først. Appen committer direkte til `main` («App: oppdaterer …»), så repoet endrer seg mellom øktene.
- Hold commits små og push raskt, så appen ikke får konflikt.
- Be aldri brukeren om tilgangsnøkkelen og skriv den aldri inn noe sted.

## Dataformat
- `data/recipes.json`: objekt `{ "<id>": oppskrift }`. Nye id-er er kebab-case av navnet. Ikke bytt id på eksisterende oppskrifter; `passerMed` peker på dem.
  - Felter: `navn`, `kategorier` (Frokost, Brønsj, Lønsj, Middag, Snacks, Forretter, Dessert, Matpakke), `porsjoner` (hvor mange mengdene gjelder), `tid` (minutter), `metode`, `notater`, `kilde`, `tags`, `favoritt`, `naering` (`{kcal, protein, fett, karbo, fiber}` per porsjon), `gruppeTekst` (`{ "<gruppe>": instruks }`), `passerMed` (id), `bilde` (`{id, url, fokus}`).
  - `ingredienser`: `[{navn, mengde, enhet, sek, gruppe?, merknad?, valgfri?, vare?, eller?, naering?}]`. `sek` er butikkavdelingen. `vare` er navnet som brukes i Hjemme og handlelisten når det skal være et annet enn `navn`. `eller` er en liste med alternativer der ett er nok.
  - `varianter`: som i Brødmat, med egne `ingredienser`, `naering`, `bilde` og `brod`.
  - `familie` + `versjon`: egne kort for versjoner av samme rett (f.eks. «Udon»: Kjøttdeig / Kylling). Appen kobler dem og lar brukeren sveipe mellom dem.
- `data/pantry.json`: `have` (navn i små bokstaver), `custom` (`{navn, sek}`). Bare mat og drikke, aldri hygiene eller husholdning.
- `data/handleliste.json`: `items`.
- JSON skrives med `indent=1`, `ensure_ascii=False` og linjeskift på slutten.

## Nye oppskrifter
- Brukeren sender ofte tekst og bilde, og noen ganger skjermbilder av næringsinnhold fra en tracking-app. Bruk tallene derfra.
- Finn ikke på mengder, steg eller næringsinnhold uten å si tydelig hva som er anslått.
- Bruk samme ingrediensnavn som i eksisterende oppskrifter, ellers teller ikke varen som hjemme.

## Bilder («rydd i bildene»)
Bilder lagt til i appen havner som `images/app-*.jpg` uten `fokus`. Når brukeren ber om opprydding:
1. Sjekk at bildet står riktig vei.
2. Sett `fokus` (`{x0,y0,x1,y1}`, andeler fra øvre venstre hjørne) til minste rektangel rundt hele retten med tallerken, bolle eller boks (+3 % luft).
3. Store bilder kan skaleres ned til ca. 1400 px på lengste side. Fjern metadata (GPS).
4. Slett bilder ingen oppskrift peker på, men spør først.

## Utseende
- Markisen er flat: ingen 3D-effekt, skygger eller horisontale linjer. Samme stil overalt, også øverst og nederst på oppskriftskortet som deles.

## Endre appen
- `index.html` inneholder all CSS og app-logikk. `store.js` etterligner db-APIet fra Claude-artefakten appen kom fra.
- Øk `CACHE`-navnet i `sw.js` når skallet endres, så telefoner får ny versjon. Navnet må begynne med `kb-`, siden Cocktailbibliotek ligger på samme domene.
- «Hva kan jeg lage?» bruker ikke noe API. Brukeren har valgt at forslagene lages i Claude-appen: Kokeboka viser egne oppskrifter som passer, og deler bilde og ferdig tekst (`ideaPrompt`). Bildene skal aldri inn i repoet, som er offentlig.
- Test mobilvisning (375 og 320 px bredde): ingen sidelengs scrolling.
