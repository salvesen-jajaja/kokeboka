# Kokeboka

Søkbar kokebok med egne oppskrifter, oversikt over hva som finnes hjemme, og handleliste sortert etter avdeling i butikken.

**Åpne appen:** https://salvesen-jajaja.github.io/kokeboka/

## Legg den på hjemskjermen
- **iPhone:** åpne lenken i Safari → Del → «Legg til på Hjem-skjerm».
- **Android:** åpne i Chrome → ⋮ → «Installer app».
- **Mac:** Safari → Arkiv → «Legg til i Dock», eller Chrome → «Installer Kokeboka».

## Lagring og synk
All data ligger i dette repoet. Appen leser og skriver filene direkte gjennom GitHub, så det du endrer på telefonen dukker opp på Mac-en (og hos Claude) og omvendt.

For å kunne lagre trenger hver enhet en egen tilgangsnøkkel. Trykk **Synk** øverst i appen og følg stegene der. Nøkkelen skal kun ha tilgang til dette repoet (Contents: Read and write) og lagres bare på enheten.

| Fil | Innhold |
|---|---|
| `data/recipes.json` | Oppskriftene, nøkkel = id |
| `data/pantry.json` | Hjemme (`have`, `custom`) |
| `data/handleliste.json` | Handlelisten (`items`) |
| `images/` | Bilder |

Se `CLAUDE.md` for hvordan data skal redigeres.
