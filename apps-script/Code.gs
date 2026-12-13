/**
 * MIZ VISUEL — serveur de l'app (Google Apps Script, lié au Google Sheet)
 * Version 2.0.0
 *
 * Principe : l'argent reste dans MIZ VISUEL. Chaque facture et chaque dépense
 * est répartie entre Léo et Robinson. Chacun a sa « cagnotte » dans MIZ VISUEL :
 *   cagnotte = sa part des factures − sa part des dépenses − ce qu'il a fait
 *              remonter dans sa holding (facture de LF / RB CONSULTING).
 * Les frais payés de sa poche sont dus par MIZ VISUEL jusqu'à leur remboursement.
 *
 * Ce script :
 *  - met le Sheet en forme aux couleurs MIZ VISUEL (menu MIZ VISUEL > Installer) ;
 *  - sert d'API à l'app (doPost) avec un code d'accès à 4 chiffres par associé ;
 *  - range les justificatifs en PDF dans le Drive et peut les envoyer dans Pennylane.
 *
 * Le jeton Pennylane et les codes sont gardés dans les propriétés du script
 * (jamais dans le Sheet, jamais sur GitHub).
 */

const MIZ = {
  VERSION: '2.0.0',
  FUSEAU: 'Europe/Paris',
  PREMIERE_LIGNE: 3,         // ligne 1 : titre, ligne 2 : en-têtes, puis les données
  DOSSIER_JUSTIFS: 'MIZ VISUEL — Justificatifs',
  LOGO_URL: 'https://miz-visuel.github.io/MIZ-VIZUEL/assets/logo.png',
  APP_URL: 'https://miz-visuel.github.io/MIZ-VIZUEL/',
  PENNYLANE: 'https://app.pennylane.com/api/external/v2',
  ESSAIS_MAX: 5,             // erreurs de code avant blocage
  BLOCAGE_MIN: 15,           // 1er blocage, puis doublé à chaque série d'erreurs
  BLOCAGE_MAX_MIN: 1440,     // plafond : 24 h
  SESSION_JOURS: 120,
};

const ASSOCIES = [
  { nom: 'Léo', holding: 'LF CONSULTING', col: 'partLeo' },
  { nom: 'Robinson', holding: 'RB CONSULTING', col: 'partRob' },
];
const NOMS = ASSOCIES.map(a => a.nom);
const PAYEURS = ['MIZ VISUEL', 'Léo', 'Robinson'];
const TYPES = ['Facture', 'Dépense', 'Sortie'];
const SORTIES = ['Facture holding', 'Remboursement de frais'];

const COULEURS = {
  noir: '#000000', surface: '#0D0D0D', surface2: '#141414', trait: '#232323',
  texte1: '#D9D4CB', texte2: '#8C877F', texte3: '#55524D',
  ambre: '#D98A1E', vert: '#4FA868', alerte: '#E0402E', bleu: '#3F8FD2',
};
const POLICE = 'Archivo';
const POLICE_CHIFFRES = 'JetBrains Mono';
const FORMAT_EURO = '#,##0.00 "€";-#,##0.00 "€";"—"';

const ONGLETS = { SYNTHESE: 'Synthèse', OPERATIONS: 'Opérations', CATEGORIES: 'Catégories' };

const COLS_OPS = [
  { k: 'id', t: 'ID', l: 120 },
  { k: 'date', t: 'Date', l: 95 },
  { k: 'type', t: 'Type', l: 90 },
  { k: 'tiers', t: 'Client / fournisseur', l: 180 },
  { k: 'libelle', t: 'Libellé', l: 230 },
  { k: 'categorie', t: 'Catégorie', l: 160 },
  { k: 'ht', t: 'Montant HT', l: 110 },
  { k: 'tva', t: 'TVA', l: 90 },
  { k: 'ttc', t: 'Montant TTC', l: 110 },
  { k: 'partLeo', t: 'Part Léo (HT)', l: 110 },
  { k: 'partRob', t: 'Part Robinson (HT)', l: 130 },
  { k: 'payePar', t: 'Payé par', l: 110 },
  { k: 'pour', t: 'Sortie : pour', l: 110 },
  { k: 'comment', t: 'Sortie : comment', l: 170 },
  { k: 'justif', t: 'Justificatif', l: 100 },
  { k: 'plStatut', t: 'Pennylane', l: 110 },
  { k: 'plRef', t: 'Pennylane : réf.', l: 160 },
  { k: 'note', t: 'Note', l: 220 },
  { k: 'saisiPar', t: 'Saisi par', l: 90 },
  { k: 'saisiLe', t: 'Saisi le', l: 130 },
];
const C = {};
COLS_OPS.forEach((c, i) => C[c.k] = i);
const lettre_ = k => String.fromCharCode(65 + C[k]);

const CATEGORIES_DEFAUT = [
  ['Prestation', 'Facture'], ['Location de matériel', 'Facture'], ['Autre recette', 'Facture'],
  ['Matériel', 'Dépense'], ['Location de matériel', 'Dépense'], ['Sous-traitance', 'Dépense'],
  ['Carburant / péage', 'Dépense'], ['Train / avion', 'Dépense'], ['Repas', 'Dépense'], ['Hébergement', 'Dépense'],
  ['Logiciels / abonnements', 'Dépense'], ['Téléphone / internet', 'Dépense'], ['Comptable / banque', 'Dépense'],
  ['Autre dépense', 'Dépense'],
];

