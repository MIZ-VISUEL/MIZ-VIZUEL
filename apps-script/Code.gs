/**
 * MIZ VISUEL — serveur de l'app (Google Apps Script, lié au Google Sheet)
 * Version 1.0.3
 *
 * Le Google Sheet est la base de données. Ce script :
 *  - met le Sheet en forme aux couleurs MIZ VISUEL (menu MIZ VISUEL > Installer) ;
 *  - sert d'API à l'app iPhone (doPost) avec un code d'accès par associé ;
 *  - calcule les soldes entre LF CONSULTING, RB CONSULTING, MIZ VISUEL, Léo et Robinson ;
 *  - récupère les mouvements bancaires de Pennylane (« À classer ») ;
 *  - envoie les justificatifs de dépense dans Pennylane (factures fournisseurs).
 *
 * Les jetons Pennylane et les codes d'accès sont gardés dans les propriétés du
 * script (jamais dans le Sheet, jamais sur GitHub).
 */

const MIZ = {
  VERSION: '1.0.3',
  FUSEAU: 'Europe/Paris',
  LIGNE_ENTETE: 2,           // ligne des titres de colonnes dans chaque onglet
  PREMIERE_LIGNE: 3,         // première ligne de données
  DOSSIER_JUSTIFS: 'MIZ VISUEL — Justificatifs',
  LOGO_URL: 'https://miz-visuel.github.io/MIZ-VIZUEL/assets/logo.png',
  APP_URL: 'https://miz-visuel.github.io/MIZ-VIZUEL/',
  PENNYLANE: 'https://app.pennylane.com/api/external/v2',
  UTILISATEURS: ['Léo', 'Robinson'],
  ESSAIS_MAX: 5,             // essais de code avant blocage
  BLOCAGE_MIN: 15,           // 1er blocage, puis doublé à chaque série d'erreurs
  BLOCAGE_MAX_MIN: 1440,     // plafond : 24 h
  SESSION_JOURS: 120,
};

// Les 3 sociétés (avec une colonne de part) puis les 2 associés en perso.
const ENTITES = [
  { code: 'LF',  nom: 'LF CONSULTING',    type: 'Société', part: 'Part LF' },
  { code: 'RB',  nom: 'RB CONSULTING',    type: 'Société', part: 'Part RB' },
  { code: 'MIZ', nom: 'MIZ VISUEL',       type: 'Société', part: 'Part MIZ' },
  { code: 'LEO', nom: 'Léo (perso)',      type: 'Associé' },
  { code: 'ROB', nom: 'Robinson (perso)', type: 'Associé' },
];
const SOCIETES = ENTITES.filter(e => e.type === 'Société');

const TYPES = ['Dépense', 'Recette', 'Remboursement'];

const COULEURS = {
  noir: '#000000', surface: '#0D0D0D', surface2: '#141414', trait: '#232323',
  texte1: '#D9D4CB', texte2: '#8C877F', texte3: '#55524D',
  ambre: '#D98A1E', ok: '#3A7D4F', vert: '#4FA868', alerte: '#E0402E', bleu: '#3F8FD2',
};
const POLICE = 'Archivo';
const POLICE_CHIFFRES = 'JetBrains Mono';
const FORMAT_EURO = '#,##0.00 "€";-#,##0.00 "€";"—"';

// ---------------------------------------------------------------- onglets
const ONGLETS = {
  SYNTHESE: 'Synthèse',
  OPERATIONS: 'Opérations',
  BANQUE: 'À classer',
  CLES: 'Clés de partage',
  CATEGORIES: 'Catégories',
  ENTITES: 'Entités',
};

const COLS_OPS = [
  { t: 'ID', l: 120 }, { t: 'Date', l: 95 }, { t: 'Type', l: 120 },
  { t: 'Libellé', l: 230 }, { t: 'Fournisseur / client', l: 170 }, { t: 'Catégorie', l: 170 },
  { t: 'Montant TTC', l: 110 }, { t: 'TVA', l: 90 }, { t: 'Montant HT', l: 110 },
  { t: 'Payé / encaissé par', l: 160 }, { t: 'Remboursé à', l: 150 },
  { t: 'Part LF', l: 75 }, { t: 'Part RB', l: 75 }, { t: 'Part MIZ', l: 75 },
  { t: 'Clé de partage', l: 150 }, { t: 'Justificatif', l: 110 },
  { t: 'Pennylane : société', l: 150 }, { t: 'Pennylane : statut', l: 140 }, { t: 'Pennylane : réf.', l: 160 },
  { t: 'Note', l: 220 }, { t: 'Saisi par', l: 90 }, { t: 'Saisi le', l: 130 },
  { t: 'Source', l: 80 }, { t: 'Réf. banque', l: 140 },
];
// index (0) des colonnes, par nom court
const C = {};
['id', 'date', 'type', 'libelle', 'tiers', 'categorie', 'ttc', 'tva', 'ht', 'payePar', 'vers',
 'partLF', 'partRB', 'partMIZ', 'cle', 'justif', 'plSociete', 'plStatut', 'plRef', 'note',
 'saisiPar', 'saisiLe', 'source', 'banqueRef'].forEach((k, i) => C[k] = i);
const PART_KEY = { LF: 'partLF', RB: 'partRB', MIZ: 'partMIZ' };

const COLS_BANQUE = [
  { t: 'Réf.', l: 150 }, { t: 'Société', l: 150 }, { t: 'Date', l: 95 }, { t: 'Libellé banque', l: 320 },
  { t: 'Montant', l: 110 }, { t: 'Statut', l: 110 }, { t: 'Opération', l: 130 },
];

const CLES_DEFAUT = [
  ['50/50 LF · RB', 0.5, 0.5, 0],
  ['100 % MIZ VISUEL', 0, 0, 1],
  ['100 % LF CONSULTING', 1, 0, 0],
  ['100 % RB CONSULTING', 0, 1, 0],
  ['Tiers égaux', 1 / 3, 1 / 3, 1 / 3],
];

const CATEGORIES_DEFAUT = [
  ['Matériel', 'Dépense'], ['Location de matériel', 'Dépense'], ['Sous-traitance', 'Dépense'],
  ['Carburant', 'Dépense'], ['Péage / parking', 'Dépense'], ['Train / avion', 'Dépense'],
  ['Repas', 'Dépense'], ['Hébergement', 'Dépense'], ['Logiciels / abonnements', 'Dépense'],
  ['Téléphone / internet', 'Dépense'], ['Fournitures', 'Dépense'], ['Honoraires comptable', 'Dépense'],
  ['Banque / assurance', 'Dépense'], ['Frais de création', 'Dépense'], ['Autre dépense', 'Dépense'],
  ['Prestation facturée', 'Recette'], ['Refacturation', 'Recette'], ['Apport en capital', 'Recette'],
  ['Autre recette', 'Recette'],
];

// ======================================================================
//  MENU DU SHEET
// ======================================================================
function onOpen() {
  SpreadsheetApp.getUi().createMenu('MIZ VISUEL')
    .addItem('1 · Installer / remettre en forme', 'installer')
    .addItem('2 · Codes d\'accès de l\'app', 'definirCodes')
    .addItem('3 · Connecter Pennylane', 'connecterPennylane')
    .addSeparator()
    .addItem('Récupérer la banque Pennylane', 'synchroniserDepuisMenu')
    .addItem('Mettre à jour la synthèse', 'construireSynthese')
    .addItem('À propos', 'aPropos')
    .addToUi();
}

