/* MIZ VISUEL — l'app · v2.0.0
   Qui fait rentrer quoi, qui dépense quoi : chaque facture et chaque dépense est
   répartie entre Léo et Robinson. L'argent reste dans MIZ VISUEL ; chacun a sa cagnotte.
   Interface MIZ VISUEL UI : étapes, tuiles, pavé maison. Téléphone et ordinateur. */
(() => {
  'use strict';

  const CFG = window.MIZ_CONFIG || { VERSION: '2.0.0', SERVEUR: '' };
  const VERSION = CFG.VERSION;
  const $app = document.getElementById('app');
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* plein */ } },
    del: k => { try { localStorage.removeItem(k); } catch (e) { /* rien */ } },
  };
  const params = new URLSearchParams(location.search);
  if (params.get('demo') === '1') LS.set('miz_serveur', 'demo');

  const ASSOCIES = [
    { nom: 'Léo', holding: 'LF CONSULTING' },
    { nom: 'Robinson', holding: 'RB CONSULTING' },
  ];
  const holdingDe = nom => (ASSOCIES.find(a => a.nom === nom) || {}).holding || '';

  const S = {
    serveur: LS.get('miz_serveur', '') === 'demo' ? 'demo' : (CFG.SERVEUR || LS.get('miz_serveur', '')),
    session: LS.get('miz_session', ''),
    utilisateur: LS.get('miz_utilisateur', ''),
    etat: LS.get('miz_etat2', null),
    vue: 'accueil',
    W: null,
    filtreType: 'Tout', filtrePers: '',
    annee: new Date().getFullYear(), persChiffres: '',
    connexion: { utilisateur: '', code: '', erreur: '' },
    horsLigne: false,
  };

  // ================================================================ icônes
  const svg = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>';
  const I = {
    maison: svg('<path d="M3 11l9-7 9 7M5 10v10h14V10"/>'),
    facture: svg('<path d="M12 21V8M6 14l6-6 6 6M5 3h14"/>'),
    depense: svg('<path d="M12 3v13M6 10l6 6 6-6M5 21h14"/>'),
    sortie: svg('<path d="M4 8h14l-4-4M20 16H6l4 4"/>'),
    liste: svg('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>'),
    chiffres: svg('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    retour: svg('<path d="M15 5l-7 7 7 7"/>'),
    reglages: svg('<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>'),
    photo: svg('<path d="M3 8h3l2-3h8l2 3h3v12H3z"/><circle cx="12" cy="13" r="4"/>'),
    fichier: svg('<path d="M14 3H6v18h12V7zM14 3v4h4"/>'),
    plusTard: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    effacer: svg('<path d="M21 5H9l-6 7 6 7h12zM17 9l-6 6M11 9l6 6"/>'),
  };
  const ICO_TYPE = { Facture: I.facture, Dépense: I.depense, Sortie: I.sortie };
  const COUL_TYPE = { Facture: 'c-vert', Dépense: 'c-ambre', Sortie: 'c-bleu' };

  // ================================================================ outils
  const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const fmt = n => eur.format(Math.round((n || 0) * 100) / 100);
  const fmt0 = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 }).format(n || 0);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const arr = n => Math.round(n * 100) / 100;
  const auj = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOIS_C = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const dateFr = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };
  const dateLongue = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return d + ' ' + MOIS[m - 1] + ' ' + y; };
  const lire = t => { const n = parseFloat(String(t || '').replace(',', '.')); return isNaN(n) ? 0 : n; };
  const ops = () => (S.etat && S.etat.operations) || [];

  /** Le bilan de chacun, depuis le début. */
  function bilan(liste) {
    const b = {};
    ASSOCIES.forEach(a => b[a.nom] = { factures: 0, depenses: 0, holding: 0, avance: 0, rembourse: 0 });
    liste.forEach(o => {
      if (o.type === 'Facture') { b['Léo'].factures += o.partLeo; b['Robinson'].factures += o.partRob; }
      else if (o.type === 'Dépense') {
        b['Léo'].depenses += o.partLeo; b['Robinson'].depenses += o.partRob;
        if (b[o.payePar]) b[o.payePar].avance += o.ttc;
      } else if (o.type === 'Sortie' && b[o.pour]) {
        if (o.comment === 'Facture holding') b[o.pour].holding += o.ht;
        else b[o.pour].rembourse += o.ttc;
      }
    });
    Object.values(b).forEach(x => {
      x.cagnotte = arr(x.factures - x.depenses - x.holding);
      x.doit = arr(x.avance - x.rembourse);
    });
    return b;
  }

  // ================================================================ serveur
  async function api(action, donnees, silencieux) {
    if (!silencieux) charge(true);
    try {
      const corps = Object.assign({ action, session: S.session }, donnees || {});
      let rep;
      if (S.serveur === 'demo') rep = await DEMO.appel(corps);
      else rep = await (await fetch(S.serveur, { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' })).json();
      if (!rep.ok) {
        if (String(rep.erreur || '').indexOf('SESSION:') === 0) { deconnecter(true); throw new Error(rep.erreur.slice(8).trim()); }
        throw new Error(rep.erreur || 'Erreur du serveur');
      }
      S.horsLigne = false;
      return rep;
    } catch (e) {
      if (e instanceof TypeError) { S.horsLigne = true; throw new Error('Pas de connexion au serveur. Vérifie le réseau.'); }
      throw e;
    } finally { if (!silencieux) charge(false); }
  }

  async function rafraichir(silencieux) {
    try {
      const rep = await api('etat', null, silencieux);
      S.etat = rep; LS.set('miz_etat2', rep);
      if (rep.utilisateur) { S.utilisateur = rep.utilisateur; LS.set('miz_utilisateur', rep.utilisateur); }
    } catch (e) { if (!silencieux) toast(e.message, true); }
    rendre();
  }

  function deconnecter(silencieux) {
    if (!silencieux && S.session) api('deconnexion', null, true).catch(() => {});
    S.session = ''; LS.del('miz_session'); S.etat = null; LS.del('miz_etat2');
    S.connexion = { utilisateur: '', code: '', erreur: '' }; S.vue = 'accueil';
    rendre();
  }

  // ================================================================ retours visuels
  let toastT;
  function toast(msg, err) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
    document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(() => t.remove(), err ? 5000 : 2600);
  }
  function charge(on, texte) {
    let c = document.querySelector('.charge');
    if (on && !c) {
      c = document.createElement('div'); c.className = 'charge';
      c.innerHTML = '<div class="boite"><img src="assets/oeil.png" alt=""><span>' + esc(texte || 'Un instant…') + '</span></div>';
      document.body.appendChild(c);
    } else if (!on && c) c.remove();
  }
  function feuille(html) {
    fermerFeuille();
    const v = document.createElement('div'); v.className = 'voile'; v.dataset.act = 'fermerFeuille';
    const f = document.createElement('div'); f.className = 'feuille'; f.innerHTML = '<div class="poignee"></div>' + html;
    document.body.appendChild(v); document.body.appendChild(f);
    return f;
  }
  function fermerFeuille() { document.querySelectorAll('.voile, .feuille').forEach(x => x.remove()); }
  function vibrer() { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* rien */ } }

  // ================================================================ rendu
  const mqOrdi = window.matchMedia('(min-width: 900px)');
  const estOrdi = () => mqOrdi.matches;
  if (mqOrdi.addEventListener) mqOrdi.addEventListener('change', () => rendre()); else mqOrdi.addListener(() => rendre());

  function poser(html) {
    document.body.classList.toggle('ordi', estOrdi());
    if (estOrdi() && S.session && S.serveur) $app.innerHTML = '<div class="cadre-ordi">' + menuLateral() + '<div class="contenu">' + html + '</div></div>';
    else $app.innerHTML = html;
  }

  function menuLateral() {
    const actif = v => (S.vue === v ? ' actif' : '');
    const modeActif = m => (S.vue === 'assistant' && S.W && S.W.type === m && !S.W.editId ? ' actif' : '');
    const L = (act, attrs, ico, lib, cls) => '<button class="nav-item' + cls + '" data-act="' + act + '" ' + attrs + '><span class="nav-ico">' + ico + '</span><span>' + lib + '</span></button>';
    return '<nav class="cote"><img class="cote-logo" src="assets/logo.png" alt="MIZ VISUEL">' +
      '<div class="nav-groupe">' + L('aller', 'data-vue="accueil"', I.maison, 'Accueil', actif('accueil')) + '</div>' +
      '<div class="nav-titre">Ajouter</div><div class="nav-groupe">' +
      L('nouvelle', 'data-type="Facture"', I.facture, 'Facture', modeActif('Facture')) +
      L('nouvelle', 'data-type="Dépense"', I.depense, 'Dépense', modeActif('Dépense')) +
      L('nouvelle', 'data-type="Sortie"', I.sortie, 'Sortie d\'argent', modeActif('Sortie')) + '</div>' +
      '<div class="nav-titre">Suivre</div><div class="nav-groupe">' +
      L('aller', 'data-vue="historique"', I.liste, 'Historique', actif('historique')) +
      L('aller', 'data-vue="chiffres"', I.chiffres, 'Chiffres', actif('chiffres')) + '</div>' +
      '<div class="espace"></div>' +
      (S.etat && S.etat.sheetUrl ? L('ouvrirSheet', '', I.fichier, 'Ouvrir le Sheet', '') : '') +
      L('reglages', '', I.reglages, esc(S.utilisateur) + ' · Réglages', '') +
      '<div class="cote-version">MIZ VISUEL ' + VERSION + (S.serveur === 'demo' ? ' · DÉMO' : '') + '</div></nav>';
  }

  function rendre() {
    if (!S.serveur) return vueServeur();
    if (!S.session) return vueConnexion();
    ({ accueil: vueAccueil, assistant: vueAssistant, historique: vueHistorique, chiffres: vueChiffres }[S.vue] || vueAccueil)();
    window.scrollTo(0, S.garderDefilement || 0);
    S.garderDefilement = 0;
  }

  function barre(titre, sousTitre, retour) {
    return '<header class="barre">' +
      (retour ? '<button class="btn-rond" data-act="' + retour + '" aria-label="Retour">' + I.retour + '</button>' : '<img class="logo" src="assets/logo.png" alt="MIZ VISUEL">') +
      '<div class="titre">' + esc(titre || '') + (sousTitre ? '<small>' + esc(sousTitre) + '</small>' : '') + '</div>' +
      (retour ? '' : '<button class="btn-rond" data-act="reglages" aria-label="Réglages">' + I.reglages + '</button>') +
      '</header>' + (S.horsLigne ? '<div class="hors-ligne">Hors ligne : derniers chiffres connus</div>' : '');
  }

  function tuile(act, lib, sous, ico, coul, attrs, grande) {
    return '<button class="tuile' + (grande ? ' grande' : '') + '" data-act="' + act + '" ' + attrs + '>' +
      '<div class="ico ' + coul + '">' + ico + '</div><div><div class="lib">' + esc(lib) + '</div><div class="sous">' + esc(sous) + '</div></div></button>';
  }

  function pave(cible, virgule) {
    const t = ['1', '2', '3', '4', '5', '6', '7', '8', '9', virgule ? ',' : '', '0', 'eff'];
    return '<div class="pave">' + t.map(k => k === '' ? '<span></span>'
      : '<button class="' + (k === 'eff' ? 'eff' : '') + '" data-act="touche" data-cible="' + cible + '" data-k="' + k + '">' + (k === 'eff' ? I.effacer : k) + '</button>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- premier lancement / connexion
  function vueServeur() {
    poser('<div class="connexion"><img class="logo-grand" src="assets/logo.png" alt="MIZ VISUEL">' +
      '<div class="question">Lien du serveur</div><p class="aide">Colle le lien de l\'Application Web Google (il finit par <span class="mono">/exec</span>).</p>' +
      '<label class="champ"><span>Lien</span><input id="srv" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off"></label>' +
      '<button class="btn principal" data-act="validerServeur" style="flex:none;width:100%">Continuer</button>' +
      '<button class="btn" data-act="modeDemo" style="flex:none;width:100%;margin-top:10px">Voir la démo</button>' +
      '<div class="pied-page">MIZ VISUEL ' + VERSION + '</div></div>');
  }

  function vueConnexion() {
    const C = S.connexion;
    let h = '<div class="connexion"><img class="logo-grand" src="assets/logo.png" alt="MIZ VISUEL">';
    if (!C.utilisateur) {
      h += '<div class="question" style="text-align:center">Qui es-tu ?</div><p class="aide" style="text-align:center">Choisis ton prénom.</p><div class="choix">' +
        ASSOCIES.map(a => '<button class="opt" style="min-height:84px;align-items:center;font-size:19px" data-act="choisirUtil" data-u="' + a.nom + '">' + a.nom + '</button>').join('') + '</div>';
    } else {
      h += '<div class="question" style="text-align:center">Bonjour ' + esc(C.utilisateur) + '</div>' +
        '<p class="aide" style="text-align:center">Tape ton code à 4 chiffres.' + (S.serveur === 'demo' ? ' (démo : 0000)' : '') + '</p>' +
        '<div class="points' + (C.erreur ? ' erreur' : '') + '">' + [0, 1, 2, 3].map(i => '<span class="' + (i < C.code.length ? 'plein' : '') + '"></span>').join('') + '</div>' +
        '<div class="msg-erreur">' + esc(C.erreur) + '</div>' + pave('code', false) +
        '<button class="btn" data-act="changerUtil" style="flex:none;margin-top:14px;background:none;border:0;color:var(--texte2)">Ce n\'est pas moi</button>';
    }
    poser(h + '<div class="pied-page">MIZ VISUEL ' + VERSION + '</div></div>');
  }

  async function connexion() {
    const C = S.connexion;
    try {
      const rep = await api('connexion', { utilisateur: C.utilisateur, code: C.code });
      S.session = rep.session; LS.set('miz_session', rep.session);
      S.utilisateur = rep.utilisateur; LS.set('miz_utilisateur', rep.utilisateur);
      S.vue = 'accueil';
      await rafraichir();
    } catch (e) { C.code = ''; C.erreur = e.message; rendre(); }
  }

  // ---------------------------------------------------------------- accueil
  function vueAccueil() {
    if (!S.etat) { poser(barre('', '') + '<main class="page"><div class="vide-liste"><b>Chargement…</b></div></main>'); return; }
    const b = bilan(ops());
    let h = barre(estOrdi() ? 'Bonjour ' + S.utilisateur : '', estOrdi() ? 'La cagnotte de chacun dans MIZ VISUEL' : '') + '<main class="page">';
    h += '<div class="section-titre">Dans MIZ VISUEL</div><div class="cagnottes">' + ASSOCIES.map(a => {
      const x = b[a.nom];
      return '<div class="cagnotte"><div class="cg-tete"><span class="cg-nom">' + a.nom + '</span><span class="cg-holding">' + a.holding + '</span></div>' +
        '<div class="cg-val chiffre ' + (x.cagnotte < -0.004 ? 'negatif' : '') + '">' + fmt(x.cagnotte) + '</div>' +
        '<div class="cg-lignes">' +
        '<div><span>Factures</span><span class="chiffre positif">+' + fmt(x.factures) + '</span></div>' +
        '<div><span>Dépenses</span><span class="chiffre">−' + fmt(x.depenses) + '</span></div>' +
        (x.holding ? '<div><span>Remonté chez ' + a.holding.replace(' CONSULTING', '') + '</span><span class="chiffre c-bleu">−' + fmt(x.holding) + '</span></div>' : '') +
        '</div>' +
        (x.doit > 0.004 ? '<button class="cg-doit" data-act="rembourser" data-pour="' + a.nom + '"><span>MIZ lui doit <b class="chiffre">' + fmt(x.doit) + '</b> de frais</span><span class="cg-btn">Rembourser</span></button>' : '') +
        '</div>';
    }).join('') + '</div>';
    h += '<div class="section-titre">Ajouter</div><div class="tuiles tuiles-ajout">' +
      tuile('nouvelle', 'Facture', 'De l\'argent qui rentre', I.facture, 'c-vert', 'data-type="Facture"') +
      tuile('nouvelle', 'Dépense', 'Un ticket, un achat', I.depense, 'c-ambre', 'data-type="Dépense"') +
      tuile('nouvelle', 'Sortie d\'argent', 'Vers une holding ou des frais', I.sortie, 'c-bleu', 'data-type="Sortie"') + '</div>';
    const der = ops().slice().sort((x, y) => (y.date + y.id).localeCompare(x.date + x.id)).slice(0, estOrdi() ? 8 : 5);
    h += '<div class="section-titre">Dernières opérations<span class="espace"></span>' + (der.length ? '<button data-act="aller" data-vue="historique">Tout voir</button>' : '') + '</div>' +
      (der.length ? '<div class="liste">' + der.map(ligneOp).join('') + '</div>' : '<div class="carte vide-liste"><b>Rien pour l\'instant</b>Commence par ajouter une facture.</div>');
    h += '<div class="tuiles suivre" style="margin-top:22px">' +
      tuile('aller', 'Historique', ops().length + ' opération' + (ops().length > 1 ? 's' : ''), I.liste, 'c-gris', 'data-vue="historique"') +
      tuile('aller', 'Chiffres', 'Par année et par mois', I.chiffres, 'c-gris', 'data-vue="chiffres"') + '</div>';
    h += '<div class="pied-page">MIZ VISUEL ' + VERSION + ' · ' + esc(S.utilisateur) + (S.serveur === 'demo' ? ' · DÉMO' : '') + '</div></main>';
    poser(h);
  }

  function ligneOp(o) {
    let l2;
    if (o.type === 'Sortie') l2 = (o.comment === 'Facture holding' ? 'Remonté chez ' + holdingDe(o.pour) : 'Frais remboursés à ' + o.pour);
    else l2 = [o.partLeo ? 'Léo ' + fmt0(o.partLeo) : '', o.partRob ? 'Rob ' + fmt0(o.partRob) : ''].filter(Boolean).join(' · ');
    let etat = '';
    if (o.type === 'Dépense') {
      if (o.plStatut === 'Envoyé') etat = '<div class="etat positif">Pennylane ✓</div>';
      else if (o.plStatut === 'Erreur') etat = '<div class="etat negatif">Pennylane ✕</div>';
      else if (!o.justif) etat = '<div class="etat c-ambre">Sans justificatif</div>';
      else if (o.payePar && o.payePar !== 'MIZ VISUEL') etat = '<div class="etat c-gris">Payé par ' + esc(o.payePar) + '</div>';
    }
    return '<button class="item" data-act="detail" data-id="' + esc(o.id) + '"><div class="pastille ' + COUL_TYPE[o.type] + '">' + ICO_TYPE[o.type] + '</div>' +
      '<div class="corps"><div class="l1">' + esc(o.tiers || o.libelle || o.type) + '</div><div class="l2">' + esc(dateFr(o.date)) + ' · ' + esc(l2) + '</div></div>' +
      '<div class="droite"><div class="mt ' + (o.type === 'Facture' ? 'positif' : o.type === 'Sortie' ? 'c-bleu' : '') + '">' + (o.type === 'Facture' ? '+' : '') + fmt(o.ht) + '</div>' + etat + '</div></button>';
  }

  // ================================================================ assistant
  const TAUX = [[0.2, '20 %'], [0.1, '10 %'], [0.055, '5,5 %'], [0, '0 %']];

  function nouvelAssistant(type, base) {
    base = base || {};
    const etapes = {
      Facture: ['montant', 'infos', 'partage', 'recap'],
      Dépense: ['justif', 'montant', 'infos', 'payeur', 'partage', 'recap'],
      Sortie: ['pour', 'comment', 'montant', 'recap'],
    }[type].slice();
    if (base.editId) { const i = etapes.indexOf('justif'); if (i >= 0) etapes.splice(i, 1); }
    const o = Object.assign({ type, date: auj(), tiers: '', libelle: '', categorie: '', ht: 0, tva: 0, partLeo: null, payePar: '', pour: '', comment: '', note: '' }, base.op || {});
    let taux = 0.2;
    if (base.op && o.ht > 0) {
      const t = o.tva / o.ht;
      taux = TAUX.map(x => x[0]).find(x => Math.abs(x - t) < 0.003);
      if (taux === undefined) taux = 'autre';
    }
    const W = {
      type, etapes, i: 0, op: o, taux, tvaTxt: taux === 'autre' ? String(o.tva).replace('.', ',') : '',
      montantTxt: '', justif: null, envoyerPl: false, editId: base.editId || '',
      unite: '€', cible: 'Léo', partTxt: '',
    };
    if (base.op && o.ht > 0) W.montantTxt = String(saisieEnHT(W) || sansTva(W) ? o.ht : arr(o.ht + o.tva)).replace('.', ',');
    S.W = W; S.vue = 'assistant';
    rendre();
  }

  // Facture et facture de holding : on tape le HT. Ticket de dépense : le TTC. Remboursement de frais : sans TVA.
  const saisieEnHT = W => W.type === 'Facture' || (W.type === 'Sortie' && W.op.comment === 'Facture holding');
  const sansTva = W => W.type === 'Sortie' && W.op.comment === 'Remboursement de frais';

  function montants(W) {
    const v = lire(W.montantTxt);
    if (sansTva(W)) return { ht: arr(v), tva: 0, ttc: arr(v) };
    if (saisieEnHT(W)) {
      const tva = W.taux === 'autre' ? arr(lire(W.tvaTxt)) : arr(v * W.taux);
      return { ht: arr(v), tva, ttc: arr(v + tva) };
    }
    const tva = W.taux === 'autre' ? Math.min(arr(lire(W.tvaTxt)), v) : arr(v - v / (1 + W.taux));
    return { ht: arr(v - tva), tva, ttc: arr(v) };
  }

  function partLeo(W) {
    const ht = montants(W).ht;
    if (W.op.partLeo === null || W.op.partLeo === undefined) W.op.partLeo = arr(ht / 2);
    return Math.min(Math.max(W.op.partLeo, 0), ht);
  }

  function etapeValide(W) {
    const o = W.op, e = W.etapes[W.i];
    if (e === 'montant') return lire(W.montantTxt) > 0;
    if (e === 'infos') return !!(o.tiers.trim() || o.libelle.trim()) && !!o.date;
    if (e === 'payeur') return !!o.payePar;
    if (e === 'pour') return !!o.pour;
    if (e === 'comment') return !!o.comment;
    return true;
  }

  function vueAssistant() {
    const W = S.W, o = W.op, e = W.etapes[W.i];
    const titres = { Facture: 'Nouvelle facture', Dépense: 'Nouvelle dépense', Sortie: 'Sortie d\'argent' };
    let h = barre(W.editId ? 'Modifier' : titres[W.type], 'Étape ' + (W.i + 1) + ' sur ' + W.etapes.length, 'etapePrec');
    h += '<div class="etapes etroite">' + W.etapes.map((x, i) => '<span class="' + (i < W.i ? 'fait' : i === W.i ? 'cours' : '') + '"></span>').join('') + '</div>';
    h += '<main class="page etroite">';
    const b = bilan(ops());

    if (e === 'justif') {
      h += '<div class="question">Le justificatif</div><p class="aide">Photo du ticket ou de la facture. Il est rangé dans le Drive.</p>';
      if (W.justif) {
        h += '<div class="apercu">' + (W.justif.apercu ? '<img src="' + W.justif.apercu + '" alt="">' : '<div class="pdf"><b>' + esc(W.justif.nom) + '</b>PDF prêt</div>') + '</div>' +
          '<div class="choix"><button class="opt" data-act="prendrePhoto">Reprendre la photo</button><button class="opt" data-act="retirerJustif">Retirer</button></div>';
      } else {
        h += '<div class="tuiles">' + tuile('prendrePhoto', 'Prendre en photo', 'Ouvre l\'appareil photo', I.photo, 'c-ambre', '', true) +
          tuile('choisirFichier', 'Choisir un fichier', 'Photo ou PDF', I.fichier, 'c-gris', '') +
          tuile('etapeSuiv', 'Plus tard', 'Pas de justificatif maintenant', I.plusTard, 'c-gris', '') + '</div>';
      }
    }

    if (e === 'pour') {
      h += '<div class="question">Pour qui ?</div><p class="aide">L\'argent sort de MIZ VISUEL vers…</p><div class="choix un">' + ASSOCIES.map(a =>
        '<button class="opt' + (o.pour === a.nom ? ' sel' : '') + '" data-act="choisir" data-champ="pour" data-v="' + a.nom + '">' + a.nom +
        '<small>Cagnotte ' + fmt(b[a.nom].cagnotte) + (b[a.nom].doit > 0.004 ? ' · frais à rembourser ' + fmt(b[a.nom].doit) : '') + '</small></button>').join('') + '</div>';
    }

    if (e === 'comment') {
      const x = b[o.pour] || { doit: 0, cagnotte: 0 };
      h += '<div class="question">Comment ?</div><p class="aide">Pourquoi l\'argent sort de MIZ VISUEL.</p><div class="choix un">' +
        '<button class="opt' + (o.comment === 'Facture holding' ? ' sel' : '') + '" data-act="choisir" data-champ="comment" data-v="Facture holding">Facture de ' + holdingDe(o.pour) +
        '<small>' + esc(o.pour) + ' remonte de l\'argent dans sa holding (cagnotte : ' + fmt(x.cagnotte) + ')</small></button>' +
        '<button class="opt' + (o.comment === 'Remboursement de frais' ? ' sel' : '') + '" data-act="choisir" data-champ="comment" data-v="Remboursement de frais">Remboursement de frais' +
        '<small>MIZ rend des frais payés de sa poche' + (x.doit > 0.004 ? ' (MIZ lui doit ' + fmt(x.doit) + ')' : '') + '</small></button></div>';
    }

    if (e === 'montant') {
      const m = montants(W);
      const q = W.type === 'Facture' ? 'Montant HT de la facture' : W.type === 'Dépense' ? 'Montant TTC du ticket'
        : saisieEnHT(W) ? 'Montant HT de la facture ' + holdingDe(o.pour) : 'Montant remboursé';
      h += '<div class="question">' + q + '</div>';
      h += '<div class="affiche-montant' + (W.montantTxt ? '' : ' vide') + '">' + esc(W.montantTxt || '0') + '<span class="euro">€</span></div>';
      h += '<div class="sous-montant">' + sousMontant(W, m) + '</div>';
      if (!sansTva(W)) {
        h += '<div class="puces" style="justify-content:center;margin-top:12px">' + TAUX.concat([['autre', 'autre']]).map(([t, l]) =>
          '<button class="puce' + (W.taux === t ? ' sel' : '') + '" data-act="taux" data-t="' + t + '">TVA ' + l + '</button>').join('') + '</div>';
        if (W.taux === 'autre') h += '<label class="champ" style="margin-top:12px"><span>Montant de la TVA (€)</span><input id="tvaTxt" inputmode="decimal" value="' + esc(W.tvaTxt) + '" placeholder="0,00"></label>';
      }
      h += pave('montant', true);
    }

    if (e === 'infos') {
      const cats = ((S.etat && S.etat.categories) || []).filter(c => c.type === W.type);
      const connus = [...new Set(ops().filter(x => x.type === W.type).map(x => x.tiers).filter(Boolean))].slice(0, 200);
      h += '<div class="question">' + (W.type === 'Facture' ? 'Pour qui, et c\'est quoi ?' : 'C\'est quoi ?') + '</div><p class="aide">Simple et clair, pour s\'y retrouver dans 6 mois.</p>' +
        '<label class="champ"><span>' + (W.type === 'Facture' ? 'Client / prod' : 'Fournisseur / magasin') + '</span><input id="tiers" list="tiersListe" value="' + esc(o.tiers) + '" placeholder="' + (W.type === 'Facture' ? 'Ex : Databricks' : 'Ex : Total, Thomann') + '" autocomplete="off"></label>' +
        '<datalist id="tiersListe">' + connus.map(t => '<option value="' + esc(t) + '">').join('') + '</datalist>' +
        '<label class="champ"><span>Libellé</span><input id="libelle" value="' + esc(o.libelle) + '" placeholder="' + (W.type === 'Facture' ? 'Ex : Encodage lumière décembre' : 'Ex : Gasoil tournée') + '" autocomplete="off"></label>' +
        '<label class="champ"><span>Date</span><input id="date" type="date" value="' + esc(o.date) + '"></label>' +
        (cats.length ? '<div class="champ"><span>Catégorie (facultatif)</span></div><div class="puces">' + cats.map(c =>
          '<button class="puce' + (o.categorie === c.nom ? ' sel' : '') + '" data-act="categorie" data-v="' + esc(c.nom) + '">' + esc(c.nom) + '</button>').join('') + '</div>' : '');
    }

    if (e === 'payeur') {
      h += '<div class="question">Qui a payé ?</div><p class="aide">D\'où l\'argent est sorti.</p><div class="choix un">' +
        [['MIZ VISUEL', 'Carte ou compte de MIZ VISUEL'], ['Léo', 'De sa poche : MIZ devra le rembourser'], ['Robinson', 'De sa poche : MIZ devra le rembourser']].map(([v, s]) =>
          '<button class="opt' + (o.payePar === v ? ' sel' : '') + '" data-act="choisir" data-champ="payePar" data-v="' + v + '">' + v + '<small>' + s + '</small></button>').join('') + '</div>';
    }

    if (e === 'partage') h += ecranPartage(W);
    if (e === 'recap') h += recap(W);

    h += '</main>';
    const dernier = W.i === W.etapes.length - 1;
    const cache = (e === 'justif' && !W.justif) || (['pour', 'comment', 'payeur'].indexOf(e) >= 0 && !etapeValide(W));
    h += '<div class="pied etroite">' + (cache ? '' : '<button class="btn principal" data-act="' + (dernier ? 'enregistrer' : 'etapeSuiv') + '"' + (etapeValide(W) ? '' : ' disabled') + '>' +
      (dernier ? (W.editId ? 'Enregistrer les modifications' : 'Enregistrer') : 'Suivant') + '</button>') + '</div>';
    h += '<input type="file" id="photoIn" class="cache" accept="image/*" capture="environment"><input type="file" id="fichierIn" class="cache" accept="image/*,application/pdf">';
    poser(h);
    lierChamps();
  }

  function sousMontant(W, m) {
    if (!lire(W.montantTxt) || sansTva(W)) return '';
    return saisieEnHT(W) ? 'TVA ' + fmt(m.tva) + ' · TTC ' + fmt(m.ttc) : 'HT ' + fmt(m.ht) + ' · TVA ' + fmt(m.tva);
  }

  function ecranPartage(W) {
    const ht = montants(W).ht, leo = partLeo(W), rob = arr(ht - leo);
    const p = v => ht > 0 ? Math.round(v / ht * 1000) / 10 : 0;
    const ligne = (nom, v) => {
      const sel = W.cible === nom;
      const aff = sel && W.partTxt !== '' ? W.partTxt + (W.unite === '%' ? ' %' : ' €') : (W.unite === '%' ? String(p(v)).replace('.', ',') + ' %' : fmt(v));
      return '<button class="part-ligne' + (sel ? ' sel' : '') + '" data-act="ciblePart" data-v="' + nom + '"><span class="pl-nom">' + nom + '</span>' +
        '<span class="pl-val chiffre">' + esc(aff) + '</span><span class="pl-sous">' + (W.unite === '%' ? fmt(v) : String(p(v)).replace('.', ',') + ' %') + '</span></button>';
    };
    return '<div class="question">' + (W.type === 'Facture' ? 'Qui prend combien ?' : 'Pour qui est la dépense ?') + '</div>' +
      '<p class="aide">Sur ' + fmt(ht) + ' HT. Touche un nom et tape sa part : l\'autre se calcule tout seul.</p>' +
      '<div class="puces partage-outils">' +
      '<button class="puce" data-act="partRapide" data-v="1">100 % Léo</button><button class="puce" data-act="partRapide" data-v="0.5">50 / 50</button><button class="puce" data-act="partRapide" data-v="0">100 % Robinson</button>' +
      '<span class="bascule-unite"><button class="' + (W.unite === '€' ? 'sel' : '') + '" data-act="unite" data-v="€">€</button><button class="' + (W.unite === '%' ? 'sel' : '') + '" data-act="unite" data-v="%">%</button></span></div>' +
      '<div class="barre-partage"><div style="flex:' + (leo || 0.0001) + ';background:var(--ambre)">' + (p(leo) >= 15 ? 'Léo' : '') + '</div><div style="flex:' + (rob || 0.0001) + ';background:var(--bleu)">' + (p(rob) >= 15 ? 'Rob' : '') + '</div></div>' +
      '<div class="parts">' + ligne('Léo', leo) + ligne('Robinson', rob) + '</div>' + pave('part', true);
  }

  function recap(W) {
    const o = W.op, m = montants(W);
    const L = (a, b) => '<div class="ligne"><span>' + a + '</span><span>' + b + '</span></div>';
    let h = '<div class="question">On vérifie</div><p class="aide">Tout est bon ? Enregistre.</p><div class="carte recap">';
    const enHT = saisieEnHT(W);
    h += '<div class="gros ' + (W.type === 'Facture' ? 'positif' : W.type === 'Sortie' ? 'c-bleu' : '') + '">' + fmt(enHT ? m.ht : m.ttc) + '<small class="unite-gros">' + (sansTva(W) ? '' : enHT ? ' HT' : ' TTC') + '</small></div>';
    if (W.type === 'Sortie') {
      h += L('Pour', esc(o.pour)) + L('Comment', o.comment === 'Facture holding' ? 'Facture de ' + holdingDe(o.pour) : 'Remboursement de frais') +
        (sansTva(W) ? '' : L('HT / TVA / TTC', fmt(m.ht) + ' / ' + fmt(m.tva) + ' / ' + fmt(m.ttc)));
    } else {
      const leo = partLeo(W);
      h += L(W.type === 'Facture' ? 'Client' : 'Fournisseur', esc(o.tiers || '—')) + L('Libellé', esc(o.libelle || '—')) +
        (o.categorie ? L('Catégorie', esc(o.categorie)) : '') + L('Date', dateLongue(o.date)) +
        L('HT / TVA / TTC', fmt(m.ht) + ' / ' + fmt(m.tva) + ' / ' + fmt(m.ttc)) +
        (W.type === 'Dépense' ? L('Payé par', esc(o.payePar)) : '') +
        L('Part de Léo', '<span class="c-ambre">' + fmt(leo) + '</span>') + L('Part de Robinson', '<span class="c-bleu">' + fmt(m.ht - leo) + '</span>');
    }
    h += '</div>';
    if (W.type === 'Sortie') h += '<label class="champ" style="margin-top:14px"><span>Date</span><input id="date" type="date" value="' + esc(o.date) + '"></label>';
    if (W.type === 'Dépense' && W.justif && S.etat && S.etat.pennylane) {
      h += '<div class="carte bascule" style="margin-top:14px" data-act="basculePl"><div class="txt"><b>Envoyer dans Pennylane</b><small>Le justificatif part dans le Pennylane de MIZ VISUEL</small></div><div class="inter' + (W.envoyerPl ? ' on' : '') + '"></div></div>';
    }
    h += '<label class="champ" style="margin-top:14px"><span>Note (facultatif)</span><textarea id="note" placeholder="Un détail utile…">' + esc(o.note) + '</textarea></label>';
    return h;
  }

  function lierChamps() {
    const W = S.W;
    ['tiers', 'libelle', 'date', 'note'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', () => { W.op[id] = el.value; majBouton(); });
    });
    const tv = document.getElementById('tvaTxt');
    if (tv) tv.addEventListener('input', () => { W.tvaTxt = tv.value; W.op.partLeo = null; const s = document.querySelector('.sous-montant'); if (s) s.textContent = sousMontant(W, montants(W)); });
    ['photoIn', 'fichierIn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => el.files[0] && lireJustif(el.files[0]).then(j => { W.justif = j; rendre(); }).catch(err => toast(err.message, true)));
    });
  }
  function majBouton() { const b = document.querySelector('.pied .btn.principal'); if (b && S.W) b.disabled = !etapeValide(S.W); }

  async function enregistrer() {
    const W = S.W, o = W.op, m = montants(W);
    const op = {
      type: W.type, date: o.date, tiers: o.tiers.trim(), libelle: o.libelle.trim(), categorie: o.categorie,
      ht: m.ht, tva: m.tva, partLeo: W.type === 'Sortie' ? 0 : partLeo(W),
      payePar: o.payePar, pour: o.pour, comment: o.comment, note: o.note,
    };
    if (W.type === 'Sortie' && !op.libelle) op.libelle = o.comment === 'Facture holding' ? 'Remontée vers ' + holdingDe(o.pour) : 'Remboursement de frais';
    const justificatif = W.justif ? { base64: W.justif.base64 } : null;
    charge(true, W.justif ? 'Envoi du justificatif…' : 'Enregistrement…');
    try {
      const rep = W.editId ? await api('modifier', { id: W.editId, op }, true) : await api('ajouter', { op, justificatif, envoyerPennylane: W.envoyerPl }, true);
      toast(rep.message || 'Enregistré.', /refusé/i.test(rep.message || ''));
      S.vue = W.editId ? 'historique' : 'accueil'; S.W = null;
      await rafraichir(true);
    } catch (e) { toast(e.message, true); } finally { charge(false); }
  }

  // ---------------------------------------------------------------- justificatif : photo → PDF
  function lireJustif(fichier) {
    return new Promise((ok, ko) => {
      const lecteur = new FileReader();
      lecteur.onerror = () => ko(new Error('Lecture du fichier impossible.'));
      if (fichier.type === 'application/pdf') {
        lecteur.onload = () => ok({ nom: fichier.name, base64: String(lecteur.result).split(',')[1], apercu: '' });
        return lecteur.readAsDataURL(fichier);
      }
      lecteur.onload = () => {
        const img = new Image();
        img.onload = () => {
          const r = Math.min(1, 1800 / Math.max(img.width, img.height));
          const c = document.createElement('canvas'); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          const jpeg = c.toDataURL('image/jpeg', 0.82);
          const octets = Uint8Array.from(atob(jpeg.split(',')[1]), ch => ch.charCodeAt(0));
          ok({ nom: 'justificatif.pdf', base64: versBase64(pdfDepuisJpeg(octets, c.width, c.height)), apercu: jpeg });
        };
        img.onerror = () => ko(new Error('Image illisible.'));
        img.src = lecteur.result;
      };
      lecteur.readAsDataURL(fichier);
    });
  }

  /** PDF A4 d'une page avec la photo (Pennylane n'accepte que les PDF). */
  function pdfDepuisJpeg(jpeg, w, h) {
    const PW = 595.28, PH = 841.89, M = 24, s = Math.min((PW - 2 * M) / w, (PH - 2 * M) / h);
    const dw = w * s, dh = h * s, dx = (PW - dw) / 2, dy = (PH - dh) / 2;
    const enc = new TextEncoder(), morceaux = [], offsets = [];
    let taille = 0;
    const ajoute = b => { const u = typeof b === 'string' ? enc.encode(b) : b; morceaux.push(u); taille += u.length; };
    const obj = (n, f) => { offsets[n] = taille; ajoute(n + ' 0 obj\n'); f(); ajoute('\nendobj\n'); };
    ajoute('%PDF-1.4\n');
    obj(1, () => ajoute('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => ajoute('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => ajoute('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
    obj(4, () => { ajoute('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'); ajoute(jpeg); ajoute('\nendstream'); });
    const flux = 'q ' + dw.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ' cm /Im0 Do Q';
    obj(5, () => ajoute('<< /Length ' + flux.length + ' >>\nstream\n' + flux + '\nendstream'));
    const xref = taille;
    let t = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) t += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    ajoute(t + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    const out = new Uint8Array(taille); let p = 0;
    morceaux.forEach(m => { out.set(m, p); p += m.length; });
    return out;
  }
  function versBase64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }

  // ================================================================ historique
  function vueHistorique() {
    let liste = ops().slice();
    if (S.filtreType !== 'Tout') liste = liste.filter(o => o.type === S.filtreType);
    if (S.filtrePers === 'Léo') liste = liste.filter(o => o.partLeo > 0 || o.pour === 'Léo' || o.payePar === 'Léo');
    if (S.filtrePers === 'Robinson') liste = liste.filter(o => o.partRob > 0 || o.pour === 'Robinson' || o.payePar === 'Robinson');
    liste.sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
    let h = barre('Historique', liste.length + ' opération' + (liste.length > 1 ? 's' : ''), 'accueil') + '<main class="page">';
    h += '<div class="puces defile">' + [['Tout', 'Tout'], ['Facture', 'Factures'], ['Dépense', 'Dépenses'], ['Sortie', 'Sorties']].map(([v, l]) =>
      '<button class="puce' + (S.filtreType === v ? ' sel' : '') + '" data-act="filtreType" data-v="' + v + '">' + l + '</button>').join('') + '</div>';
    h += '<div class="puces defile" style="margin-top:8px">' + [['', 'Les deux'], ['Léo', 'Léo'], ['Robinson', 'Robinson']].map(([v, l]) =>
      '<button class="puce' + (S.filtrePers === v ? ' sel' : '') + '" data-act="filtrePers" data-v="' + v + '">' + l + '</button>').join('') + '</div>';
    if (!liste.length) h += '<div class="vide-liste"><b>Aucune opération</b>Ajoute une facture ou une dépense depuis l\'accueil.</div>';
    let mois = '';
    liste.forEach((o, i) => {
      const m = o.date.slice(0, 7);
      if (m !== mois) {
        if (mois) h += '</div>';
        const [y, mm] = m.split('-').map(Number);
        h += '<div class="mois"><span>' + MOIS[mm - 1] + ' ' + y + '</span></div><div class="liste">';
        mois = m;
      }
      h += ligneOp(o);
      if (i === liste.length - 1) h += '</div>';
    });
    poser(h + '</main>');
  }

  function detail(id) {
    const o = ops().find(x => x.id === id);
    if (!o) return;
    const L = (a, b) => b ? '<div class="ligne"><span>' + a + '</span><span>' + b + '</span></div>' : '';
    let h = '<h3>' + esc(o.tiers || o.libelle || o.type) + '</h3><p class="aide">' + esc(o.type === 'Sortie' ? 'Sortie d\'argent' : o.type) + ' · ' + dateLongue(o.date) + '</p>' +
      '<div class="recap"><div class="gros ' + (o.type === 'Facture' ? 'positif' : o.type === 'Sortie' ? 'c-bleu' : '') + '">' + fmt(o.ht) + '<small class="unite-gros"> HT</small></div>';
    if (o.type === 'Sortie') h += L('Pour', esc(o.pour)) + L('Comment', o.comment === 'Facture holding' ? 'Facture de ' + holdingDe(o.pour) : 'Remboursement de frais');
    else h += L('Libellé', esc(o.libelle)) + L('Catégorie', esc(o.categorie)) + L('Part de Léo', fmt(o.partLeo)) + L('Part de Robinson', fmt(o.partRob)) +
      (o.type === 'Dépense' ? L('Payé par', esc(o.payePar)) : '');
    h += L('TVA / TTC', o.tva ? fmt(o.tva) + ' / ' + fmt(o.ttc) : '') +
      (o.type !== 'Sortie' ? L('Justificatif', o.justif ? 'Oui' : '<span class="c-ambre">Non</span>') : '') +
      (o.type === 'Dépense' && S.etat.pennylane ? L('Pennylane', o.plStatut === 'Erreur' ? '<span class="negatif">Erreur</span>' : esc(o.plStatut || 'Non')) : '') +
      (o.plStatut === 'Erreur' ? '<p class="aide negatif" style="margin-top:8px">' + esc(o.plRef) + '</p>' : '') +
      L('Note', esc(o.note)) + L('Saisi par', esc(o.saisiPar)) + '</div><div class="actions">';
    if (o.type !== 'Sortie' && !o.justif) h += '<button class="btn principal" data-act="ajouterJustif">Ajouter le justificatif</button>';
    if (o.type === 'Dépense' && o.justif && o.plStatut !== 'Envoyé' && S.etat.pennylane) h += '<button class="btn principal" data-act="renvoyerPl" data-id="' + esc(o.id) + '">Envoyer à Pennylane</button>';
    h += '<button class="btn" data-act="modifier" data-id="' + esc(o.id) + '">Modifier</button><button class="btn danger" data-act="supprimer" data-id="' + esc(o.id) + '">Supprimer</button></div>' +
      '<input type="file" id="justifIn" class="cache" accept="image/*,application/pdf">';
    const f = feuille(h);
    const inp = f.querySelector('#justifIn');
    inp.addEventListener('change', () => {
      if (!inp.files[0]) return;
      lireJustif(inp.files[0]).then(j => {
        S.justifEnAttente = j;
        if (o.type === 'Dépense' && S.etat.pennylane) {
          feuille('<h3>Justificatif prêt</h3><p class="aide">On l\'envoie aussi dans Pennylane ?</p><div class="actions">' +
            '<button class="btn principal" data-act="envoyerJustif" data-id="' + esc(o.id) + '" data-pl="1">Oui, dans Pennylane</button>' +
            '<button class="btn" data-act="envoyerJustif" data-id="' + esc(o.id) + '" data-pl="">Non, juste le garder</button></div>');
        } else envoyerJustif(o.id, false);
      }).catch(e => toast(e.message, true));
    });
  }

  async function envoyerJustif(id, pl) {
    fermerFeuille();
    const j = S.justifEnAttente; S.justifEnAttente = null;
    if (!j) return;
    try {
      const rep = await api('justificatif', { id, justificatif: { base64: j.base64 }, envoyerPennylane: !!pl });
      toast(rep.message, /refusé/i.test(rep.message));
      S.garderDefilement = window.scrollY; await rafraichir(true);
    } catch (e) { toast(e.message, true); }
  }

  // ================================================================ chiffres
  function vueChiffres() {
    const liste = ops();
    const annees = [...new Set(liste.map(o => +o.date.slice(0, 4)).concat([new Date().getFullYear()]))].sort();
    const part = o => S.persChiffres === 'Léo' ? o.partLeo : S.persChiffres === 'Robinson' ? o.partRob : o.partLeo + o.partRob;
    let fac = 0, dep = 0;
    const parMois = Array.from({ length: 12 }, () => ({ f: 0, d: 0 })), parCat = {};
    liste.filter(o => +o.date.slice(0, 4) === S.annee).forEach(o => {
      const v = part(o) || 0; if (!v) return;
      const m = +o.date.slice(5, 7) - 1;
      if (o.type === 'Facture') { fac += v; parMois[m].f += v; }
      else if (o.type === 'Dépense') { dep += v; parMois[m].d += v; const c = o.categorie || 'Sans catégorie'; parCat[c] = (parCat[c] || 0) + v; }
    });
    const res = fac - dep, maxM = Math.max(1, ...parMois.map(x => Math.max(x.f, x.d)));
    const cats = Object.entries(parCat).sort((a, b) => b[1] - a[1]), maxC = Math.max(1, ...cats.map(c => c[1]));
    let h = barre('Chiffres', 'Montants HT', 'accueil') + '<main class="page">';
    h += '<div class="puces defile">' + annees.map(a => '<button class="puce' + (S.annee === a ? ' sel' : '') + '" data-act="annee" data-v="' + a + '">' + a + '</button>').join('') + '</div>';
    h += '<div class="choix trois" style="margin-top:10px">' + [['', 'Les deux'], ['Léo', 'Léo'], ['Robinson', 'Robinson']].map(([v, l]) =>
      '<button class="opt' + (S.persChiffres === v ? ' sel' : '') + '" style="min-height:46px;text-align:center;align-items:center" data-act="persChiffres" data-v="' + v + '">' + l + '</button>').join('') + '</div>';
    h += '<div class="section-titre">' + (S.persChiffres || 'Léo et Robinson') + ' · ' + S.annee + '</div>';
    h += '<div class="kpis"><div class="kpi large"><div class="nom">Résultat</div><div class="val ' + (res > 0.004 ? 'positif' : res < -0.004 ? 'negatif' : '') + '">' + fmt(res) + '</div></div>' +
      '<div class="kpi"><div class="nom">Factures</div><div class="val positif">' + fmt(fac) + '</div></div>' +
      '<div class="kpi"><div class="nom">Dépenses</div><div class="val c-ambre">' + fmt(dep) + '</div></div></div>';
    h += '<div class="duo"><div><div class="section-titre">Mois par mois</div><div class="carte"><div class="histo">' + parMois.map((x, i) =>
      '<div class="col"><div class="barres"><div class="b r" style="height:' + (x.f / maxM * 100) + '%"></div><div class="b d" style="height:' + (x.d / maxM * 100) + '%"></div></div><div class="m">' + MOIS_C[i] + '</div></div>').join('') +
      '</div><div class="legende"><span><i style="background:var(--vert)"></i>Factures</span><span><i style="background:var(--ambre)"></i>Dépenses</span></div></div></div>';
    h += '<div><div class="section-titre">Où part l\'argent</div><div class="carte">' + (cats.length ? cats.map(([c, v]) =>
      '<div class="cat-ligne"><div class="h"><span>' + esc(c) + '</span><span>' + fmt(v) + '</span></div><div class="jauge"><div style="width:' + (v / maxC * 100) + '%"></div></div></div>').join('')
      : '<div class="vide-liste" style="padding:20px">Pas de dépense sur ' + S.annee + '.</div>') + '</div></div></div>';
    poser(h + '</main>');
  }

  // ================================================================ réglages
  function reglages() {
    const E = S.etat || {};
    feuille('<h3>' + esc(S.utilisateur) + '</h3><p class="aide">MIZ VISUEL ' + VERSION + (E.version && E.version !== VERSION ? ' · serveur ' + esc(E.version) : '') + (S.serveur === 'demo' ? ' · démo' : '') + '</p>' +
      '<div class="carte recap"><div class="ligne"><span>Pennylane MIZ VISUEL</span><span class="' + (E.pennylane ? 'positif' : 'c-gris') + '">' + (E.pennylane ? 'Connecté' : 'Non connecté') + '</span></div></div>' +
      '<div class="actions"><button class="btn" data-act="actualiser">Actualiser</button>' +
      (E.sheetUrl ? '<button class="btn" data-act="ouvrirSheet">Ouvrir le Google Sheet</button>' : '') +
      '<button class="btn" data-act="changerServeur">' + (S.serveur === 'demo' ? 'Quitter la démo' : 'Changer le lien du serveur') + '</button>' +
      '<button class="btn danger" data-act="deconnexion">Se déconnecter</button></div>');
  }

  // ================================================================ actions
  const ACT = {
    fermerFeuille,
    validerServeur() {
      const v = (document.getElementById('srv').value || '').trim();
      if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(v)) return toast('Ce lien ne ressemble pas à un lien Google Apps Script.', true);
      S.serveur = v; LS.set('miz_serveur', v); rendre();
    },
    modeDemo() { S.serveur = 'demo'; LS.set('miz_serveur', 'demo'); rendre(); },
    changerServeur() { fermerFeuille(); const demo = S.serveur === 'demo'; deconnecter(true); LS.del('miz_serveur'); S.serveur = demo ? (CFG.SERVEUR || '') : ''; rendre(); },
    choisirUtil(d) { S.connexion = { utilisateur: d.u, code: '', erreur: '' }; rendre(); },
    changerUtil() { S.connexion = { utilisateur: '', code: '', erreur: '' }; rendre(); },
    touche(d) {
      vibrer();
      if (d.cible === 'code') {
        const C = S.connexion;
        if (d.k === 'eff') C.code = C.code.slice(0, -1); else if (C.code.length < 4) C.code += d.k;
        C.erreur = ''; rendre();
        if (C.code.length === 4) connexion();
        return;
      }
      const W = S.W;
      const champ = d.cible === 'part' ? 'partTxt' : 'montantTxt';
      let t = W[champ];
      if (d.k === 'eff') t = t.slice(0, -1);
      else if (d.k === ',') { if (t.indexOf(',') < 0) t = (t || '0') + ','; }
      else {
        if (t.indexOf(',') >= 0 && t.split(',')[1].length >= 2) return;
        if (t.replace(',', '').length >= 8) return;
        t = (t === '0' ? '' : t) + d.k;
      }
      W[champ] = t;
      if (d.cible === 'part') {
        const ht = montants(W).ht;
        let v = lire(t);
        v = W.unite === '%' ? Math.min(v, 100) / 100 * ht : Math.min(v, ht);
        W.op.partLeo = arr(W.cible === 'Léo' ? v : ht - v);
        S.garderDefilement = window.scrollY; return rendre();
      }
      if (W.etapes.indexOf('partage') >= 0) W.op.partLeo = null; // le montant change : on repart sur 50/50
      const a = document.querySelector('.affiche-montant');
      if (a) { a.innerHTML = esc(t || '0') + '<span class="euro">€</span>'; a.classList.toggle('vide', !t); }
      const s = document.querySelector('.sous-montant'); if (s) s.textContent = sousMontant(W, montants(W));
      majBouton();
    },
    taux(d) { S.W.taux = d.t === 'autre' ? 'autre' : parseFloat(d.t); S.W.op.partLeo = null; rendre(); },
    categorie(d) { S.W.op.categorie = S.W.op.categorie === d.v ? '' : d.v; rendre(); },
    choisir(d) {
      S.W.op[d.champ] = d.v; rendre();
      setTimeout(() => { if (S.W && etapeValide(S.W)) ACT.etapeSuiv(); }, 160);
    },
    ciblePart(d) { S.W.cible = d.v; S.W.partTxt = ''; S.garderDefilement = window.scrollY; rendre(); },
    unite(d) { S.W.unite = d.v; S.W.partTxt = ''; S.garderDefilement = window.scrollY; rendre(); },
    partRapide(d) { S.W.op.partLeo = arr(montants(S.W).ht * parseFloat(d.v)); S.W.partTxt = ''; S.garderDefilement = window.scrollY; rendre(); },
    basculePl() { S.W.envoyerPl = !S.W.envoyerPl; S.garderDefilement = window.scrollY; rendre(); },
    prendrePhoto() { document.getElementById('photoIn').click(); },
    choisirFichier() { document.getElementById('fichierIn').click(); },
    retirerJustif() { S.W.justif = null; S.W.envoyerPl = false; rendre(); },
    etapeSuiv() {
      const W = S.W;
      if (W.etapes[W.i] !== 'justif' && !etapeValide(W)) return;
      if (W.i < W.etapes.length - 1) {
        W.i++;
        // sortie d'argent : on propose le bon montant
        if (W.etapes[W.i] === 'montant' && W.type === 'Sortie' && !W.montantTxt && !W.editId) {
          const x = bilan(ops())[W.op.pour] || {};
          const v = W.op.comment === 'Facture holding' ? x.cagnotte : x.doit;
          if (v > 0) W.montantTxt = String(arr(v)).replace('.', ',');
        }
        W.partTxt = '';
        rendre();
      }
    },
    etapePrec() { const W = S.W; if (W.i > 0) { W.i--; rendre(); } else { S.vue = W.editId ? 'historique' : 'accueil'; S.W = null; rendre(); } },
    enregistrer,
    nouvelle(d) { nouvelAssistant(d.type); },
    rembourser(d) {
      nouvelAssistant('Sortie', { op: { pour: d.pour, comment: 'Remboursement de frais' } });
      S.W.i = 2; S.W.montantTxt = String(bilan(ops())[d.pour].doit).replace('.', ','); rendre();
    },
    aller(d) { S.vue = d.vue; rendre(); },
    accueil() { S.vue = 'accueil'; rendre(); },
    reglages, actualiser() { fermerFeuille(); rafraichir(); },
    ouvrirSheet() { window.open(S.etat.sheetUrl, '_blank'); },
    deconnexion() { fermerFeuille(); deconnecter(); },
    filtreType(d) { S.filtreType = d.v; rendre(); },
    filtrePers(d) { S.filtrePers = d.v; rendre(); },
    detail(d) { detail(d.id); },
    modifier(d) {
      fermerFeuille();
      const o = ops().find(x => x.id === d.id);
      nouvelAssistant(o.type, { editId: o.id, op: JSON.parse(JSON.stringify(o)) });
    },
    supprimer(d) {
      feuille('<h3>Supprimer cette opération ?</h3><p class="aide">Elle disparaît du Sheet et les cagnottes sont recalculées. Le justificatif reste dans le Drive.</p>' +
        '<div class="actions"><button class="btn danger" data-act="confirmerSuppr" data-id="' + esc(d.id) + '">Oui, supprimer</button><button class="btn" data-act="fermerFeuille">Non, garder</button></div>');
    },
    async confirmerSuppr(d) {
      fermerFeuille();
      try { await api('supprimer', { id: d.id }); toast('Supprimé.'); S.garderDefilement = window.scrollY; await rafraichir(true); } catch (e) { toast(e.message, true); }
    },
    ajouterJustif() { document.getElementById('justifIn').click(); },
    envoyerJustif(d) { envoyerJustif(d.id, d.pl); },
    async renvoyerPl(d) {
      fermerFeuille();
      try { const r = await api('envoyerPennylane', { id: d.id }); toast(r.message); } catch (e) { toast(e.message, true); }
      await rafraichir(true);
    },
    annee(d) { S.annee = +d.v; rendre(); },
    persChiffres(d) { S.persChiffres = d.v; rendre(); },
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const f = ACT[el.dataset.act];
    if (f) f(el.dataset, el);
  });

  // ================================================================ clavier (ordinateur)
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const actif = document.activeElement || {};
    const champ = /^(INPUT|TEXTAREA|SELECT)$/.test(actif.tagName || '');
    if (e.key === 'Escape') {
      if (document.querySelector('.feuille')) return fermerFeuille();
      if (S.vue === 'assistant' && S.W) return ACT.etapePrec();
      if (S.session && S.vue !== 'accueil') return ACT.accueil();
      return;
    }
    if (champ && e.key !== 'Enter') return;
    const chiffre = /^[0-9]$/.test(e.key);
    if (S.serveur && !S.session && S.connexion.utilisateur) {
      if (chiffre) { e.preventDefault(); ACT.touche({ cible: 'code', k: e.key }); }
      else if (e.key === 'Backspace') { e.preventDefault(); ACT.touche({ cible: 'code', k: 'eff' }); }
      return;
    }
    if (S.vue !== 'assistant' || !S.W || document.querySelector('.feuille')) return;
    const etape = S.W.etapes[S.W.i];
    const cible = etape === 'montant' ? 'montant' : etape === 'partage' ? 'part' : '';
    if (cible && !champ) {
      if (chiffre) { e.preventDefault(); return ACT.touche({ cible, k: e.key }); }
      if (e.key === ',' || e.key === '.') { e.preventDefault(); return ACT.touche({ cible, k: ',' }); }
      if (e.key === 'Backspace') { e.preventDefault(); return ACT.touche({ cible, k: 'eff' }); }
    }
    if (e.key === 'Enter' && actif.tagName !== 'TEXTAREA') {
      const b = document.querySelector('.pied .btn.principal');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  // ================================================================ démo (sans serveur)
  const DEMO = {
    lire() {
      let d = LS.get('miz_demo2', null);
      if (!d) {
        const y = new Date().getFullYear();
        const op = (id, date, type, tiers, libelle, categorie, ht, tva, pLeo, extra) => Object.assign({
          id, date, type, tiers, libelle, categorie, ht, tva, ttc: arr(ht + tva), partLeo: pLeo, partRob: arr(ht - pLeo),
          payePar: type === 'Dépense' ? 'MIZ VISUEL' : '', pour: '', comment: '', justif: '', plStatut: type === 'Dépense' ? 'Non' : '', plRef: '', note: '', saisiPar: 'Léo',
        }, extra || {});
        d = { operations: [
          op('OP-1', y + '-11-20', 'Facture', 'Databricks', 'Encodage lumière', 'Prestation', 2000, 400, 1500),
          op('OP-2', y + '-11-28', 'Dépense', 'TotalEnergies', 'Gasoil chantier Databricks', 'Carburant / péage', 80, 16, 80, { payePar: 'Léo', justif: 'oui' }),
          op('OP-3', y + '-12-03', 'Facture', 'Tournée Sniper', 'Light — 3 dates', 'Prestation', 1800, 360, 900),
          op('OP-4', y + '-12-06', 'Dépense', 'Thomann', 'Câbles DMX', 'Matériel', 150, 30, 75, { justif: 'oui', plStatut: 'Envoyé' }),
          op('OP-5', y + '-12-10', 'Sortie', 'LF CONSULTING', 'Remontée vers LF CONSULTING', '', 1000, 200, 0, { partRob: 0, pour: 'Léo', comment: 'Facture holding', plStatut: '' }),
        ] };
        LS.set('miz_demo2', d);
      }
      return d;
    },
    async appel(c) {
      await new Promise(r => setTimeout(r, 200));
      const d = this.lire(), sauve = () => LS.set('miz_demo2', d);
      const versOp = (op, base) => {
        const o = Object.assign(base || { id: 'OP-' + Date.now().toString(36).toUpperCase(), saisiPar: S.utilisateur || 'Léo', justif: '', plStatut: op.type === 'Dépense' ? 'Non' : '', plRef: '' }, op);
        o.ttc = arr(o.ht + o.tva);
        if (o.type === 'Sortie') { o.partLeo = 0; o.partRob = 0; if (!o.tiers) o.tiers = o.comment === 'Facture holding' ? holdingDe(o.pour) : o.pour; }
        else o.partRob = arr(o.ht - o.partLeo);
        return o;
      };
      switch (c.action) {
        case 'connexion': return c.code === '0000' ? { ok: true, session: 'demo', utilisateur: c.utilisateur } : { ok: false, erreur: 'Code incorrect (démo : 0000).' };
        case 'etat': return {
          ok: true, version: VERSION, operations: d.operations, pennylane: true, sheetUrl: '', utilisateur: S.utilisateur || 'Léo',
          categories: [['Prestation', 'Facture'], ['Location de matériel', 'Facture'], ['Autre recette', 'Facture'], ['Matériel', 'Dépense'], ['Location de matériel', 'Dépense'],
            ['Sous-traitance', 'Dépense'], ['Carburant / péage', 'Dépense'], ['Train / avion', 'Dépense'], ['Repas', 'Dépense'], ['Hébergement', 'Dépense'],
            ['Logiciels / abonnements', 'Dépense'], ['Téléphone / internet', 'Dépense'], ['Comptable / banque', 'Dépense'], ['Autre dépense', 'Dépense']].map(([nom, type]) => ({ nom, type })),
        };
        case 'ajouter': { const o = versOp(c.op); if (c.justificatif) { o.justif = 'oui'; if (c.envoyerPennylane) o.plStatut = 'Envoyé'; } d.operations.push(o); sauve(); return { ok: true, message: c.envoyerPennylane ? 'Enregistré et envoyé à Pennylane (démo).' : 'Enregistré.' }; }
        case 'modifier': { const i = d.operations.findIndex(x => x.id === c.id); d.operations[i] = versOp(c.op, d.operations[i]); sauve(); return { ok: true, message: 'Modifié.' }; }
        case 'supprimer': d.operations = d.operations.filter(x => x.id !== c.id); sauve(); return { ok: true, message: 'Supprimé.' };
        case 'justificatif': { const o = d.operations.find(x => x.id === c.id); o.justif = 'oui'; if (c.envoyerPennylane) o.plStatut = 'Envoyé'; sauve(); return { ok: true, message: 'Justificatif ajouté (démo).' }; }
        case 'envoyerPennylane': { const o = d.operations.find(x => x.id === c.id); o.plStatut = 'Envoyé'; sauve(); return { ok: true, message: 'Envoyé à Pennylane (démo).' }; }
        case 'deconnexion': return { ok: true };
      }
      return { ok: false, erreur: 'Action inconnue' };
    },
  };

  // ================================================================ démarrage
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  rendre();
  if (S.serveur && S.session) rafraichir(!!S.etat);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.session && S.vue !== 'assistant') rafraichir(true); });
})();