// ======================================================================
//  MENU DU SHEET
// ======================================================================
function onOpen() {
  SpreadsheetApp.getUi().createMenu('MIZ VISUEL')
    .addItem('1 · Installer / remettre en forme', 'installer')
    .addItem('2 · Codes d\'accès de l\'app', 'definirCodes')
    .addItem('3 · Connecter Pennylane (facultatif)', 'connecterPennylane')
    .addSeparator()
    .addItem('Mettre à jour la synthèse', 'construireSynthese')
    .addItem('À propos', 'aPropos')
    .addToUi();
}

function aPropos() {
  const p = PropertiesService.getScriptProperties();
  SpreadsheetApp.getUi().alert('MIZ VISUEL ' + MIZ.VERSION,
    'App : ' + MIZ.APP_URL + '\n\nPennylane MIZ VISUEL : ' + (p.getProperty('PL_MIZ') ? 'connecté' : 'non connecté') +
    '\nCodes : ' + NOMS.map(n => n + (p.getProperty('CODE_' + cleUtil_(n)) ? ' ✓' : ' (pas de code)')).join(' · '),
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// ======================================================================
//  INSTALLATION / MISE EN FORME
// ======================================================================
function installer() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetLocale('fr_FR');
  ss.setSpreadsheetTimeZone(MIZ.FUSEAU);
  if (/^(Sans titre|Untitled)/.test(ss.getName())) ss.rename('MIZ VISUEL — Comptes');

  // Version 1 : on met de côté l'ancien onglet Opérations s'il n'a pas les bonnes colonnes,
  // et on retire les onglets qui n'existent plus.
  const ancien = ss.getSheetByName(ONGLETS.OPERATIONS);
  if (ancien) {
    const entetes = ancien.getRange(2, 1, 1, Math.max(1, ancien.getLastColumn())).getValues()[0].map(String);
    if (entetes.join('|') !== COLS_OPS.map(c => c.t).join('|') && entetes.some(Boolean)) {
      if (derniereLigne_(ancien) >= MIZ.PREMIERE_LIGNE) ancien.setName('Ancien — Opérations v1');
      else ss.deleteSheet(ancien);
    }
  }
  ['À classer', 'Clés de partage', 'Entités'].forEach(n => {
    const sh = ss.getSheetByName(n);
    if (sh && (n !== 'À classer' || derniereLigne_(sh) < MIZ.PREMIERE_LIGNE)) ss.deleteSheet(sh);
  });
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));

  // Catégories
  let cat = ss.getSheetByName(ONGLETS.CATEGORIES);
  const catNeuf = !cat;
  if (cat && cat.getRange(2, 2).getValue() === 'Type' && cat.getRange(3, 2).getValue() !== '') {
    // anciennes catégories (Dépense / Recette) : on garde les dépenses, on renomme Recette en Facture
    const n = derniereLigne_(cat);
    const vals = cat.getRange(3, 1, n - 2, 2).getValues().map(v => [v[0], v[1] === 'Recette' ? 'Facture' : v[1]]);
    cat.getRange(3, 1, vals.length, 2).setValues(vals);
  }
  cat = feuille_(ONGLETS.CATEGORIES);
  preparerTableau_(cat, 'CATÉGORIES', 'Ajoute ou renomme librement. Type : Facture ou Dépense.',
    [{ t: 'Catégorie', l: 220 }, { t: 'Type', l: 110 }]);
  if (catNeuf || derniereLigne_(cat) < MIZ.PREMIERE_LIGNE) cat.getRange(3, 1, CATEGORIES_DEFAUT.length, 2).setValues(CATEGORIES_DEFAUT);
  mettreEnForme_(cat, 2, 60);
  cat.getRange(3, 2, 60, 1).setDataValidation(liste_(['Facture', 'Dépense']));

  // Opérations
  const ops = feuille_(ONGLETS.OPERATIONS);
  preparerTableau_(ops, 'OPÉRATIONS', 'Factures, dépenses et sorties d\'argent, avec la part de Léo et de Robinson (HT). Saisis dans l\'app ou ici.', COLS_OPS);
  const n = Math.max(derniereLigne_(ops), 500);
  mettreEnForme_(ops, COLS_OPS.length, n);
  formaterOperations_(ops, n);

  construireSynthese();

  [ONGLETS.SYNTHESE, ONGLETS.OPERATIONS, ONGLETS.CATEGORIES].forEach((nom, i) => { ss.setActiveSheet(ss.getSheetByName(nom)); ss.moveActiveSheet(i + 1); });
  ss.getSheetByName(ONGLETS.SYNTHESE).setTabColor(COULEURS.ambre);
  ss.getSheetByName(ONGLETS.OPERATIONS).setTabColor(COULEURS.texte1);
  ss.getSheetByName(ONGLETS.CATEGORIES).setTabColor(COULEURS.texte3);
  ss.getSheets().forEach(sh => { if (sh.getLastRow() === 0 && Object.values(ONGLETS).indexOf(sh.getName()) < 0) ss.deleteSheet(sh); });
  ss.setActiveSheet(ss.getSheetByName(ONGLETS.SYNTHESE));

  SpreadsheetApp.getUi().alert('MIZ VISUEL ' + MIZ.VERSION + ' installé',
    'Le Sheet est prêt.\n\nSi ce n\'est pas déjà fait :\n2 · Codes d\'accès de l\'app\nPuis Déployer > Gérer les déploiements > Nouvelle version.',
    SpreadsheetApp.getUi().ButtonSet.OK);
}