function aPropos() {
  const p = PropertiesService.getScriptProperties();
  const pl = SOCIETES.map(s => s.nom + ' : ' + (p.getProperty('PL_' + s.code) ? 'connectée' : 'non connectée')).join('\n');
  SpreadsheetApp.getUi().alert('MIZ VISUEL ' + MIZ.VERSION,
    'App : ' + MIZ.APP_URL + '\n\nPennylane\n' + pl +
    '\n\nDernière récupération banque : ' + (p.getProperty('DERNIERE_SYNCHRO') || 'jamais'),
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// ======================================================================
//  INSTALLATION / MISE EN FORME
// ======================================================================
function installer() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetLocale('fr_FR');
  ss.setSpreadsheetTimeZone(MIZ.FUSEAU);
  if (ss.getName().indexOf('Sans titre') === 0 || ss.getName().indexOf('Untitled') === 0) {
    ss.rename('MIZ VISUEL — Comptes');
  }

  const ent = feuille_(ONGLETS.ENTITES);
  preparerTableau_(ent, 'ENTITÉS', 'Les sociétés et les associés. Ne pas renommer sans prévenir : les noms servent partout.',
    [{ t: 'Nom', l: 200 }, { t: 'Code', l: 80 }, { t: 'Type', l: 110 }]);
  ent.getRange(3, 1, ENTITES.length, 3).setValues(ENTITES.map(e => [e.nom, e.code, e.type]));
  mettreEnForme_(ent, 3);

  const cles = feuille_(ONGLETS.CLES);
  preparerTableau_(cles, 'CLÉS DE PARTAGE', 'Comment une dépense ou une recette se répartit entre les sociétés. Le total doit faire 100 %.',
    [{ t: 'Nom de la clé', l: 220 }, { t: 'Part LF', l: 90 }, { t: 'Part RB', l: 90 }, { t: 'Part MIZ', l: 90 }, { t: 'Total', l: 90 }]);
  if (derniereLigne_(cles) < MIZ.PREMIERE_LIGNE) {
    cles.getRange(3, 1, CLES_DEFAUT.length, 4).setValues(CLES_DEFAUT);
  }
  const nCles = Math.max(derniereLigne_(cles) - 2, CLES_DEFAUT.length) + 20;
  const totF = [];
  for (let r = 3; r < 3 + nCles; r++) totF.push(['=IF(A' + r + '="","",B' + r + '+C' + r + '+D' + r + ')']);
  cles.getRange(3, 5, nCles, 1).setFormulas(totF);
  cles.getRange(3, 2, nCles, 4).setNumberFormat('0%');
  mettreEnForme_(cles, 5, nCles);
  cles.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND($A3<>"",ROUND($E3,4)<>1)')
      .setFontColor(COULEURS.alerte).setBold(true).setRanges([cles.getRange(3, 5, nCles, 1)]).build(),
  ]);

  const cat = feuille_(ONGLETS.CATEGORIES);
  preparerTableau_(cat, 'CATÉGORIES', 'Ajoute ou renomme librement. « Type » indique si elle sert aux dépenses ou aux recettes.',
    [{ t: 'Catégorie', l: 220 }, { t: 'Type', l: 110 }]);
  if (derniereLigne_(cat) < MIZ.PREMIERE_LIGNE) {
    cat.getRange(3, 1, CATEGORIES_DEFAUT.length, 2).setValues(CATEGORIES_DEFAUT);
  }
  mettreEnForme_(cat, 2, 60);
  cat.getRange(3, 2, 60, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList(['Dépense', 'Recette'], true).setAllowInvalid(false).build());

  const ops = feuille_(ONGLETS.OPERATIONS);
  preparerTableau_(ops, 'OPÉRATIONS', 'Toutes les dépenses, recettes et remboursements. Saisis dans l\'app ou ici directement.', COLS_OPS);
  const nOps = Math.max(derniereLigne_(ops), 500);
  mettreEnForme_(ops, COLS_OPS.length, nOps);
  formaterOperations_(ops, nOps);

  const bq = feuille_(ONGLETS.BANQUE);
  preparerTableau_(bq, 'À CLASSER', 'Mouvements bancaires récupérés depuis Pennylane. Classe-les dans l\'app : ils deviennent des opérations.', COLS_BANQUE);
  const nBq = Math.max(derniereLigne_(bq), 300);
  mettreEnForme_(bq, COLS_BANQUE.length, nBq);
  bq.getRange(3, 3, nBq, 1).setNumberFormat('dd/mm/yyyy');
  bq.getRange(3, 5, nBq, 1).setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
  bq.getRange(3, 1, nBq, 1).setFontFamily(POLICE_CHIFFRES).setFontColor(COULEURS.texte3);
  bq.setConditionalFormatRules([
    regleTexte_(bq.getRange(3, 6, nBq, 1), 'À classer', COULEURS.ambre),
    regleTexte_(bq.getRange(3, 6, nBq, 1), 'Classée', COULEURS.vert),
    regleTexte_(bq.getRange(3, 6, nBq, 1), 'Ignorée', COULEURS.texte3),
    SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0).setFontColor(COULEURS.vert)
      .setRanges([bq.getRange(3, 5, nBq, 1)]).build(),
  ]);

  construireSynthese();

  // ordre et couleurs des onglets
  const ordre = [ONGLETS.SYNTHESE, ONGLETS.OPERATIONS, ONGLETS.BANQUE, ONGLETS.CLES, ONGLETS.CATEGORIES, ONGLETS.ENTITES];
  ordre.forEach((n, i) => { ss.setActiveSheet(ss.getSheetByName(n)); ss.moveActiveSheet(i + 1); });
  ss.getSheetByName(ONGLETS.SYNTHESE).setTabColor(COULEURS.ambre);
  ss.getSheetByName(ONGLETS.OPERATIONS).setTabColor(COULEURS.texte1);
  ss.getSheetByName(ONGLETS.BANQUE).setTabColor(COULEURS.bleu);
  [ONGLETS.CLES, ONGLETS.CATEGORIES, ONGLETS.ENTITES].forEach(n => ss.getSheetByName(n).setTabColor(COULEURS.texte3));
  ss.getSheets().forEach(sh => { if (ordre.indexOf(sh.getName()) < 0 && sh.getLastRow() === 0) ss.deleteSheet(sh); });
  ss.setActiveSheet(ss.getSheetByName(ONGLETS.SYNTHESE));

  // récupération automatique de la banque, chaque matin
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'synchroniserTout') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('synchroniserTout').timeBased().everyDays(1).atHour(6).create();

  SpreadsheetApp.getUi().alert('MIZ VISUEL ' + MIZ.VERSION + ' installé',
    'Le Sheet est prêt.\n\nÉtapes suivantes :\n2 · Codes d\'accès de l\'app\n3 · Connecter Pennylane\nPuis Déployer > Nouveau déploiement > Application Web.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function formaterOperations_(ops, n) {
  const r = (col, nb) => ops.getRange(3, col + 1, n, nb || 1);
  r(C.id).setFontFamily(POLICE_CHIFFRES).setFontColor(COULEURS.texte3).setFontSize(9);
  r(C.date).setNumberFormat('dd/mm/yyyy');
  r(C.ttc, 3).setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
  r(C.ttc).setFontWeight('bold');
  r(C.partLF, 3).setNumberFormat('0%').setHorizontalAlignment('center').setFontColor(COULEURS.texte2);
  r(C.saisiLe).setNumberFormat('dd/mm/yyyy hh:mm').setFontColor(COULEURS.texte3);
  r(C.saisiPar).setFontColor(COULEURS.texte3);
  r(C.source).setFontColor(COULEURS.texte3);
  r(C.banqueRef).setFontColor(COULEURS.texte3).setFontFamily(POLICE_CHIFFRES).setFontSize(9);
  r(C.plRef).setFontColor(COULEURS.texte3).setFontFamily(POLICE_CHIFFRES).setFontSize(9);

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const plage = (onglet, col) => ss.getSheetByName(onglet).getRange(3, col, 200, 1);
  const liste = (vals) => SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(false).build();
  r(C.type).setDataValidation(liste(TYPES));
  r(C.categorie).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(plage(ONGLETS.CATEGORIES, 1), true).setAllowInvalid(true).build());
  r(C.payePar).setDataValidation(liste(ENTITES.map(e => e.nom)));
  r(C.vers).setDataValidation(liste(ENTITES.map(e => e.nom)));
  r(C.cle).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(plage(ONGLETS.CLES, 1), true).setAllowInvalid(true).build());
  r(C.plSociete).setDataValidation(liste(SOCIETES.map(s => s.nom)));
  r(C.plStatut).setDataValidation(liste(['À envoyer', 'Envoyé', 'Erreur', 'Non']));
  r(C.date).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());

  const col = c => String.fromCharCode(65 + c);
  const regles = [
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + col(C.type) + '3="Recette"')
      .setFontColor(COULEURS.vert).setRanges([r(C.type), r(C.ttc)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=$' + col(C.type) + '3="Remboursement"')
      .setFontColor(COULEURS.bleu).setRanges([r(C.type), r(C.ttc)]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(
      '=AND($' + col(C.type) + '3<>"Remboursement",$' + col(C.type) + '3<>"",ROUND($' + col(C.partLF) + '3+$' + col(C.partRB) + '3+$' + col(C.partMIZ) + '3,4)<>1)')
      .setBackground('#3A1612').setFontColor(COULEURS.alerte).setRanges([r(C.partLF, 3)]).build(),
    regleTexte_(r(C.plStatut), 'Envoyé', COULEURS.vert),
    regleTexte_(r(C.plStatut), 'À envoyer', COULEURS.ambre),
    regleTexte_(r(C.plStatut), 'Erreur', COULEURS.alerte),
    regleTexte_(r(C.plStatut), 'Non', COULEURS.texte3),
  ];
  ops.setConditionalFormatRules(regles);
}

function construireSynthese() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = feuille_(ONGLETS.SYNTHESE);
  sh.clear();
  sh.getImages().forEach(i => i.remove());
  sh.getBandings().forEach(b => b.remove());
  const largeurs = [24, 230, 150, 150, 150, 150, 24];
  largeurs.forEach((l, i) => sh.setColumnWidth(i + 1, l));
  const maxR = 80;
  if (sh.getMaxRows() < maxR) sh.insertRowsAfter(sh.getMaxRows(), maxR - sh.getMaxRows());
  if (sh.getMaxColumns() > 7) sh.deleteColumns(8, sh.getMaxColumns() - 7);
  sh.getRange(1, 1, sh.getMaxRows(), 7).setBackground(COULEURS.noir).setFontColor(COULEURS.texte1)
    .setFontFamily(POLICE).setFontSize(11).setVerticalAlignment('middle');
  sh.setHiddenGridlines(true);

  // en-tête
  sh.setRowHeight(1, 18); sh.setRowHeight(2, 70); sh.setRowHeight(3, 24);
  try {
    const img = sh.insertImage(MIZ.LOGO_URL, 2, 2);
    const h = 60, ratio = img.getWidth() / img.getHeight();
    img.setHeight(h).setWidth(Math.round(h * ratio)).setAnchorCellXOffset(4).setAnchorCellYOffset(5);
  } catch (e) {
    sh.getRange('B2').setValue('MIZ VISUEL').setFontSize(28).setFontWeight('bold');
  }
  sh.getRange('C2:F2').merge().setValue('GESTION DES COMPTES\nLF CONSULTING · RB CONSULTING · MIZ VISUEL')
    .setHorizontalAlignment('right').setFontColor(COULEURS.texte2).setFontSize(10).setWrap(true);
  sh.getRange('B3:F3').setBorder(null, null, true, null, null, null, COULEURS.ambre, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  const O = "'" + ONGLETS.OPERATIONS + "'!";
  const L = (k) => O + '$' + String.fromCharCode(65 + C[k]) + '$3:$' + String.fromCharCode(65 + C[k]);
  let r = 5;

  // ---- SOLDES
  titreSection_(sh, r, 'SOLDES ENTRE NOUS', 'Positif : on lui doit de l\'argent. Négatif : il doit de l\'argent.'); r += 2;
  enteteLigne_(sh, r, ['Qui', 'Solde', 'Situation']); r++;
  const debutSoldes = r;
  ENTITES.forEach(e => {
    const nom = '$B' + r;
    let f = '=SUMIFS(' + L('ttc') + ',' + L('type') + ',"Dépense",' + L('payePar') + ',' + nom + ')'
      + '-SUMIFS(' + L('ttc') + ',' + L('type') + ',"Recette",' + L('payePar') + ',' + nom + ')'
      + '+SUMIFS(' + L('ttc') + ',' + L('type') + ',"Remboursement",' + L('payePar') + ',' + nom + ')'
      + '-SUMIFS(' + L('ttc') + ',' + L('type') + ',"Remboursement",' + L('vers') + ',' + nom + ')';
    if (e.part) {
      const p = L(PART_KEY[e.code]);
      f += '-SUMPRODUCT((' + L('type') + '="Dépense")*' + L('ttc') + '*' + p + ')'
        + '+SUMPRODUCT((' + L('type') + '="Recette")*' + L('ttc') + '*' + p + ')';
    }
    sh.getRange(r, 2).setValue(e.nom).setFontWeight('bold');
    sh.getRange(r, 3).setFormula(f).setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
    sh.getRange(r, 4, 1, 3).merge().setFormula('=IF(ROUND(C' + r + ',2)>0,"On lui doit",IF(ROUND(C' + r + ',2)<0,"Doit de l\'argent","À l\'équilibre"))')
      .setFontColor(COULEURS.texte2);
    ligneCarte_(sh, r);
    r++;
  });
  const plageSoldes = sh.getRange(debutSoldes, 3, ENTITES.length, 1);
  const regles = [
    SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0.004).setFontColor(COULEURS.vert).setRanges([plageSoldes]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(-0.004).setFontColor(COULEURS.alerte).setRanges([plageSoldes]).build(),
  ];
  r += 1;

  // ---- RÉSULTAT PAR SOCIÉTÉ
  titreSection_(sh, r, 'RÉSULTAT PAR SOCIÉTÉ (HT)', 'Recettes et dépenses selon la part de chaque société.');
  sh.getRange(r, 6).setValue(new Date().getFullYear()).setNumberFormat('0').setFontSize(18).setFontWeight('bold')
    .setFontColor(COULEURS.ambre).setHorizontalAlignment('right')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['2026', '2027', '2028', '2029', '2030'], true).build());
  sh.getRange(r, 5).setValue('Année').setFontColor(COULEURS.texte3).setHorizontalAlignment('right');
  const celAnnee = '$F$' + r;
  r += 2;
  enteteLigne_(sh, r, ['Société', 'Recettes', 'Dépenses', 'Résultat']); r++;
  const an = 'IFERROR(YEAR(' + L('date') + '),0)=' + celAnnee;
  const debutRes = r;
  SOCIETES.forEach(s => {
    const p = L(PART_KEY[s.code]);
    sh.getRange(r, 2).setValue(s.nom).setFontWeight('bold');
    sh.getRange(r, 3).setFormula('=SUMPRODUCT((' + L('type') + '="Recette")*(' + an + ')*' + L('ht') + '*' + p + ')');
    sh.getRange(r, 4).setFormula('=SUMPRODUCT((' + L('type') + '="Dépense")*(' + an + ')*' + L('ht') + '*' + p + ')');
    sh.getRange(r, 5).setFormula('=C' + r + '-D' + r).setFontWeight('bold');
    sh.getRange(r, 3, 1, 3).setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
    ligneCarte_(sh, r);
    r++;
  });
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(-0.004).setFontColor(COULEURS.alerte)
    .setRanges([sh.getRange(debutRes, 5, SOCIETES.length, 1)]).build());
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0.004).setFontColor(COULEURS.vert)
    .setRanges([sh.getRange(debutRes, 5, SOCIETES.length, 1)]).build());
  r += 1;

  // ---- À FAIRE
  titreSection_(sh, r, 'À FAIRE', ''); r += 2;
  const B = "'" + ONGLETS.BANQUE + "'!$F$3:$F";
  [['Mouvements bancaires à classer', '=COUNTIF(' + B + ',"À classer")'],
   ['Justificatifs à envoyer à Pennylane', '=COUNTIF(' + L('plStatut') + ',"À envoyer")'],
   ['Envois Pennylane en erreur', '=COUNTIF(' + L('plStatut') + ',"Erreur")'],
   ['Dépenses sans justificatif', '=COUNTIFS(' + L('type') + ',"Dépense",' + L('justif') + ',"")']].forEach(([lib, f]) => {
    sh.getRange(r, 2, 1, 2).merge().setValue(lib);
    sh.getRange(r, 4).setFormula(f).setFontFamily(POLICE_CHIFFRES).setFontWeight('bold').setHorizontalAlignment('right');
    regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0).setFontColor(COULEURS.ambre)
      .setRanges([sh.getRange(r, 4)]).build());
    ligneCarte_(sh, r);
    r++;
  });
  r += 1;

  // ---- DÉPENSES PAR CATÉGORIE
  titreSection_(sh, r, 'DÉPENSES PAR CATÉGORIE (HT)', 'Sur l\'année choisie plus haut.'); r += 2;
  enteteLigne_(sh, r, ['Catégorie', 'LF', 'RB', 'MIZ', 'Total']); r++;
  const cats = lireCategories_().filter(c => c.type === 'Dépense').map(c => c.nom);
  cats.forEach(nom => {
    sh.getRange(r, 2).setValue(nom);
    SOCIETES.forEach((s, i) => {
      sh.getRange(r, 3 + i).setFormula('=SUMPRODUCT((' + L('type') + '="Dépense")*(' + an + ')*(' + L('categorie') + '=$B' + r + ')*' + L('ht') + '*' + L(PART_KEY[s.code]) + ')');
    });
    sh.getRange(r, 6).setFormula('=SUM(C' + r + ':E' + r + ')').setFontWeight('bold');
    sh.getRange(r, 3, 1, 4).setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
    ligneCarte_(sh, r);
    r++;
  });
  sh.getRange(r, 2).setValue('TOTAL').setFontWeight('bold').setFontColor(COULEURS.ambre);
  for (let c = 3; c <= 6; c++) {
    const l = String.fromCharCode(64 + c);
    sh.getRange(r, c).setFormula('=SUM(' + l + (r - cats.length) + ':' + l + (r - 1) + ')')
      .setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setFontWeight('bold').setHorizontalAlignment('right').setFontColor(COULEURS.ambre);
  }
  sh.getRange(r, 2, 1, 5).setBorder(true, null, null, null, null, null, COULEURS.ambre, SpreadsheetApp.BorderStyle.SOLID);
  r += 2;
  sh.getRange(r, 2, 1, 5).merge().setValue('MIZ VISUEL ' + MIZ.VERSION + ' · ouvrir l\'app : ' + MIZ.APP_URL)
    .setFontColor(COULEURS.texte3).setFontSize(9);

  sh.setConditionalFormatRules(regles);
  sh.setFrozenRows(3);
}

