# MIZ VISUEL — Dossiers (v1.5.1)

Module pour créer les dossiers MIZ VISUEL dans le navigateur, sans installation.

- **Lien** : https://miz-visuel.github.io/MIZ-VIZUEL/dossiers/
- **Dossier design** (16:9) : rendus plein écran, cadrage, titres, logo prestataire, export PDF.
- **Dossier technique** (A3 paysage, couleur ou noir et blanc) : import MVR (ID, fixtures, modes, univers / adresses DMX, accroche), plans, patch DMX, synoptique, liste du matériel, export PDF.

Les projets, images et logos de prestataires sont gardés dans le navigateur de chaque personne (IndexedDB) : chaque collaborateur a ses propres projets.

Fichiers : `index.html` (accueil), `design.html`, `technique.html`, `common.js`, `style.css`, `img/` (logos), `lib/` (jsPDF 2.5.1, JSZip 3.10.1).

## Plans automatiques (v1.5.1)
Depuis le MVR (positions des machines et ponts) + un DXF facultatif (salle, scène, blocs de machines) : vue de dessus avec ID et univers.adresse, vue de face avec hauteurs, une page par pont. Couleur et symbole par modèle, repris dans la légende. Le DWG doit être exporté en DXF.

## SYNO & RACK (v1.5.1)
Glisser les PDF exportés par les apps SYNO et RACK : le module garde le schéma réseau + le tableau appareils / IP / câbles (1 page), et pour chaque rack non vide la face avant, la face arrière et la liste de montage (2 racks par page). Couvertures, vues de côté, rapport VLAN et racks vides sont ignorés.

## Structure (v1.5.1)
Les éléments de structure du MVR (Truss : Prolyte H30V, H40V…) sont lus avec leur modèle et leur longueur (fichier GDTF de la structure, sinon le nom : « 3m », « L300 »…). Ils sont dessinés à leur place sur la vue de dessus et la vue de face, et listés dans le matériel avec la longueur par élément et le métrage total.

## Tri des calques (v1.5.1)
DXF et MVR : bouton « Choisir les calques… » pour activer ou désactiver chaque calque. Par défaut : lumière, scène, structure, accroches et salle cochés ; son, vidéo, mobilier, cotations, textes… décochés. Les points d'accroche (Support du MVR : moteurs, palans) sont dessinés sur la vue de dessus et comptés dans le matériel.

## Formes réelles et gros fichiers (v1.5.x)
- MVR : les modèles 3D (3DS) des structures et objets de scène sont lus ; leur emprise est dessinée en vue de dessus et de face. Les structures Vectorworks (« H30V-L300 », « H30V-C003 »…) donnent modèle et longueur.
- DXF : lecture en flux (testé avec un fichier de 287 Mo) ; les volumes 3D sont réduits à leur contour ; les blocs des machines donnent leur forme.
- Écran de chargement avec progression pour MVR, DXF, PDF SYNO / RACK et l'ouverture d'un projet.
- Calques par défaut : L- / T- / Z- / M-LIGHT gardés ; S- / R- / V- / A- / SFX / cotes / crash / mesures décochés.
- v1.6.0 : les projecteurs sont dessinés avec leur vraie forme, depuis les blocs 3D du DXF (maillage vu de dessus, orienté comme dans le MVR), à la couleur de leur modèle.
- v1.7.0 : plus de vues automatiques (plans = tes captures ou PDF). Légende et structure lues dans le MVR et modifiables à la main (+ lignes perso). Légende (modèle + mode) à glisser sur n'importe quelle page et à déplacer. Interface simplifiée. PDF acceptés pour les plans.

### v1.8.0
- Plus de plan automatique : chaque capture importée crée une page, glisser une capture sur n’importe quelle page, déplacer, agrandir par le coin, Suppr pour retirer, « + Page vide », « Supprimer » une page plan.

### v1.9.0 / 1.9.1
- Écran d’import au départ (captures, MVR, SYNO, RACK, couverture), bouton « Importer » pour y revenir.
- Structure : plus de métrage total.
- 1.9.2 : séparateur orange et espace plus large entre deux tableaux d’une même page.
- 1.10.0 : capture de légende (image Capture) utilisée à la place de la légende courte, redimensionnable par le coin.
- 1.12.0 : 3 légendes (machines, structure, câblage). Capture de légende découpée en icônes couleur à glisser. Légende figée quand on la pose. Sélection + Suppr / « Supprimer la légende ».
- 1.12.1 : ajouter / retirer des lignes dans chaque légende (même depuis capture ou MVR), « ↺ MVR », bloc Recap machines retiré.
- 1.13.0 : Recap machines dans le dossier design (capture → icônes, lignes à la main, glisser / déplacer / agrandir / Suppr).
- 1.13.3 : légendes : le nombre entre parenthèses de la capture est retiré.
- 1.14.0 : champ Version dans le dossier design (couverture, pied de page, nom du PDF), version affichée dans la liste des projets.
- 1.15.0 : Importer / Exporter un projet (.miz) depuis « Mes projets ».