function liste_(vals) {
  return SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(false).build();
}

function formaterOperations_(ops, n) {
  const r = (k, nb) => ops.getRange(3, C[k] + 1, n, nb || 1);
  r('id').setFontFamily(POLICE_CHIFFRES).setFontColor(COULEURS.texte3).setFontSize(9);
  r('date').setNumberFormat('dd/mm/yyyy').setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build());
  r('ht', 5).setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
  r('ht').setFontWeight('bold');
  r('partLeo', 2).setFontColor(COULEURS.texte1);
  r('saisiLe').setNumberFormat('dd/mm/yyyy hh:mm').setFontColor(COULEURS.texte3);
  r('saisiPar').setFontColor(COULEURS.texte3);
  r('plRef').setFontColor(COULEURS.texte3).setFontFamily(POLICE_CHIFFRES).setFontSize(9);
  r('type').setDataValidation(liste_(TYPES));
  r('payePar').setDataValidation(liste_(PAYEURS));
  r('pour').setDataValidation(liste_(NOMS));
  r('comment').setDataValidation(liste_(SORTIES));
  r('plStatut').setDataValidation(liste_(['Envoyé', 'Erreur', 'Non']));
  r('categorie').setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInRange(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ONGLETS.CATEGORIES).getRange('A3:A200'), true).setAllowInvalid(true).build());

  const T = '$' + lettre_('type') + '3';
  const regle = (f, couleur, plages, fond) => {
    const b = SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied(f).setFontColor(couleur).setRanges(plages);
    if (fond) b.setBackground(fond);
    return b.build();
  };
  const texte = (plage, t, couleur) => SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(t).setFontColor(couleur).setBold(true).setRanges([plage]).build();
  ops.setConditionalFormatRules([
    regle('=' + T + '="Facture"', COULEURS.vert, [r('type'), r('ht')]),
    regle('=' + T + '="Sortie"', COULEURS.bleu, [r('type'), r('ht')]),
    // la somme des parts doit faire le montant HT (factures et dépenses)
    regle('=AND(OR(' + T + '="Facture",' + T + '="Dépense"),ABS($' + lettre_('partLeo') + '3+$' + lettre_('partRob') + '3-$' + lettre_('ht') + '3)>0.01)',
      COULEURS.alerte, [r('partLeo', 2)], '#3A1612'),
    texte(r('plStatut'), 'Envoyé', COULEURS.vert),
    texte(r('plStatut'), 'Erreur', COULEURS.alerte),
    texte(r('plStatut'), 'Non', COULEURS.texte3),
  ]);
}