// ---------------------------------------------------------------- petites aides de mise en forme
function feuille_(nom) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(nom) || ss.insertSheet(nom);
}

function derniereLigne_(sh) {
  const n = sh.getLastRow();
  if (n < MIZ.PREMIERE_LIGNE) return n;
  const vals = sh.getRange(MIZ.PREMIERE_LIGNE, 1, n - MIZ.PREMIERE_LIGNE + 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (vals[i][0] !== '') return MIZ.PREMIERE_LIGNE + i;
  return MIZ.PREMIERE_LIGNE - 1;
}

function preparerTableau_(sh, titre, aide, cols) {
  if (sh.getMaxColumns() < cols.length) sh.insertColumnsAfter(sh.getMaxColumns(), cols.length - sh.getMaxColumns());
  if (sh.getMaxColumns() > cols.length) sh.deleteColumns(cols.length + 1, sh.getMaxColumns() - cols.length);
  cols.forEach((c, i) => sh.setColumnWidth(i + 1, c.l));
  sh.getRange(1, 1, 1, cols.length).breakApart();
  sh.getRange(1, 1).setValue(titre);
  sh.getRange(1, 1, 1, Math.min(3, cols.length)).merge();
  if (cols.length > 3) sh.getRange(1, 4, 1, cols.length - 3).merge().setValue(aide);
  sh.getRange(1, 1, 1, cols.length).setBackground(COULEURS.noir).setFontFamily(POLICE).setVerticalAlignment('middle');
  sh.getRange(1, 1).setFontSize(16).setFontWeight('bold').setFontColor(COULEURS.texte1);
  if (cols.length > 3) sh.getRange(1, 4).setFontSize(9).setFontColor(COULEURS.texte3).setWrap(true);
  else sh.getRange(1, 1).setNote(aide);
  sh.setRowHeight(1, 44);
  sh.getRange(2, 1, 1, cols.length).setValues([cols.map(c => c.t)])
    .setBackground(COULEURS.surface2).setFontColor(COULEURS.ambre).setFontWeight('bold').setFontSize(9)
    .setFontFamily(POLICE).setVerticalAlignment('middle')
    .setBorder(null, null, true, null, null, null, COULEURS.ambre, SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(2, 30);
  sh.setFrozenRows(2);
  sh.setHiddenGridlines(true);
}

function mettreEnForme_(sh, nbCols, nbLignes) {
  const n = nbLignes || Math.max(derniereLigne_(sh) - 2, 30);
  if (sh.getMaxRows() < n + 2) sh.insertRowsAfter(sh.getMaxRows(), n + 2 - sh.getMaxRows());
  const plage = sh.getRange(3, 1, n, nbCols);
  sh.getBandings().forEach(b => b.remove());
  plage.setFontFamily(POLICE).setFontSize(10).setFontColor(COULEURS.texte1).setVerticalAlignment('middle');
  const bande = sh.getRange(2, 1, n + 1, nbCols).applyRowBanding(SpreadsheetApp.BandingTheme.GREY, true, false);
  bande.setHeaderRowColor(COULEURS.surface2).setFirstRowColor(COULEURS.surface).setSecondRowColor(COULEURS.noir);
  sh.setRowHeightsForced(3, n, 26);
  // fond noir au-delà du tableau
  const reste = sh.getMaxRows() - (n + 2);
  if (reste > 0) sh.getRange(n + 3, 1, reste, nbCols).setBackground(COULEURS.noir);
}

function titreSection_(sh, r, titre, aide) {
  sh.getRange(r, 2).setValue(titre).setFontSize(13).setFontWeight('bold').setFontColor(COULEURS.texte1);
  if (aide) sh.getRange(r + 1, 2, 1, 5).merge().setValue(aide).setFontSize(9).setFontColor(COULEURS.texte3);
  sh.setRowHeight(r, 30);
}

function enteteLigne_(sh, r, titres) {
  sh.getRange(r, 2, 1, titres.length).setValues([titres]).setFontColor(COULEURS.ambre).setFontWeight('bold').setFontSize(9)
    .setBackground(COULEURS.surface2);
  for (let i = 1; i < titres.length; i++) sh.getRange(r, 2 + i).setHorizontalAlignment('right');
  if (titres.length === 3) {
    sh.getRange(r, 4, 1, 3).merge().setHorizontalAlignment('left');
    sh.getRange(r, 4).setValue(titres[2]);
    sh.getRange(r, 2, 1, 5).setBackground(COULEURS.surface2);
  } else if (titres.length < 5) {
    sh.getRange(r, 2 + titres.length, 1, 5 - titres.length).setBackground(COULEURS.surface2);
  }
  sh.setRowHeight(r, 26);
}

function ligneCarte_(sh, r) {
  sh.getRange(r, 2, 1, 5).setBackground(COULEURS.surface)
    .setBorder(null, null, true, null, null, null, COULEURS.trait, SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(r, 32);
}

function regleTexte_(plage, texte, couleur) {
  return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(texte).setFontColor(couleur).setBold(true).setRanges([plage]).build();
}

// ======================================================================
//  CODES D'ACCÈS ET PENNYLANE (depuis le menu)
// ======================================================================
function definirCodes() {
  const ui = SpreadsheetApp.getUi();
  const p = PropertiesService.getScriptProperties();
  MIZ.UTILISATEURS.forEach(u => {
    const rep = ui.prompt('Code d\'accès de ' + u,
      'Choisis un code de 4 chiffres pour ' + u + ' (laisser vide pour ne pas changer).', ui.ButtonSet.OK_CANCEL);
    if (rep.getSelectedButton() !== ui.Button.OK) return;
    const code = rep.getResponseText().trim();
    if (!code) return;
    if (!/^\d{4}$/.test(code)) { ui.alert('Le code doit faire exactement 4 chiffres. Rien n\'a été changé pour ' + u + '.'); return; }
    const sel = Utilities.getUuid();
    p.setProperty('CODE_' + cleUtil_(u), JSON.stringify({ sel: sel, h: hacher_(sel + code) }));
    p.deleteProperty('ESSAIS_' + cleUtil_(u));
    // un nouveau code déconnecte les téléphones de cette personne
    const sessions = lireSessions_();
    Object.keys(sessions).forEach(k => { if (sessions[k].u === u) delete sessions[k]; });
    ecrireSessions_(sessions);
  });
  ui.alert('Codes enregistrés.');
}

function connecterPennylane() {
  const ui = SpreadsheetApp.getUi();
  const p = PropertiesService.getScriptProperties();
  SOCIETES.forEach(s => {
    const deja = p.getProperty('PL_' + s.code) ? ' (déjà connectée : laisse vide pour garder)' : '';
    const rep = ui.prompt('Pennylane — ' + s.nom,
      'Colle le jeton API de ' + s.nom + deja + '.\nPennylane > Paramètres > Connectivité > Développeurs > Générer un jeton.\n' +
      'Droits à cocher : transactions (lecture), fournisseurs, factures fournisseurs, pièces jointes (file attachments).\n' +
      'Écris SUPPRIMER pour déconnecter.', ui.ButtonSet.OK_CANCEL);
    if (rep.getSelectedButton() !== ui.Button.OK) return;
    const t = rep.getResponseText().trim();
    if (!t) return;
    if (t === 'SUPPRIMER') { p.deleteProperty('PL_' + s.code); return; }
    p.setProperty('PL_' + s.code, t);
    try {
      plAppel_(s.code, 'get', '/me');
      ui.alert(s.nom + ' : connexion Pennylane OK.');
    } catch (e) {
      ui.alert(s.nom + ' : le jeton est enregistré mais Pennylane répond une erreur.\n\n' + e.message);
    }
  });
}

function synchroniserDepuisMenu() {
  const res = synchroniserTout();
  SpreadsheetApp.getUi().alert('Banque Pennylane', res.message, SpreadsheetApp.getUi().ButtonSet.OK);
}

// ======================================================================
//  API DE L'APP
// ======================================================================
function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, app: 'MIZ VISUEL', version: MIZ.VERSION }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  let rep;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.action === 'connexion') {
      rep = connexion_(req.utilisateur, req.code);
    } else {
      const util = verifierSession_(req.session);
      rep = executer_(req, util);
    }
  } catch (err) {
    rep = { ok: false, erreur: err.message || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(rep)).setMimeType(ContentService.MimeType.JSON);
}

