# MIZ VISUEL — Dossiers (v1.1.0)

Module pour créer les dossiers MIZ VISUEL dans le navigateur, sans installation.

- **Lien** : https://miz-visuel.github.io/MIZ-VIZUEL/dossiers/
- **Dossier design** (16:9) : rendus plein écran, cadrage, titres, logo prestataire, export PDF.
- **Dossier technique** (A3 paysage, couleur ou noir et blanc) : import MVR (ID, fixtures, modes, univers / adresses DMX, accroche), plans, patch DMX, synoptique, liste du matériel, export PDF.

Les projets, images et logos de prestataires sont gardés dans le navigateur de chaque personne (IndexedDB) : chaque collaborateur a ses propres projets.

Fichiers : `index.html` (accueil), `design.html`, `technique.html`, `common.js`, `style.css`, `img/` (logos), `lib/` (jsPDF 2.5.1, JSZip 3.10.1).

## Plans automatiques (v1.1.0)
Depuis le MVR (positions des machines et ponts) + un DXF facultatif (salle, scène, blocs de machines) : vue de dessus avec ID et univers.adresse, vue de face avec hauteurs, une page par pont. Couleur et symbole par modèle, repris dans la légende. Le DWG doit être exporté en DXF.