function construireSynthese() {
  const sh = feuille_(ONGLETS.SYNTHESE);
  sh.clear();
  sh.getImages().forEach(i => i.remove());
  sh.getBandings().forEach(b => b.remove());
  sh.clearConditionalFormatRules();
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).clearDataValidations();
  [24, 250, 160, 160, 160, 24].forEach((l, i) => sh.setColumnWidth(i + 1, l));
  if (sh.getMaxRows() < 80) sh.insertRowsAfter(sh.getMaxRows(), 80 - sh.getMaxRows());
  if (sh.getMaxColumns() > 6) sh.deleteColumns(7, sh.getMaxColumns() - 6);
  if (sh.getMaxColumns() < 6) sh.insertColumnsAfter(sh.getMaxColumns(), 6 - sh.getMaxColumns());
  sh.getRange(1, 1, sh.getMaxRows(), 6).setBackground(COULEURS.noir).setFontColor(COULEURS.texte1)
    .setFontFamily(POLICE).setFontSize(11).setVerticalAlignment('middle');
  sh.setHiddenGridlines(true);

  sh.setRowHeight(1, 18); sh.setRowHeight(2, 70); sh.setRowHeight(3, 24);
  try {
    const img = sh.insertImage(MIZ.LOGO_URL, 2, 2);
    const h = 60, ratio = img.getWidth() / img.getHeight();
    img.setHeight(h).setWidth(Math.round(h * ratio)).setAnchorCellXOffset(4).setAnchorCellYOffset(5);
  } catch (e) {
    sh.getRange('B2').setValue('MIZ VISUEL').setFontSize(28).setFontWeight('bold');
  }
  sh.getRange('C2:E2').merge().setValue('LA CAGNOTTE DE CHACUN\nDANS MIZ VISUEL').setHorizontalAlignment('right')
    .setFontColor(COULEURS.texte2).setFontSize(10).setWrap(true);
  sh.getRange('B3:E3').setBorder(null, null, true, null, null, null, COULEURS.ambre, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  const O = "'" + ONGLETS.OPERATIONS + "'!";
  const L = k => O + '$' + lettre_(k) + '$3:$' + lettre_(k);
  const regles = [];
  const euro = rg => rg.setNumberFormat(FORMAT_EURO).setFontFamily(POLICE_CHIFFRES).setHorizontalAlignment('right');
  let r = 5;

  // ---- CAGNOTTES (depuis le début)
  titreSection_(sh, r, 'CAGNOTTES', 'Ce que chacun a dans MIZ VISUEL, depuis le début (montants HT).'); r += 2;
  enteteLigne_(sh, r, ['', 'Léo', 'Robinson', 'Total']); r++;
  const lignes = [
    ['Factures (sa part)', a => '=SUMIFS(' + L(a.col) + ',' + L('type') + ',"Facture")'],
    ['Dépenses (sa part)', a => '=-SUMIFS(' + L(a.col) + ',' + L('type') + ',"Dépense")'],
    ['Remonté dans sa holding', a => '=-SUMIFS(' + L('ht') + ',' + L('type') + ',"Sortie",' + L('pour') + ',"' + a.nom + '",' + L('comment') + ',"Facture holding")'],
  ];
  const debut = r;
  lignes.forEach(([lib, f]) => {
    sh.getRange(r, 2).setValue(lib).setFontColor(COULEURS.texte2);
    ASSOCIES.forEach((a, i) => euro(sh.getRange(r, 3 + i).setFormula(f(a))));
    euro(sh.getRange(r, 5).setFormula('=C' + r + '+D' + r));
    ligneCarte_(sh, r); r++;
  });
  sh.getRange(r, 2).setValue('DANS MIZ VISUEL').setFontWeight('bold').setFontColor(COULEURS.ambre);
  for (let c = 3; c <= 5; c++) {
    const l = String.fromCharCode(64 + c);
    euro(sh.getRange(r, c).setFormula('=SUM(' + l + debut + ':' + l + (r - 1) + ')')).setFontWeight('bold').setFontSize(14);
  }
  ligneCarte_(sh, r); sh.setRowHeight(r, 40);
  sh.getRange(r, 2, 1, 4).setBorder(true, null, true, null, null, null, COULEURS.ambre, SpreadsheetApp.BorderStyle.SOLID);
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(-0.004).setFontColor(COULEURS.alerte).setRanges([sh.getRange(r, 3, 1, 3)]).build());
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0.004).setFontColor(COULEURS.vert).setRanges([sh.getRange(r, 3, 1, 3)]).build());
  r += 2;

  // ---- FRAIS PERSO
  titreSection_(sh, r, 'FRAIS PAYÉS DE SA POCHE', 'Dépenses payées perso (TTC) que MIZ VISUEL doit rembourser.'); r += 2;
  enteteLigne_(sh, r, ['', 'Léo', 'Robinson', 'Total']); r++;
  const dF = r;
  [['Avancé', a => '=SUMIFS(' + L('ttc') + ',' + L('type') + ',"Dépense",' + L('payePar') + ',"' + a.nom + '")'],
   ['Déjà remboursé', a => '=-SUMIFS(' + L('ttc') + ',' + L('type') + ',"Sortie",' + L('pour') + ',"' + a.nom + '",' + L('comment') + ',"Remboursement de frais")']]
    .forEach(([lib, f]) => {
      sh.getRange(r, 2).setValue(lib).setFontColor(COULEURS.texte2);
      ASSOCIES.forEach((a, i) => euro(sh.getRange(r, 3 + i).setFormula(f(a))));
      euro(sh.getRange(r, 5).setFormula('=C' + r + '+D' + r));
      ligneCarte_(sh, r); r++;
    });
  sh.getRange(r, 2).setValue('MIZ VISUEL LUI DOIT').setFontWeight('bold').setFontColor(COULEURS.ambre);
  for (let c = 3; c <= 5; c++) {
    const l = String.fromCharCode(64 + c);
    euro(sh.getRange(r, c).setFormula('=SUM(' + l + dF + ':' + l + (r - 1) + ')')).setFontWeight('bold');
  }
  ligneCarte_(sh, r);
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0.004).setFontColor(COULEURS.ambre).setRanges([sh.getRange(r, 3, 1, 3)]).build());
  r += 2;

  // ---- ANNÉE
  titreSection_(sh, r, 'SUR L\'ANNÉE', 'Factures et dépenses de l\'année choisie (HT).');
  sh.getRange(r, 4).setValue('Année').setFontColor(COULEURS.texte3).setHorizontalAlignment('right');
  sh.getRange(r, 5).setValue(new Date().getFullYear()).setNumberFormat('0').setFontSize(18).setFontWeight('bold')
    .setFontColor(COULEURS.ambre).setHorizontalAlignment('right')
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['2026', '2027', '2028', '2029', '2030'], true).build());
  const an = '(IFERROR(YEAR(' + L('date') + '),0)=$E$' + r + ')';
  r += 2;
  enteteLigne_(sh, r, ['', 'Léo', 'Robinson', 'Total']); r++;
  const dA = r;
  [['Factures', 'Facture', 1], ['Dépenses', 'Dépense', -1]].forEach(([lib, type, signe]) => {
    sh.getRange(r, 2).setValue(lib).setFontColor(COULEURS.texte2);
    ASSOCIES.forEach((a, i) => euro(sh.getRange(r, 3 + i).setFormula('=' + (signe < 0 ? '-' : '') + 'SUMPRODUCT((' + L('type') + '="' + type + '")*' + an + '*' + L(a.col) + ')')));
    euro(sh.getRange(r, 5).setFormula('=C' + r + '+D' + r));
    ligneCarte_(sh, r); r++;
  });
  sh.getRange(r, 2).setValue('RÉSULTAT').setFontWeight('bold');
  for (let c = 3; c <= 5; c++) {
    const l = String.fromCharCode(64 + c);
    euro(sh.getRange(r, c).setFormula('=SUM(' + l + dA + ':' + l + (r - 1) + ')')).setFontWeight('bold');
  }
  ligneCarte_(sh, r);
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberLessThan(-0.004).setFontColor(COULEURS.alerte).setRanges([sh.getRange(r, 3, 1, 3)]).build());
  regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0.004).setFontColor(COULEURS.vert).setRanges([sh.getRange(r, 3, 1, 3)]).build());
  r += 2;

  // ---- DÉPENSES PAR CATÉGORIE (année)
  titreSection_(sh, r, 'DÉPENSES PAR CATÉGORIE', 'Sur l\'année choisie (HT).'); r += 2;
  enteteLigne_(sh, r, ['Catégorie', 'Léo', 'Robinson', 'Total']); r++;
  const cats = lireCategories_().filter(c => c.type === 'Dépense').map(c => c.nom);
  const dC = r;
  cats.forEach(nom => {
    sh.getRange(r, 2).setValue(nom);
    ASSOCIES.forEach((a, i) => euro(sh.getRange(r, 3 + i).setFormula('=SUMPRODUCT((' + L('type') + '="Dépense")*' + an + '*(' + L('categorie') + '=$B' + r + ')*' + L(a.col) + ')')));
    euro(sh.getRange(r, 5).setFormula('=C' + r + '+D' + r)).setFontWeight('bold');
    ligneCarte_(sh, r); r++;
  });
  if (cats.length) {
    sh.getRange(r, 2).setValue('TOTAL').setFontWeight('bold').setFontColor(COULEURS.ambre);
    for (let c = 3; c <= 5; c++) {
      const l = String.fromCharCode(64 + c);
      euro(sh.getRange(r, c).setFormula('=SUM(' + l + dC + ':' + l + (r - 1) + ')')).setFontWeight('bold').setFontColor(COULEURS.ambre);
    }
    sh.getRange(r, 2, 1, 4).setBorder(true, null, null, null, null, null, COULEURS.ambre, SpreadsheetApp.BorderStyle.SOLID);
    r++;
  }
  r += 1;

  // ---- À FAIRE
  titreSection_(sh, r, 'À FAIRE', ''); r += 2;
  [['Dépenses sans justificatif', '=COUNTIFS(' + L('type') + ',"Dépense",' + L('justif') + ',"")'],
   ['Envois Pennylane en erreur', '=COUNTIF(' + L('plStatut') + ',"Erreur")']].forEach(([lib, f]) => {
    sh.getRange(r, 2, 1, 2).merge().setValue(lib);
    sh.getRange(r, 5).setFormula(f).setFontFamily(POLICE_CHIFFRES).setFontWeight('bold').setHorizontalAlignment('right');
    regles.push(SpreadsheetApp.newConditionalFormatRule().whenNumberGreaterThan(0).setFontColor(COULEURS.ambre).setRanges([sh.getRange(r, 5)]).build());
    ligneCarte_(sh, r); r++;
  });
  r += 1;
  sh.getRange(r, 2, 1, 4).merge().setValue('MIZ VISUEL ' + MIZ.VERSION + ' · app : ' + MIZ.APP_URL).setFontColor(COULEURS.texte3).setFontSize(9);

  sh.setConditionalFormatRules(regles);
  sh.setFrozenRows(3);
}