function executer_(req, util) {
  switch (req.action) {
    case 'etat': return Object.assign({ ok: true }, lireEtat_(), { utilisateur: util });
    case 'ajouter': return avecVerrou_(() => ajouterOperation_(req.op, req.justificatif, util, req.envoyerPennylane));
    case 'modifier': return avecVerrou_(() => modifierOperation_(req.id, req.op, util));
    case 'supprimer': return avecVerrou_(() => supprimerOperation_(req.id));
    case 'justificatif': return avecVerrou_(() => ajouterJustificatif_(req.id, req.justificatif, req.envoyerPennylane));
    case 'envoyerPennylane': return avecVerrou_(() => envoyerPennylane_(req.id));
    case 'classer': return avecVerrou_(() => classerBanque_(req.ref, req.op, req.justificatif, util, req.envoyerPennylane));
    case 'ignorer': return avecVerrou_(() => marquerBanque_(req.ref, 'Ignorée', ''));
    case 'synchroniser': return synchroniserTout();
    case 'deconnexion': deconnexion_(req.session); return { ok: true };
    default: throw new Error('Action inconnue : ' + req.action);
  }
}

function avecVerrou_(fn) {
  const verrou = LockService.getScriptLock();
  verrou.waitLock(20000);
  try { return fn(); } finally { verrou.releaseLock(); }
}

