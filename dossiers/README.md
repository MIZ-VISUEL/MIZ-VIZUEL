# MIZ VISUEL — Dossiers (v1.4.2)

Module pour créer les dossiers MIZ VISUEL dans le navigateur, sans installation.

- **Lien** : https://miz-visuel.github.io/MIZ-VIZUEL/dossiers/
- **Dossier design** (16:9) : rendus plein écran, cadrage, titres, logo prestataire, export PDF.
- **Dossier technique** (A3 paysage, couleur ou noir et blanc) : import MVR (ID, fixtures, modes, univers / adresses DMX, accroche), plans, patch DMX, synoptique, liste du matériel, export PDF.

Les projets, images et logos de prestataires sont gardés dans le navigateur de chaque personne (IndexedDB) : chaque collaborateur a ses propres projets.

Fichiers : `index.html` (accueil), `design.html`, `technique.html`, `common.js`, `style.css`, `img/` (logos), `lib/` (jsPDF 2.5.1, JSZip 3.10.1).

## Plans automatiques (v1.4.2)
Depuis le MVR (positions des machines et ponts) + un DXF facultatif (salle, scène, blocs de machines) : vue de dessus avec ID et univers.adresse, vue de face avec hauteurs, une page par pont. Couleur et symbole par modèle, repris dans la légende. Le DWG doit être exporté en DXF.

## SYNO & RACK (v1.4.2)
Glisser les PDF exportés par les apps SYNO et RACK : le module garde le schéma réseau + le tableau appareils / IP / câbles (1 page), et pour chaque rack non vide la face avant, la face arrière et la liste de montage (2 racks par page). Couvertures, vues de côté, rapport VLAN et racks vides sont ignorés.

## Structure (v1.4.2)
Les éléments de structure du MVR (Truss : Prolyte H30V, H40V…) sont lus avec leur modèle et leur longueur (fichier GDTF de la structure, sinon le nom : « 3m », « L300 »…). Ils sont dessinés à leur place sur la vue de dessus et la vue de face, et listés dans le matériel avec la longueur par élément et le métrage total.

## Tri des calques (v1.4.2)
DXF et MVR : bouton « Choisir les calques… » pour activer ou désactiver chaque calque. Par défaut : lumière, scène, structure, accroches et salle cochés ; son, vidéo, mobilier, cotations, textes… décochés. Les points d'accroche (Support du MVR : moteurs, palans) sont dessinés sur la vue de dessus et comptés dans le matériel.