// ---------------------------------------------------------------- aides de mise en forme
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
  sh.getRange(1, 1, 1, Math.min(3, cols.length)).merge();
  sh.getRange(1, 1).setValue(titre);
  if (cols.length > 3) sh.getRange(1, 4, 1, cols.length - 3).merge().setValue(aide);
  else sh.getRange(1, 1).setNote(aide);
  sh.getRange(1, 1, 1, cols.length).setBackground(COULEURS.noir).setFontFamily(POLICE).setVerticalAlignment('middle');
  sh.getRange(1, 1).setFontSize(16).setFontWeight('bold').setFontColor(COULEURS.texte1);
  if (cols.length > 3) sh.getRange(1, 4).setFontSize(9).setFontColor(COULEURS.texte3).setWrap(true);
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
  sh.getBandings().forEach(b => b.remove());
  sh.getRange(3, 1, n, nbCols).setFontFamily(POLICE).setFontSize(10).setFontColor(COULEURS.texte1).setVerticalAlignment('middle');
  sh.getRange(2, 1, n + 1, nbCols).applyRowBanding(SpreadsheetApp.BandingTheme.GREY, true, false)
    .setHeaderRowColor(COULEURS.surface2).setFirstRowColor(COULEURS.surface).setSecondRowColor(COULEURS.noir);
  sh.setRowHeightsForced(3, n, 26);
  const reste = sh.getMaxRows() - (n + 2);
  if (reste > 0) sh.getRange(n + 3, 1, reste, nbCols).setBackground(COULEURS.noir);
}

function titreSection_(sh, r, titre, aide) {
  sh.getRange(r, 2).setValue(titre).setFontSize(13).setFontWeight('bold').setFontColor(COULEURS.texte1);
  if (aide) sh.getRange(r + 1, 2, 1, 4).merge().setValue(aide).setFontSize(9).setFontColor(COULEURS.texte3);
  sh.setRowHeight(r, 30);
}

function enteteLigne_(sh, r, titres) {
  sh.getRange(r, 2, 1, titres.length).setValues([titres]).setFontColor(COULEURS.ambre).setFontWeight('bold').setFontSize(9)
    .setBackground(COULEURS.surface2);
  sh.getRange(r, 3, 1, titres.length - 1).setHorizontalAlignment('right');
  sh.setRowHeight(r, 26);
}