// ---------------------------------------------------------------- connexion
function cleUtil_(u) { return u.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase(); }

function hacher_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}

function lireSessions_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('SESSIONS') || '{}'); } catch (e) { return {}; }
}
function ecrireSessions_(s) {
  const maintenant = Date.now();
  Object.keys(s).forEach(k => { if (s[k].exp < maintenant) delete s[k]; });
  PropertiesService.getScriptProperties().setProperty('SESSIONS', JSON.stringify(s));
}

function connexion_(utilisateur, code) {
  if (MIZ.UTILISATEURS.indexOf(utilisateur) < 0) throw new Error('Utilisateur inconnu.');
  const p = PropertiesService.getScriptProperties();
  const k = cleUtil_(utilisateur);
  const brut = p.getProperty('CODE_' + k);
  if (!brut) throw new Error('Aucun code défini pour ' + utilisateur + '. Dans le Sheet : menu MIZ VISUEL > Codes d\'accès.');
  const essais = JSON.parse(p.getProperty('ESSAIS_' + k) || '{"n":0,"jusqua":0,"series":0}');
  essais.series = essais.series || 0;
  if (essais.jusqua > Date.now()) {
    const min = Math.ceil((essais.jusqua - Date.now()) / 60000);
    throw new Error('Trop d\'essais. Réessaie dans ' + (min >= 90 ? Math.ceil(min / 60) + ' h' : min + ' min') + '.');
  }
  const ref = JSON.parse(brut);
  if (hacher_(ref.sel + String(code || '')) !== ref.h) {
    essais.n++;
    if (essais.n >= MIZ.ESSAIS_MAX) {
      // blocage qui double à chaque série : 15 min, 30 min, 1 h, 2 h… jusqu'à 24 h
      essais.series++;
      const minutes = Math.min(MIZ.BLOCAGE_MIN * Math.pow(2, essais.series - 1), MIZ.BLOCAGE_MAX_MIN);
      essais.n = 0; essais.jusqua = Date.now() + minutes * 60000;
    }
    p.setProperty('ESSAIS_' + k, JSON.stringify(essais));
    throw new Error('Code incorrect.');
  }
  p.deleteProperty('ESSAIS_' + k);
  const jeton = Utilities.getUuid() + Utilities.getUuid().replace(/-/g, '');
  const sessions = lireSessions_();
  sessions[hacher_(jeton)] = { u: utilisateur, exp: Date.now() + MIZ.SESSION_JOURS * 86400000 };
  ecrireSessions_(sessions);
  return { ok: true, session: jeton, utilisateur: utilisateur };
}

function verifierSession_(jeton) {
  if (!jeton) throw new Error('SESSION: connecte-toi.');
  const s = lireSessions_()[hacher_(jeton)];
  if (!s || s.exp < Date.now()) throw new Error('SESSION: session expirée, reconnecte-toi.');
  return s.u;
}

function deconnexion_(jeton) {
  const s = lireSessions_();
  delete s[hacher_(jeton || '')];
  ecrireSessions_(s);
}

// ---------------------------------------------------------------- lecture
function fmtDate_(d) {
  if (!(d instanceof Date)) return d ? String(d) : '';
  return Utilities.formatDate(d, MIZ.FUSEAU, 'yyyy-MM-dd');
}
function versDate_(s) {
  if (!s) return '';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : '';
}
function num_(v) { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; }
function arrondi_(n) { return Math.round(n * 100) / 100; }

function lireOperations_() {
  const sh = feuille_(ONGLETS.OPERATIONS);
  const n = derniereLigne_(sh);
  if (n < MIZ.PREMIERE_LIGNE) return [];
  const vals = sh.getRange(MIZ.PREMIERE_LIGNE, 1, n - MIZ.PREMIERE_LIGNE + 1, COLS_OPS.length).getValues();
  return vals.filter(v => v[C.id] !== '').map((v, i) => ({
    ligne: MIZ.PREMIERE_LIGNE + i,
    id: String(v[C.id]), date: fmtDate_(v[C.date]), type: v[C.type], libelle: v[C.libelle], tiers: v[C.tiers],
    categorie: v[C.categorie], ttc: num_(v[C.ttc]), tva: num_(v[C.tva]), ht: num_(v[C.ht]),
    payePar: v[C.payePar], vers: v[C.vers],
    parts: { LF: num_(v[C.partLF]), RB: num_(v[C.partRB]), MIZ: num_(v[C.partMIZ]) },
    cle: v[C.cle], justif: v[C.justif], plSociete: v[C.plSociete], plStatut: v[C.plStatut], plRef: String(v[C.plRef] || ''),
    note: v[C.note], saisiPar: v[C.saisiPar], source: v[C.source], banqueRef: String(v[C.banqueRef] || ''),
  }));
}

function lireCles_() {
  const sh = feuille_(ONGLETS.CLES);
  const n = derniereLigne_(sh);
  if (n < 3) return [];
  return sh.getRange(3, 1, n - 2, 4).getValues().filter(v => v[0] !== '')
    .map(v => ({ nom: v[0], parts: { LF: num_(v[1]), RB: num_(v[2]), MIZ: num_(v[3]) } }));
}

function lireCategories_() {
  const sh = feuille_(ONGLETS.CATEGORIES);
  const n = derniereLigne_(sh);
  if (n < 3) return CATEGORIES_DEFAUT.map(c => ({ nom: c[0], type: c[1] }));
  return sh.getRange(3, 1, n - 2, 2).getValues().filter(v => v[0] !== '').map(v => ({ nom: v[0], type: v[1] || 'Dépense' }));
}

function lireBanque_() {
  const sh = feuille_(ONGLETS.BANQUE);
  const n = derniereLigne_(sh);
  if (n < 3) return [];
  return sh.getRange(3, 1, n - 2, COLS_BANQUE.length).getValues().filter(v => v[0] !== '').map(v => ({
    ref: String(v[0]), societe: v[1], date: fmtDate_(v[2]), libelle: v[3], montant: num_(v[4]), statut: v[5], operation: v[6],
  }));
}

/** Solde de chacun : positif = on lui doit, négatif = il doit. */
function calculerSoldes_(ops) {
  const s = {};
  ENTITES.forEach(e => s[e.nom] = 0);
  const codeDe = {};
  SOCIETES.forEach(x => codeDe[x.code] = x.nom);
  ops.forEach(o => {
    if (o.type === 'Dépense') {
      if (o.payePar in s) s[o.payePar] += o.ttc;
      Object.keys(o.parts).forEach(c => s[codeDe[c]] -= o.ttc * o.parts[c]);
    } else if (o.type === 'Recette') {
      if (o.payePar in s) s[o.payePar] -= o.ttc;
      Object.keys(o.parts).forEach(c => s[codeDe[c]] += o.ttc * o.parts[c]);
    } else if (o.type === 'Remboursement') {
      if (o.payePar in s) s[o.payePar] += o.ttc;
      if (o.vers in s) s[o.vers] -= o.ttc;
    }
  });
  Object.keys(s).forEach(k => s[k] = arrondi_(s[k]));
  return s;
}

function lireEtat_() {
  const p = PropertiesService.getScriptProperties();
  const ops = lireOperations_();
  const pennylane = {};
  SOCIETES.forEach(x => pennylane[x.code] = !!p.getProperty('PL_' + x.code));
  return {
    version: MIZ.VERSION,
    entites: ENTITES.map(e => ({ code: e.code, nom: e.nom, type: e.type })),
    cles: lireCles_(),
    categories: lireCategories_(),
    operations: ops.map(o => { const c = Object.assign({}, o); delete c.ligne; return c; }),
    soldes: calculerSoldes_(ops),
    banque: lireBanque_().filter(b => b.statut === 'À classer'),
    pennylane: pennylane,
    derniereSynchro: p.getProperty('DERNIERE_SYNCHRO') || '',
    sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
  };
}

// ---------------------------------------------------------------- écriture
function nouvelId_() {
  return 'OP-' + Utilities.formatDate(new Date(), MIZ.FUSEAU, 'yyMMdd') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();
}

function valider_(op) {
  if (TYPES.indexOf(op.type) < 0) throw new Error('Type inconnu.');
  if (!(num_(op.ttc) > 0)) throw new Error('Le montant doit être supérieur à 0.');
  if (!versDate_(op.date)) throw new Error('Date invalide.');
  const noms = ENTITES.map(e => e.nom);
  if (noms.indexOf(op.payePar) < 0) throw new Error('« Payé par » invalide.');
  if (op.type === 'Remboursement') {
    if (noms.indexOf(op.vers) < 0 || op.vers === op.payePar) throw new Error('Choisis à qui l\'argent est rendu.');
  } else {
    const t = num_(op.parts && op.parts.LF) + num_(op.parts && op.parts.RB) + num_(op.parts && op.parts.MIZ);
    if (Math.abs(t - 1) > 0.001) throw new Error('Le partage doit faire 100 %.');
  }
}