function ligneCarte_(sh, r) {
  sh.getRange(r, 2, 1, 4).setBackground(COULEURS.surface)
    .setBorder(null, null, true, null, null, null, COULEURS.trait, SpreadsheetApp.BorderStyle.SOLID);
  sh.setRowHeight(r, 32);
}

// ======================================================================
//  CODES D'ACCÈS ET PENNYLANE (depuis le menu)
// ======================================================================
function definirCodes() {
  const ui = SpreadsheetApp.getUi();
  const p = PropertiesService.getScriptProperties();
  NOMS.forEach(u => {
    const rep = ui.prompt('Code d\'accès de ' + u,
      'Choisis un code de 4 chiffres pour ' + u + ' (laisser vide pour ne pas changer).', ui.ButtonSet.OK_CANCEL);
    if (rep.getSelectedButton() !== ui.Button.OK) return;
    const code = rep.getResponseText().trim();
    if (!code) return;
    if (!/^\d{4}$/.test(code)) { ui.alert('Le code doit faire exactement 4 chiffres. Rien n\'a été changé pour ' + u + '.'); return; }
    const sel = Utilities.getUuid();
    p.setProperty('CODE_' + cleUtil_(u), JSON.stringify({ sel: sel, h: hacher_(sel + code) }));
    p.deleteProperty('ESSAIS_' + cleUtil_(u));
    const sessions = lireSessions_();
    Object.keys(sessions).forEach(k => { if (sessions[k].u === u) delete sessions[k]; });
    ecrireSessions_(sessions);
  });
  ui.alert('Codes enregistrés.');
}

function connecterPennylane() {
  const ui = SpreadsheetApp.getUi();
  const p = PropertiesService.getScriptProperties();
  const deja = p.getProperty('PL_MIZ') ? ' (déjà connecté : laisse vide pour garder)' : '';
  const rep = ui.prompt('Pennylane — MIZ VISUEL',
    'Colle le jeton API de MIZ VISUEL' + deja + '.\nPennylane > Paramètres > Connectivité > Développeurs > Générer un jeton.\n' +
    'Droits : fournisseurs, factures fournisseurs, pièces jointes (file attachments).\nÉcris SUPPRIMER pour déconnecter.', ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const t = rep.getResponseText().trim();
  if (!t) return;
  if (t === 'SUPPRIMER') { p.deleteProperty('PL_MIZ'); ui.alert('Pennylane déconnecté.'); return; }
  p.setProperty('PL_MIZ', t);
  try { plAppel_('get', '/me'); ui.alert('Connexion Pennylane OK.'); }
  catch (e) { ui.alert('Le jeton est enregistré mais Pennylane répond une erreur.\n\n' + e.message); }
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
    if (req.action === 'connexion') rep = connexion_(req.utilisateur, req.code);
    else rep = executer_(req, verifierSession_(req.session));
  } catch (err) {
    rep = { ok: false, erreur: err.message || String(err) };
  }
  return ContentService.createTextOutput(JSON.stringify(rep)).setMimeType(ContentService.MimeType.JSON);
}