function ligneDepuisOp_(op, util, existante) {
  const v = existante ? existante.slice() : new Array(COLS_OPS.length).fill('');
  const ttc = arrondi_(num_(op.ttc));
  const tva = op.type === 'Remboursement' ? 0 : arrondi_(num_(op.tva));
  v[C.date] = versDate_(op.date);
  v[C.type] = op.type;
  v[C.libelle] = op.libelle || '';
  v[C.tiers] = op.tiers || '';
  v[C.categorie] = op.type === 'Remboursement' ? '' : (op.categorie || '');
  v[C.ttc] = ttc; v[C.tva] = tva; v[C.ht] = arrondi_(ttc - tva);
  v[C.payePar] = op.payePar;
  v[C.vers] = op.type === 'Remboursement' ? op.vers : '';
  const parts = op.type === 'Remboursement' ? { LF: '', RB: '', MIZ: '' } : op.parts;
  v[C.partLF] = parts.LF === '' ? '' : num_(parts.LF);
  v[C.partRB] = parts.RB === '' ? '' : num_(parts.RB);
  v[C.partMIZ] = parts.MIZ === '' ? '' : num_(parts.MIZ);
  v[C.cle] = op.type === 'Remboursement' ? '' : (op.cle || 'Personnalisé');
  v[C.note] = op.note || '';
  if (op.plSociete !== undefined) v[C.plSociete] = op.plSociete || '';
  if (!existante) {
    v[C.saisiPar] = util; v[C.saisiLe] = new Date(); v[C.source] = op.source || 'App';
    v[C.plStatut] = op.type === 'Dépense' ? 'Non' : '';
  }
  return v;
}

function trouverLigne_(id) {
  const sh = feuille_(ONGLETS.OPERATIONS);
  const n = derniereLigne_(sh);
  if (n < 3) return -1;
  const ids = sh.getRange(3, 1, n - 2, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return 3 + i;
  return -1;
}

function ajouterOperation_(op, justificatif, util, envoyerPl) {
  valider_(op);
  const sh = feuille_(ONGLETS.OPERATIONS);
  const v = ligneDepuisOp_(op, util);
  v[C.id] = nouvelId_();
  if (op.banqueRef) v[C.banqueRef] = op.banqueRef;
  const ligne = derniereLigne_(sh) + 1;
  sh.getRange(ligne, 1, 1, v.length).setValues([v]);
  let message = 'Enregistré.';
  if (justificatif && justificatif.base64) {
    const r = ajouterJustificatif_(v[C.id], justificatif, envoyerPl);
    message = r.message;
  }
  return { ok: true, id: v[C.id], message: message };
}

function modifierOperation_(id, op, util) {
  valider_(op);
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const ancienne = sh.getRange(ligne, 1, 1, COLS_OPS.length).getValues()[0];
  const v = ligneDepuisOp_(op, util, ancienne);
  sh.getRange(ligne, 1, 1, v.length).setValues([v]);
  return { ok: true, id: id, message: 'Modifié.' };
}

function supprimerOperation_(id) {
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const ref = String(sh.getRange(ligne, C.banqueRef + 1).getValue() || '');
  sh.deleteRow(ligne);
  sh.insertRowAfter(sh.getMaxRows() - 1);
  if (ref) marquerBanque_(ref, 'À classer', '');
  return { ok: true, message: 'Supprimé.' };
}

function dossierJustifs_() {
  const it = DriveApp.getFoldersByName(MIZ.DOSSIER_JUSTIFS);
  if (it.hasNext()) return it.next();
  const ssFile = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId());
  const parents = ssFile.getParents();
  return parents.hasNext() ? parents.next().createFolder(MIZ.DOSSIER_JUSTIFS) : DriveApp.createFolder(MIZ.DOSSIER_JUSTIFS);
}

function ajouterJustificatif_(id, justificatif, envoyerPl) {
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const v = sh.getRange(ligne, 1, 1, COLS_OPS.length).getValues()[0];
  const nom = [fmtDate_(v[C.date]), String(v[C.tiers] || v[C.libelle] || 'justificatif').replace(/[^\wÀ-ÿ \-]/g, '').slice(0, 40),
    arrondi_(num_(v[C.ttc])).toFixed(2).replace('.', ',') + ' EUR', id].join(' - ') + '.pdf';
  const blob = Utilities.newBlob(Utilities.base64Decode(justificatif.base64), 'application/pdf', nom);
  const fichier = dossierJustifs_().createFile(blob);
  sh.getRange(ligne, C.justif + 1).setFormula('=HYPERLINK("' + fichier.getUrl() + '","Voir")');
  if (v[C.type] === 'Dépense') {
    sh.getRange(ligne, C.plStatut + 1).setValue(envoyerPl ? 'À envoyer' : 'Non');
    if (justificatif.plSociete) sh.getRange(ligne, C.plSociete + 1).setValue(justificatif.plSociete);
  }
  SpreadsheetApp.flush();
  if (envoyerPl && v[C.type] === 'Dépense') {
    try {
      envoyerPennylane_(id);
      return { ok: true, message: 'Enregistré et envoyé à Pennylane.' };
    } catch (e) {
      return { ok: true, message: 'Enregistré. Pennylane a refusé : ' + e.message };
    }
  }
  return { ok: true, message: 'Enregistré avec le justificatif.' };
}

// ======================================================================
//  PENNYLANE
// ======================================================================
function plJeton_(code) {
  const t = PropertiesService.getScriptProperties().getProperty('PL_' + code);
  if (!t) throw new Error('Pennylane non connecté pour ' + code + ' (menu MIZ VISUEL > Connecter Pennylane).');
  return t;
}

function plAppel_(code, methode, chemin, corps, multipart) {
  const options = {
    method: methode, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + plJeton_(code), Accept: 'application/json' },
  };
  if (corps) {
    if (multipart) options.payload = corps;
    else { options.contentType = 'application/json'; options.payload = JSON.stringify(corps); }
  }
  const rep = UrlFetchApp.fetch(MIZ.PENNYLANE + chemin, options);
  const statut = rep.getResponseCode();
  const texte = rep.getContentText();
  if (statut >= 300) {
    let msg = texte;
    try { const j = JSON.parse(texte); msg = j.message || j.error || (j.errors && JSON.stringify(j.errors)) || texte; } catch (e) { /* texte brut */ }
    throw new Error('Pennylane ' + statut + ' : ' + String(msg).slice(0, 300));
  }
  return texte ? JSON.parse(texte) : {};
}

function plListe_(code, chemin, filtres, max) {
  const items = [];
  let curseur = '';
  for (let page = 0; page < 50; page++) {
    let q = '?limit=100';
    if (filtres) q += '&filter=' + encodeURIComponent(JSON.stringify(filtres));
    if (curseur) q += '&cursor=' + encodeURIComponent(curseur);
    const rep = plAppel_(code, 'get', chemin + q);
    (rep.items || []).forEach(i => items.push(i));
    if (!rep.has_more || !rep.next_cursor || (max && items.length >= max)) break;
    curseur = rep.next_cursor;
  }
  return items;
}

function codeSociete_(nom) {
  const s = SOCIETES.filter(x => x.nom === nom)[0];
  return s ? s.code : '';
}