function executer_(req, util) {
  switch (req.action) {
    case 'etat': return Object.assign({ ok: true, utilisateur: util }, lireEtat_());
    case 'ajouter': return avecVerrou_(() => ajouterOperation_(req.op, req.justificatif, util, req.envoyerPennylane));
    case 'modifier': return avecVerrou_(() => modifierOperation_(req.id, req.op));
    case 'supprimer': return avecVerrou_(() => supprimerOperation_(req.id));
    case 'justificatif': return avecVerrou_(() => ajouterJustificatif_(req.id, req.justificatif, req.envoyerPennylane));
    case 'envoyerPennylane': return avecVerrou_(() => envoyerPennylane_(req.id));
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
  if (NOMS.indexOf(utilisateur) < 0) throw new Error('Utilisateur inconnu.');
  const p = PropertiesService.getScriptProperties();
  const k = cleUtil_(utilisateur);
  const brut = p.getProperty('CODE_' + k);
  if (!brut) throw new Error('Aucun code pour ' + utilisateur + '. Dans le Sheet : menu MIZ VISUEL > Codes d\'accès.');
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
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : '';
}
function num_(v) { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; }
function arrondi_(n) { return Math.round(n * 100) / 100; }

function lireOperations_() {
  const sh = feuille_(ONGLETS.OPERATIONS);
  const n = derniereLigne_(sh);
  if (n < MIZ.PREMIERE_LIGNE) return [];
  return sh.getRange(MIZ.PREMIERE_LIGNE, 1, n - MIZ.PREMIERE_LIGNE + 1, COLS_OPS.length).getValues()
    .filter(v => v[C.id] !== '')
    .map(v => ({
      id: String(v[C.id]), date: fmtDate_(v[C.date]), type: v[C.type], tiers: v[C.tiers], libelle: v[C.libelle],
      categorie: v[C.categorie], ht: num_(v[C.ht]), tva: num_(v[C.tva]), ttc: num_(v[C.ttc]),
      partLeo: num_(v[C.partLeo]), partRob: num_(v[C.partRob]), payePar: v[C.payePar], pour: v[C.pour], comment: v[C.comment],
      justif: v[C.justif] ? 'oui' : '', plStatut: v[C.plStatut], plRef: String(v[C.plRef] || ''), note: v[C.note], saisiPar: v[C.saisiPar],
    }));
}

function lireCategories_() {
  const sh = feuille_(ONGLETS.CATEGORIES);
  const n = derniereLigne_(sh);
  if (n < 3) return CATEGORIES_DEFAUT.map(c => ({ nom: c[0], type: c[1] }));
  return sh.getRange(3, 1, n - 2, 2).getValues().filter(v => v[0] !== '').map(v => ({ nom: v[0], type: v[1] || 'Dépense' }));
}

function lireEtat_() {
  return {
    version: MIZ.VERSION,
    categories: lireCategories_(),
    operations: lireOperations_(),
    pennylane: !!PropertiesService.getScriptProperties().getProperty('PL_MIZ'),
    sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
  };
}

// ---------------------------------------------------------------- écriture
function nouvelId_() {
  return 'OP-' + Utilities.formatDate(new Date(), MIZ.FUSEAU, 'yyMMdd') + '-' + Utilities.getUuid().slice(0, 4).toUpperCase();
}

function valider_(op) {
  if (TYPES.indexOf(op.type) < 0) throw new Error('Type inconnu.');
  if (!(num_(op.ht) > 0)) throw new Error('Le montant doit être supérieur à 0.');
  if (!versDate_(op.date)) throw new Error('Date invalide.');
  if (op.type === 'Sortie') {
    if (NOMS.indexOf(op.pour) < 0) throw new Error('Choisis pour qui est la sortie.');
    if (SORTIES.indexOf(op.comment) < 0) throw new Error('Choisis le type de sortie.');
  } else {
    if (Math.abs(num_(op.partLeo) + num_(op.partRob) - num_(op.ht)) > 0.011) throw new Error('Les parts doivent faire le montant HT.');
    if (op.type === 'Dépense' && PAYEURS.indexOf(op.payePar) < 0) throw new Error('Choisis qui a payé.');
  }
}

function ligneDepuisOp_(op, util, existante) {
  const v = existante ? existante.slice() : new Array(COLS_OPS.length).fill('');
  const ht = arrondi_(num_(op.ht));
  const tva = op.type === 'Sortie' && op.comment === 'Remboursement de frais' ? 0 : arrondi_(num_(op.tva));
  v[C.date] = versDate_(op.date);
  v[C.type] = op.type;
  v[C.tiers] = op.tiers || '';
  v[C.libelle] = op.libelle || '';
  v[C.categorie] = op.type === 'Sortie' ? '' : (op.categorie || '');
  v[C.ht] = ht; v[C.tva] = tva; v[C.ttc] = arrondi_(ht + tva);
  if (op.type === 'Sortie') {
    v[C.partLeo] = ''; v[C.partRob] = '';
    v[C.payePar] = ''; v[C.pour] = op.pour; v[C.comment] = op.comment;
    if (!op.tiers) v[C.tiers] = op.comment === 'Facture holding' ? (ASSOCIES.filter(a => a.nom === op.pour)[0].holding) : op.pour;
  } else {
    v[C.partLeo] = arrondi_(num_(op.partLeo)); v[C.partRob] = arrondi_(ht - arrondi_(num_(op.partLeo)));
    v[C.payePar] = op.type === 'Dépense' ? op.payePar : ''; v[C.pour] = ''; v[C.comment] = '';
  }
  v[C.note] = op.note || '';
  if (!existante) {
    v[C.saisiPar] = util; v[C.saisiLe] = new Date();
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
  const ligne = derniereLigne_(sh) + 1;
  if (sh.getMaxRows() < ligne + 5) sh.insertRowsAfter(sh.getMaxRows(), 100);
  sh.getRange(ligne, 1, 1, v.length).setValues([v]);
  if (justificatif && justificatif.base64) {
    const r = ajouterJustificatif_(v[C.id], justificatif, envoyerPl);
    return { ok: true, id: v[C.id], message: r.message };
  }
  return { ok: true, id: v[C.id], message: 'Enregistré.' };
}

function modifierOperation_(id, op) {
  valider_(op);
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const rg = sh.getRange(ligne, 1, 1, COLS_OPS.length);
  const ancienne = rg.getValues()[0];
  const lien = sh.getRange(ligne, C.justif + 1).getFormula();
  const v = ligneDepuisOp_(op, '', ancienne);
  rg.setValues([v]);
  if (lien) sh.getRange(ligne, C.justif + 1).setFormula(lien);
  return { ok: true, id: id, message: 'Modifié.' };
}

function supprimerOperation_(id) {
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  feuille_(ONGLETS.OPERATIONS).deleteRow(ligne);
  return { ok: true, message: 'Supprimé.' };
}

function dossierJustifs_() {
  const it = DriveApp.getFoldersByName(MIZ.DOSSIER_JUSTIFS);
  if (it.hasNext()) return it.next();
  const parents = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents();
  return parents.hasNext() ? parents.next().createFolder(MIZ.DOSSIER_JUSTIFS) : DriveApp.createFolder(MIZ.DOSSIER_JUSTIFS);
}

function ajouterJustificatif_(id, justificatif, envoyerPl) {
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const v = sh.getRange(ligne, 1, 1, COLS_OPS.length).getValues()[0];
  const nom = [fmtDate_(v[C.date]), v[C.type], String(v[C.tiers] || v[C.libelle] || '').replace(/[^\wÀ-ÿ \-]/g, '').slice(0, 40),
    arrondi_(num_(v[C.ttc])).toFixed(2).replace('.', ',') + ' EUR', id].join(' - ') + '.pdf';
  const fichier = dossierJustifs_().createFile(Utilities.newBlob(Utilities.base64Decode(justificatif.base64), 'application/pdf', nom));
  sh.getRange(ligne, C.justif + 1).setFormula('=HYPERLINK("' + fichier.getUrl() + '","Voir")');
  SpreadsheetApp.flush();
  if (envoyerPl && v[C.type] === 'Dépense') {
    try { envoyerPennylane_(id); return { ok: true, message: 'Enregistré et envoyé à Pennylane.' }; }
    catch (e) { return { ok: true, message: 'Enregistré. Pennylane a refusé : ' + e.message }; }
  }
  return { ok: true, message: 'Enregistré avec le justificatif.' };
}

// ======================================================================
//  PENNYLANE (MIZ VISUEL)
// ======================================================================
function plAppel_(methode, chemin, corps, multipart) {
  const jeton = PropertiesService.getScriptProperties().getProperty('PL_MIZ');
  if (!jeton) throw new Error('Pennylane non connecté (menu MIZ VISUEL > Connecter Pennylane).');
  const options = { method: methode, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + jeton, Accept: 'application/json' } };
  if (corps) {
    if (multipart) options.payload = corps;
    else { options.contentType = 'application/json'; options.payload = JSON.stringify(corps); }
  }
  const rep = UrlFetchApp.fetch(MIZ.PENNYLANE + chemin, options);
  const statut = rep.getResponseCode(), texte = rep.getContentText();
  if (statut >= 300) {
    let msg = texte;
    try { const j = JSON.parse(texte); msg = j.message || j.error || (j.errors && JSON.stringify(j.errors)) || texte; } catch (e) { /* texte brut */ }
    throw new Error('Pennylane ' + statut + ' : ' + String(msg).slice(0, 300));
  }
  return texte ? JSON.parse(texte) : {};
}

function trouverFournisseur_(nom) {
  nom = String(nom || '').trim() || 'Divers';
  const p = PropertiesService.getScriptProperties();
  const cle = 'FOURN_' + hacher_(nom.toLowerCase()).slice(0, 16);
  const connu = p.getProperty(cle);
  if (connu) return +connu;
  let id = null;
  try {
    const rep = plAppel_('get', '/suppliers?limit=100&filter=' + encodeURIComponent(JSON.stringify([{ field: 'name', operator: 'eq', value: nom }])));
    const f = (rep.items || []).filter(s => String(s.name || '').toLowerCase() === nom.toLowerCase())[0];
    if (f) id = f.id;
  } catch (e) { /* filtre non pris en charge : on crée */ }
  if (!id) id = plAppel_('post', '/suppliers', { name: nom }).id;
  p.setProperty(cle, String(id));
  return id;
}

function codeTva_(ht, tva) {
  if (!(tva > 0) || !(ht > 0)) return 'exempt';
  const taux = tva / ht * 100;
  const connus = [[20, 'FR_200'], [10, 'FR_100'], [5.5, 'FR_55'], [2.1, 'FR_21']];
  connus.sort((a, b) => Math.abs(a[0] - taux) - Math.abs(b[0] - taux));
  return connus[0][1];
}

function envoyerPennylane_(id) {
  const ligne = trouverLigne_(id);
  if (ligne < 0) throw new Error('Opération introuvable.');
  const sh = feuille_(ONGLETS.OPERATIONS);
  const v = sh.getRange(ligne, 1, 1, COLS_OPS.length).getValues()[0];
  const m = sh.getRange(ligne, C.justif + 1).getFormula().match(/\/d\/([\w-]+)/) || sh.getRange(ligne, C.justif + 1).getFormula().match(/id=([\w-]+)/);
  if (v[C.type] !== 'Dépense') throw new Error('Seules les dépenses partent dans Pennylane.');
  if (!m) throw new Error('Pas de justificatif sur cette dépense.');
  try {
    const piece = plAppel_('post', '/file_attachments', { file: DriveApp.getFileById(m[1]).getBlob() }, true);
    const ht = arrondi_(num_(v[C.ht])), tva = arrondi_(num_(v[C.tva])), ttc = arrondi_(ht + tva);
    const date = fmtDate_(v[C.date]);
    const facture = plAppel_('post', '/supplier_invoices/import', {
      file_attachment_id: piece.id,
      supplier_id: trouverFournisseur_(v[C.tiers] || v[C.libelle]),
      date: date, deadline: date, invoice_number: id,
      label: String(v[C.libelle] || '').slice(0, 200),
      currency_amount_before_tax: ht.toFixed(2), currency_tax: tva.toFixed(2), currency_amount: ttc.toFixed(2),
      invoice_lines: [{ label: String(v[C.categorie] || v[C.libelle] || 'Dépense').slice(0, 200),
        currency_amount: ttc.toFixed(2), currency_tax: tva.toFixed(2), vat_rate: codeTva_(ht, tva) }],
    });
    sh.getRange(ligne, C.plStatut + 1, 1, 2).setValues([['Envoyé', String(facture.id || '')]]);
    return { ok: true, message: 'Envoyé à Pennylane.' };
  } catch (e) {
    sh.getRange(ligne, C.plStatut + 1, 1, 2).setValues([['Erreur', String(e.message).slice(0, 200)]]);
    throw e;
  }
}