/** Société Pennylane qui reçoit la facture : choisie, sinon la payeuse, sinon la plus grosse part. */
function societePennylane_(v) {
  if (v[C.plSociete]) return codeSociete_(v[C.plSociete]);
  const payeur = codeSociete_(v[C.payePar]);
  if (payeur) return payeur;
  const parts = [['LF', num_(v[C.partLF])], ['RB', num_(v[C.partRB])], ['MIZ', num_(v[C.partMIZ])]];
  parts.sort((a, b) => b[1] - a[1]);
  return parts[0][0];
}

function trouverFournisseur_(code, nom) {
  nom = String(nom || '').trim() || 'Divers';
  const cache = PropertiesService.getScriptProperties();
  const cle = 'FOURN_' + code + '_' + hacher_(nom.toLowerCase()).slice(0, 16);
  const connu = cache.getProperty(cle);
  if (connu) return +connu;
  let id = null;
  try {
    const trouves = plListe_(code, '/suppliers', [{ field: 'name', operator: 'eq', value: nom }], 100);
    const f = trouves.filter(s => String(s.name || '').toLowerCase() === nom.toLowerCase())[0];
    if (f) id = f.id;
  } catch (e) { /* filtre non pris en charge : on crée */ }
  if (!id) id = plAppel_(code, 'post', '/suppliers', { name: nom }).id;
  cache.setProperty(cle, String(id));
  return id;
}

function codeTva_(ht, tva) {
  if (!(tva > 0) || !(ht > 0)) return 'exempt';
  const taux = tva / ht * 100;
  const connus = [[20, 'FR_200'], [10, 'FR_100'], [8.5, 'FR_85'], [5.5, 'FR_55'], [2.1, 'FR_21']];
  connus.sort((a, b) => Math.abs(a[0] - taux) - Math.abs(b[0] - taux));
  return connus[0][1];
}

function envoyerPennylane_(id) {
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const v = sh.getRange(ligne, 1, 1, COLS_OPS.length).getValues()[0];
  const formule = sh.getRange(ligne, C.justif + 1).getFormula();
  const m = formule.match(/\/d\/([\w-]+)/) || formule.match(/id=([\w-]+)/);
  if (v[C.type] !== 'Dépense') throw new Error('Seules les dépenses partent dans Pennylane.');
  if (!m) throw new Error('Pas de justificatif sur cette dépense.');
  const code = societePennylane_(v);
  try {
    const pdf = DriveApp.getFileById(m[1]).getBlob();
    const piece = plAppel_(code, 'post', '/file_attachments', { file: pdf }, true);
    const fournisseur = trouverFournisseur_(code, v[C.tiers] || v[C.libelle]);
    const ttc = arrondi_(num_(v[C.ttc])), tva = arrondi_(num_(v[C.tva])), ht = arrondi_(ttc - tva);
    const date = fmtDate_(v[C.date]);
    const facture = plAppel_(code, 'post', '/supplier_invoices/import', {
      file_attachment_id: piece.id,
      supplier_id: fournisseur,
      date: date, deadline: date,
      currency_amount_before_tax: ht.toFixed(2), currency_tax: tva.toFixed(2), currency_amount: ttc.toFixed(2),
      invoice_number: id,
      label: String(v[C.libelle] || '').slice(0, 200),
      invoice_lines: [{
        label: String(v[C.categorie] || v[C.libelle] || 'Dépense').slice(0, 200),
        currency_amount: ttc.toFixed(2), currency_tax: tva.toFixed(2), vat_rate: codeTva_(ht, tva),
      }],
    });
    sh.getRange(ligne, C.plSociete + 1).setValue(SOCIETES.filter(s => s.code === code)[0].nom);
    sh.getRange(ligne, C.plStatut + 1).setValue('Envoyé');
    sh.getRange(ligne, C.plRef + 1).setValue(code + ':' + facture.id);
    return { ok: true, message: 'Envoyé à Pennylane.' };
  } catch (e) {
    sh.getRange(ligne, C.plStatut + 1).setValue('Erreur');
    sh.getRange(ligne, C.plRef + 1).setValue(String(e.message).slice(0, 200));
    throw e;
  }
}

/** Récupère les mouvements bancaires de chaque société connectée dans « À classer ». */
function synchroniserTout() {
  const p = PropertiesService.getScriptProperties();
  const sh = feuille_(ONGLETS.BANQUE);
  const deja = {};
  lireBanque_().forEach(b => deja[b.ref] = true);
  const debut = p.getProperty('SYNCHRO_DEPUIS') || (new Date().getFullYear() + '-01-01');
  const nouveaux = [];
  const erreurs = [];
  SOCIETES.forEach(s => {
    if (!p.getProperty('PL_' + s.code)) return;
    try {
      const derniere = p.getProperty('SYNCHRO_' + s.code);
      let depuis = debut;
      if (derniere) {
        const d = new Date(derniere); d.setDate(d.getDate() - 15);
        depuis = fmtDate_(d);
      }
      const tx = plListe_(s.code, '/transactions', [{ field: 'date', operator: 'gteq', value: depuis }]);
      tx.forEach(t => {
        const ref = s.code + ':' + t.id;
        if (deja[ref]) return;
        deja[ref] = true;
        nouveaux.push([ref, s.nom, versDate_(t.date), t.label || t.thirdparty_name || '', num_(t.amount), 'À classer', '']);
      });
      p.setProperty('SYNCHRO_' + s.code, new Date().toISOString());
    } catch (e) {
      erreurs.push(s.nom + ' : ' + e.message);
    }
  });
  if (nouveaux.length) {
    nouveaux.sort((a, b) => a[2] - b[2]);
    const ligne = derniereLigne_(sh) + 1;
    if (sh.getMaxRows() < ligne + nouveaux.length) sh.insertRowsAfter(sh.getMaxRows(), nouveaux.length + 50);
    sh.getRange(ligne, 1, nouveaux.length, COLS_BANQUE.length).setValues(nouveaux);
  }
  const quand = Utilities.formatDate(new Date(), MIZ.FUSEAU, 'dd/MM/yyyy HH:mm');
  p.setProperty('DERNIERE_SYNCHRO', quand);
  const connectees = SOCIETES.filter(s => p.getProperty('PL_' + s.code)).length;
  let message = connectees === 0 ? 'Aucune société connectée à Pennylane.'
    : nouveaux.length + ' nouveau(x) mouvement(s) à classer.';
  if (erreurs.length) message += '\n' + erreurs.join('\n');
  return { ok: erreurs.length === 0 || nouveaux.length > 0, message: message, nouveaux: nouveaux.length, erreurs: erreurs };
}

function marquerBanque_(ref, statut, idOp) {
  const sh = feuille_(ONGLETS.BANQUE);
  const n = derniereLigne_(sh);
  if (n < 3) throw new Error('Mouvement introuvable.');
  const refs = sh.getRange(3, 1, n - 2, 1).getValues();
  for (let i = 0; i < refs.length; i++) {
    if (String(refs[i][0]) === String(ref)) {
      sh.getRange(3 + i, 6, 1, 2).setValues([[statut, idOp || '']]);
      return { ok: true, message: statut === 'Ignorée' ? 'Mouvement ignoré.' : 'OK.' };
    }
  }
  throw new Error('Mouvement introuvable.');
}

function classerBanque_(ref, op, justificatif, util, envoyerPl) {
  op = Object.assign({}, op, { source: 'Banque', banqueRef: ref });
  const r = ajouterOperation_(op, justificatif, util, envoyerPl);
  marquerBanque_(ref, 'Classée', r.id);
  return r;
}
