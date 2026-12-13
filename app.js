/* MIZ VISUEL — l'app · v1.0.4
   Gestion des comptes entre LF CONSULTING, RB CONSULTING, MIZ VISUEL, Léo et Robinson.
   Interface MIZ VISUEL UI : écrans en étapes, tuiles, pavé numérique maison. */
(() => {
  'use strict';

  const CFG = window.MIZ_CONFIG || { VERSION: '1.0.0', SERVEUR: '' };
  const VERSION = CFG.VERSION;
  const $app = document.getElementById('app');
  const LS = {
    get: (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage plein */ } },
    del: k => { try { localStorage.removeItem(k); } catch (e) { /* rien */ } },
  };

  const params = new URLSearchParams(location.search);
  if (params.get('demo') === '1') LS.set('miz_serveur', 'demo');
  if (params.get('serveur')) LS.set('miz_serveur', params.get('serveur'));

  const S = {
    serveur: CFG.SERVEUR || LS.get('miz_serveur', ''),
    session: LS.get('miz_session', ''),
    utilisateur: LS.get('miz_utilisateur', ''),
    etat: LS.get('miz_etat', null),
    vue: 'accueil',
    W: null,               // assistant en cours
    filtreType: 'Tout', filtreEntite: '',
    annee: new Date().getFullYear(), societeChiffres: 'Toutes',
    connexion: { utilisateur: '', code: '', erreur: '' },
    horsLigne: false,
  };
  if (CFG.SERVEUR && LS.get('miz_serveur', '') && LS.get('miz_serveur', '') !== CFG.SERVEUR && LS.get('miz_serveur', '') !== 'demo') {
    S.serveur = CFG.SERVEUR;
  }
  if (LS.get('miz_serveur', '') === 'demo') S.serveur = 'demo';

  // ================================================================ icônes
  const I = {
    maison: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7M5 10v10h14V10"/></svg>',
    moins: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v13M6 10l6 6 6-6M5 21h14"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21V8M6 14l6-6 6 6M5 3h14"/></svg>',
    echange: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>',
    banque: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18"/></svg>',
    liste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
    chiffres: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    retour: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    fermer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    reglages: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>',
    photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8h3l2-3h8l2 3h3v12H3z"/><circle cx="12" cy="13" r="4"/></svg>',
    fichier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6v18h12V7zM14 3v4h4"/></svg>',
    plusTard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    effacer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 5H9l-6 7 6 7h12zM17 9l-6 6M11 9l6 6"/></svg>',
    synchro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/></svg>',
  };

  // ================================================================ outils
  const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const fmt = n => eur.format(Math.round((n || 0) * 100) / 100);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const auj = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const MOIS_C = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  const dateFr = s => { if (!s) return ''; const [y, m, d] = s.split('-'); return d + '/' + m + '/' + y; };
  const dateLongue = s => { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return d + ' ' + MOIS[m - 1] + ' ' + y; };
  const arr = n => Math.round(n * 100) / 100;
  const pct = n => Math.round(n * 100) + ' %';

  const ENT_DEFAUT = [
    { code: 'LF', nom: 'LF CONSULTING', type: 'Société' },
    { code: 'RB', nom: 'RB CONSULTING', type: 'Société' },
    { code: 'MIZ', nom: 'MIZ VISUEL', type: 'Société' },
    { code: 'LEO', nom: 'Léo (perso)', type: 'Associé' },
    { code: 'ROB', nom: 'Robinson (perso)', type: 'Associé' },
  ];
  const ent = () => (S.etat && S.etat.entites) || ENT_DEFAUT;
  const societes = () => ent().filter(e => e.type === 'Société');
  const nomDe = code => (ent().find(e => e.code === code) || {}).nom || code;
  const COUL = { LF: 'var(--lf)', RB: 'var(--rb)', MIZ: 'var(--miz)' };
  const court = nom => nom.replace(' CONSULTING', '').replace(' (perso)', '');

  function calculerSoldes(ops) {
    const s = {};
    ent().forEach(e => s[e.nom] = 0);
    ops.forEach(o => {
      if (o.type === 'Dépense') {
        if (o.payePar in s) s[o.payePar] += o.ttc;
        Object.keys(o.parts || {}).forEach(c => { const n = nomDe(c); if (n in s) s[n] -= o.ttc * (o.parts[c] || 0); });
      } else if (o.type === 'Recette') {
        if (o.payePar in s) s[o.payePar] -= o.ttc;
        Object.keys(o.parts || {}).forEach(c => { const n = nomDe(c); if (n in s) s[n] += o.ttc * (o.parts[c] || 0); });
      } else if (o.type === 'Remboursement') {
        if (o.payePar in s) s[o.payePar] += o.ttc;
        if (o.vers in s) s[o.vers] -= o.ttc;
      }
    });
    Object.keys(s).forEach(k => s[k] = arr(s[k]));
    return s;
  }

  /** Transforme les soldes en remboursements simples : « X doit N € à Y ». */
  function qui_doit(soldes) {
    const cred = [], deb = [];
    Object.keys(soldes || {}).forEach(n => {
      if (soldes[n] > 0.004) cred.push({ n, v: soldes[n] });
      else if (soldes[n] < -0.004) deb.push({ n, v: -soldes[n] });
    });
    cred.sort((a, b) => b.v - a.v); deb.sort((a, b) => b.v - a.v);
    const res = [];
    let i = 0, j = 0;
    while (i < deb.length && j < cred.length) {
      const m = Math.min(deb[i].v, cred[j].v);
      if (m > 0.004) res.push({ de: deb[i].n, a: cred[j].n, montant: arr(m) });
      deb[i].v -= m; cred[j].v -= m;
      if (deb[i].v < 0.005) i++;
      if (cred[j].v < 0.005) j++;
    }
    return res;
  }

  // ================================================================ serveur
  async function api(action, donnees, silencieux) {
    if (!silencieux) charge(true);
    try {
      const corps = Object.assign({ action, session: S.session }, donnees || {});
      let rep;
      if (S.serveur === 'demo') rep = await DEMO.appel(corps);
      else {
        const r = await fetch(S.serveur, { method: 'POST', body: JSON.stringify(corps), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' });
        rep = await r.json();
      }
      if (!rep.ok) {
        if (String(rep.erreur || '').indexOf('SESSION:') === 0) { deconnecter(true); throw new Error(rep.erreur.slice(8).trim()); }
        throw new Error(rep.erreur || 'Erreur du serveur');
      }
      S.horsLigne = false;
      return rep;
    } catch (e) {
      if (e instanceof TypeError) { S.horsLigne = true; throw new Error('Pas de connexion au serveur. Vérifie le réseau.'); }
      throw e;
    } finally {
      if (!silencieux) charge(false);
    }
  }

  async function rafraichir(silencieux) {
    try {
      const rep = await api('etat', null, silencieux);
      S.etat = rep; LS.set('miz_etat', rep);
      if (rep.utilisateur) { S.utilisateur = rep.utilisateur; LS.set('miz_utilisateur', rep.utilisateur); }
      rendre();
    } catch (e) {
      if (!silencieux) toast(e.message, true);
      rendre();
    }
  }

  function deconnecter(silencieux) {
    if (!silencieux && S.session) api('deconnexion', null, true).catch(() => {});
    S.session = ''; LS.del('miz_session');
    S.etat = null; LS.del('miz_etat');
    S.connexion = { utilisateur: '', code: '', erreur: '' };
    S.vue = 'accueil';
    rendre();
  }

  // ================================================================ retours visuels
  let toastT;
  function toast(msg, err) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    clearTimeout(toastT);
    toastT = setTimeout(() => t.remove(), err ? 5000 : 2600);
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
    const f = document.createElement('div'); f.className = 'feuille';
    f.innerHTML = '<div class="poignee"></div>' + html;
    document.body.appendChild(v); document.body.appendChild(f);
    return f;
  }
  function fermerFeuille() { document.querySelectorAll('.voile, .feuille').forEach(x => x.remove()); }
  function vibrer() { try { navigator.vibrate && navigator.vibrate(8); } catch (e) { /* rien */ } }

  // ================================================================ rendu
  const mqOrdi = window.matchMedia('(min-width: 900px)');
  const estOrdi = () => mqOrdi.matches;
  mqOrdi.addEventListener ? mqOrdi.addEventListener('change', () => rendre()) : mqOrdi.addListener(() => rendre());

  /** Pose l'écran. Sur ordinateur : menu latéral + contenu. */
  function poser(html) {
    document.body.classList.toggle('ordi', estOrdi());
    if (estOrdi() && S.session && S.serveur) $app.innerHTML = '<div class="cadre-ordi">' + menuLateral() + '<div class="contenu">' + html + '</div></div>';
    else $app.innerHTML = html;
  }

  function menuLateral() {
    const E = S.etat || {};
    const n = (E.banque || []).length;
    const actif = v => (S.vue === v ? ' actif' : '');
    const modeActif = m => (S.vue === 'assistant' && S.W && S.W.mode === m && !S.W.editId && !S.W.banqueRef ? ' actif' : '');
    const L = (act, attrs, ico, lib, cls, badge) => '<button class="nav-item' + cls + '" data-act="' + act + '" ' + attrs + '><span class="nav-ico">' + ico + '</span><span>' + lib + '</span>' + (badge ? '<span class="nav-badge">' + badge + '</span>' : '') + '</button>';
    return '<nav class="cote"><img class="cote-logo" src="assets/logo.png" alt="MIZ VISUEL">' +
      '<div class="nav-groupe">' + L('aller', 'data-vue="accueil"', I.maison, 'Accueil', actif('accueil')) + '</div>' +
      '<div class="nav-titre">Ajouter</div><div class="nav-groupe">' +
      L('nouvelle', 'data-mode="Dépense"', I.moins, 'Dépense', modeActif('Dépense')) +
      L('nouvelle', 'data-mode="Recette"', I.plus, 'Recette', modeActif('Recette')) +
      L('nouvelle', 'data-mode="Remboursement"', I.echange, 'Remboursement', modeActif('Remboursement')) + '</div>' +
      '<div class="nav-titre">Suivre</div><div class="nav-groupe">' +
      L('aller', 'data-vue="classer"', I.banque, 'À classer', actif('classer'), n) +
      L('aller', 'data-vue="historique"', I.liste, 'Historique', actif('historique')) +
      L('aller', 'data-vue="chiffres"', I.chiffres, 'Chiffres', actif('chiffres')) + '</div>' +
      '<div class="espace"></div>' +
      (E.sheetUrl ? '<button class="nav-item" data-act="ouvrirSheet"><span class="nav-ico">' + I.fichier + '</span><span>Ouvrir le Sheet</span></button>' : '') +
      '<button class="nav-item" data-act="reglages"><span class="nav-ico">' + I.reglages + '</span><span>' + esc(S.utilisateur) + ' · Réglages</span></button>' +
      '<div class="cote-version">MIZ VISUEL ' + VERSION + (S.serveur === 'demo' ? ' · DÉMO' : '') + '</div></nav>';
  }

  function rendre() {
    if (!S.serveur) return vueServeur();
    if (!S.session) return vueConnexion();
    const vues = { accueil: vueAccueil, assistant: vueAssistant, classer: vueClasser, historique: vueHistorique, chiffres: vueChiffres };
    (vues[S.vue] || vueAccueil)();
    window.scrollTo(0, S.garderDefilement || 0);
    S.garderDefilement = 0;
  }

  function barre(titre, sousTitre, retour) {
    return '<header class="barre">' +
      (retour ? '<button class="btn-rond" data-act="' + retour + '" aria-label="Retour">' + I.retour + '</button>' : '<img class="logo" src="assets/logo.png" alt="MIZ VISUEL">') +
      '<div class="titre">' + (titre ? esc(titre) : '') + (sousTitre ? '<small>' + esc(sousTitre) + '</small>' : '') + '</div>' +
      (retour ? '' : '<button class="btn-rond" data-act="reglages" aria-label="Réglages">' + I.reglages + '</button>') +
      '</header>' + (S.horsLigne ? '<div class="hors-ligne">Hors ligne : affichage des derniers chiffres connus</div>' : '');
  }

  // ---------------------------------------------------------------- premier lancement
  function vueServeur() {
    poser('<div class="connexion">' +
      '<img class="logo-grand" src="assets/logo.png" alt="MIZ VISUEL">' +
      '<div class="question">Lien du serveur</div>' +
      '<p class="aide">Colle le lien de l\'Application Web Google (il se termine par <span class="mono">/exec</span>). Il est donné une seule fois, à l\'installation.</p>' +
      '<label class="champ"><span>Lien</span><input id="srv" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" autocapitalize="off"></label>' +
      '<div class="espace"></div>' +
      '<button class="btn principal" data-act="validerServeur" style="flex:none;width:100%">Continuer</button>' +
      '<button class="btn" data-act="modeDemo" style="flex:none;width:100%;margin-top:10px">Voir la démo</button>' +
      '<div class="pied-page">MIZ VISUEL ' + VERSION + '</div></div>');
  }

  // ---------------------------------------------------------------- connexion
  function vueConnexion() {
    const C = S.connexion;
    let h = '<div class="connexion"><img class="logo-grand" src="assets/logo.png" alt="MIZ VISUEL">';
    if (!C.utilisateur) {
      h += '<div class="question" style="text-align:center">Qui es-tu ?</div><p class="aide" style="text-align:center">Choisis ton prénom.</p>' +
        '<div class="choix">' + ['Léo', 'Robinson'].map(u =>
          '<button class="opt" style="min-height:84px;align-items:center;font-size:19px" data-act="choisirUtil" data-u="' + u + '">' + u + '</button>').join('') + '</div>';
    } else {
      h += '<div class="question" style="text-align:center">Bonjour ' + esc(C.utilisateur) + '</div>' +
        '<p class="aide" style="text-align:center">Tape ton code à 4 chiffres.' + (S.serveur === 'demo' ? ' (démo : 0000)' : '') + '</p>' +
        '<div class="points' + (C.erreur ? ' erreur' : '') + '">' + [0, 1, 2, 3].map(i => '<span class="' + (i < C.code.length ? 'plein' : '') + '"></span>').join('') + '</div>' +
        '<div class="msg-erreur">' + esc(C.erreur) + '</div>' +
        pave('code') +
        '<button class="btn" data-act="changerUtil" style="flex:none;margin-top:14px;background:none;border:0;color:var(--texte2)">Ce n\'est pas moi</button>';
    }
    h += '<div class="pied-page">MIZ VISUEL ' + VERSION + '</div></div>';
    poser(h);
  }

  function pave(cible) {
    const t = ['1', '2', '3', '4', '5', '6', '7', '8', '9', cible === 'code' ? '' : ',', '0', 'eff'];
    return '<div class="pave">' + t.map(k => k === '' ? '<span></span>'
      : '<button class="' + (k === 'eff' ? 'eff' : '') + '" data-act="touche" data-cible="' + cible + '" data-k="' + k + '">' + (k === 'eff' ? I.effacer : k) + '</button>').join('') + '</div>';
  }

  // ---------------------------------------------------------------- accueil
  function vueAccueil() {
    const E = S.etat;
    if (!E) { poser(barre('', '') + '<main class="page"><div class="vide-liste"><b>Chargement…</b></div></main>'); return; }
    const dettes = qui_doit(E.soldes);
    const aClasser = (E.banque || []).length;
    let h = barre('', '');
    h += '<main class="page"><div class="accueil-grille"><section>';
    h += '<div class="section-titre">Qui doit quoi</div>';
    if (!dettes.length) h += '<div class="carte equilibre"><b>Tout est à l\'équilibre</b>Personne ne doit rien à personne.</div>';
    dettes.forEach((d, i) => {
      h += '<div class="dette"><div class="txt"><b>' + esc(d.de) + '</b> doit à <b>' + esc(d.a) + '</b>' +
        '<span class="montant chiffre">' + fmt(d.montant) + '</span></div>' +
        '<button data-act="regler" data-i="' + i + '">Régler</button></div>';
    });
    h += '<div class="soldes-grille">' + ent().map(e => {
      const v = (E.soldes || {})[e.nom] || 0;
      return '<div class="solde"><div class="nom">' + esc(e.nom) + '</div><div class="val chiffre ' + (v > 0.004 ? 'positif' : v < -0.004 ? 'negatif' : 'nul') + '">' +
        (v > 0.004 ? '+' : '') + fmt(v) + '</div></div>';
    }).join('') + '</div></section><section>';

    h += '<div class="section-titre">Ajouter</div><div class="tuiles tuiles-ajout">' +
      tuile('nouvelle', 'Dépense', 'Un achat, un ticket, une facture', I.moins, 'c-ambre', 'data-mode="Dépense"', true) +
      tuile('nouvelle', 'Recette', 'De l\'argent qui rentre', I.plus, 'c-vert', 'data-mode="Recette"') +
      tuile('nouvelle', 'Remboursement', 'On se rend de l\'argent', I.echange, 'c-bleu', 'data-mode="Remboursement"') +
      '</div>';
    if (estOrdi()) {
      const der = (E.operations || []).slice().sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id)).slice(0, 8);
      h += '<div class="section-titre">Dernières opérations<span class="espace"></span><button data-act="aller" data-vue="historique">Tout voir</button></div>' +
        (der.length ? '<div class="liste">' + der.map(ligneOp).join('') + '</div>' : '<div class="carte vide-liste">Aucune opération pour l\'instant.</div>');
    }
    h += '</section></div>';
    h += '<div class="section-titre suivre">Suivre</div><div class="tuiles suivre">' +
      tuile('aller', 'À classer', 'Mouvements de la banque', I.banque, 'c-ambre', 'data-vue="classer"', false, aClasser) +
      tuile('aller', 'Historique', (E.operations || []).length + ' opération' + ((E.operations || []).length > 1 ? 's' : ''), I.liste, 'c-gris', 'data-vue="historique"') +
      tuile('aller', 'Chiffres', 'Résultat de chaque société', I.chiffres, 'c-gris', 'data-vue="chiffres"', true) +
      '</div>';
    h += '<div class="pied-page">MIZ VISUEL ' + VERSION + ' · ' + esc(S.utilisateur) + (S.serveur === 'demo' ? ' · DÉMO' : '') + '</div></main>';
    poser(h);
  }

  function tuile(act, lib, sous, ico, coul, attrs, grande, badge) {
    return '<button class="tuile' + (grande ? ' grande' : '') + '" data-act="' + act + '" ' + attrs + '>' +
      '<div class="ico ' + coul + '">' + ico + '</div><div><div class="lib">' + esc(lib) + '</div><div class="sous">' + esc(sous) + '</div></div>' +
      (badge ? '<span class="badge">' + badge + '</span>' : '') + '</button>';
  }

  // ================================================================ assistant (dépense / recette / remboursement)
  function nouvelAssistant(mode, base) {
    base = base || {};
    const etapes = {
      'Dépense': ['justif', 'montant', 'details', 'payeur', 'partage', 'recap'],
      'Recette': ['montant', 'details', 'payeur', 'partage', 'recap'],
      'Remboursement': ['montant', 'de', 'a', 'recap'],
    }[mode].slice();
    if (base.editId) { const i = etapes.indexOf('justif'); if (i >= 0) etapes.splice(i, 1); }
    if (base.banqueRef) { const i = etapes.indexOf('payeur'); if (i >= 0) etapes.splice(i, 1); }
    const cle0 = (S.etat && S.etat.cles && S.etat.cles[0]) || { nom: '50/50 LF · RB', parts: { LF: .5, RB: .5, MIZ: 0 } };
    const op = Object.assign({
      type: mode, date: auj(), libelle: '', tiers: '', categorie: '', ttc: 0, tva: 0,
      payePar: '', vers: '', parts: Object.assign({}, cle0.parts), cle: cle0.nom, note: '', plSociete: '',
    }, base.op || {});
    const tva = op.ttc > 0 && op.tva > 0 ? op.tva / (op.ttc - op.tva) : (base.op ? 0 : (mode === 'Remboursement' ? 0 : 0.2));
    const tauxConnus = [0.2, 0.1, 0.055, 0];
    let taux = tauxConnus.find(t => Math.abs(t - tva) < 0.002);
    if (taux === undefined) taux = 'autre';
    S.W = {
      mode, etapes, i: 0, op,
      montantTxt: op.ttc ? String(op.ttc).replace('.', ',') : '',
      taux, tvaTxt: taux === 'autre' ? String(op.tva).replace('.', ',') : '',
      justif: null, envoyerPl: false,
      editId: base.editId || '', banqueRef: base.banqueRef || '',
      perso: !(S.etat && S.etat.cles || []).some(c => c.nom === op.cle),
      retour: base.retour || 'accueil',
    };
    S.vue = 'assistant';
    rendre();
  }

  const lireMontant = t => { const n = parseFloat(String(t || '').replace(',', '.')); return isNaN(n) ? 0 : n; };

  function calculerTva(W) {
    const ttc = lireMontant(W.montantTxt);
    if (W.mode === 'Remboursement') return 0;
    if (W.taux === 'autre') return Math.min(lireMontant(W.tvaTxt), ttc);
    return arr(ttc - ttc / (1 + W.taux));
  }

  function etapeValide(W) {
    const o = W.op, e = W.etapes[W.i];
    if (e === 'montant') return lireMontant(W.montantTxt) > 0;
    if (e === 'details') return !!(o.libelle.trim() || o.tiers.trim()) && !!o.categorie && !!o.date;
    if (e === 'payeur' || e === 'de') return !!o.payePar;
    if (e === 'a') return !!o.vers && o.vers !== o.payePar;
    if (e === 'partage') return Math.abs((o.parts.LF || 0) + (o.parts.RB || 0) + (o.parts.MIZ || 0) - 1) < 0.001;
    return true;
  }

  function vueAssistant() {
    const W = S.W, o = W.op, e = W.etapes[W.i];
    const titre = W.editId ? 'Modifier' : W.banqueRef ? 'Classer' : W.mode === 'Dépense' ? 'Nouvelle dépense' : W.mode === 'Recette' ? 'Nouvelle recette' : 'Remboursement';
    let h = barre(titre, 'Étape ' + (W.i + 1) + ' sur ' + W.etapes.length, 'etapePrec');
    h += '<div class="etapes etroite">' + W.etapes.map((x, i) => '<span class="' + (i < W.i ? 'fait' : i === W.i ? 'cours' : '') + '"></span>').join('') + '</div>';
    h += '<main class="page etroite">';

    if (e === 'justif') {
      h += '<div class="question">Le justificatif</div><p class="aide">Prends le ticket ou la facture en photo. Il sera rangé dans le Drive et pourra partir dans Pennylane.</p>';
      if (W.justif) {
        h += '<div class="apercu">' + (W.justif.apercu ? '<img src="' + W.justif.apercu + '" alt="">' : '<div class="pdf"><b>' + esc(W.justif.nom) + '</b>PDF prêt</div>') + '</div>' +
          '<div class="choix"><button class="opt" data-act="prendrePhoto">' + 'Reprendre la photo</button><button class="opt" data-act="retirerJustif">Retirer</button></div>';
      } else {
        h += '<div class="tuiles">' +
          tuile('prendrePhoto', 'Prendre en photo', 'Ouvre l\'appareil photo', I.photo, 'c-ambre', '', true) +
          tuile('choisirFichier', 'Choisir un fichier', 'Photo ou PDF', I.fichier, 'c-gris', '') +
          tuile('etapeSuiv', 'Plus tard', 'Ajouter le justificatif ensuite', I.plusTard, 'c-gris', '') + '</div>';
      }
    }

    if (e === 'montant') {
      const ttc = lireMontant(W.montantTxt), tva = calculerTva(W);
      h += '<div class="question">' + (W.mode === 'Remboursement' ? 'Combien est rendu ?' : 'Montant TTC') + '</div>';
      h += '<div class="affiche-montant' + (W.montantTxt ? '' : ' vide') + '">' + esc(W.montantTxt || '0') + '<span class="euro">€</span></div>';
      h += '<div class="sous-montant">' + (W.mode !== 'Remboursement' && ttc > 0 ? 'HT ' + fmt(ttc - tva) + ' · TVA ' + fmt(tva) : '') + '</div>';
      if (W.mode !== 'Remboursement') {
        h += '<div class="puces" style="justify-content:center;margin-top:12px">' + [[0.2, '20 %'], [0.1, '10 %'], [0.055, '5,5 %'], [0, 'Sans TVA'], ['autre', 'Autre']].map(([t, l]) =>
          '<button class="puce' + (W.taux === t ? ' sel' : '') + '" data-act="taux" data-t="' + t + '">' + l + '</button>').join('') + '</div>';
        if (W.taux === 'autre') h += '<label class="champ" style="margin-top:12px"><span>Montant de la TVA (€)</span><input id="tvaTxt" inputmode="decimal" value="' + esc(W.tvaTxt) + '" placeholder="0,00"></label>';
      }
      h += pave('montant');
    }

    if (e === 'details') {
      const cats = ((S.etat && S.etat.categories) || []).filter(c => c.type === W.mode);
      const tiersConnus = [...new Set(((S.etat && S.etat.operations) || []).map(x => x.tiers).filter(Boolean))].slice(0, 200);
      h += '<div class="question">C\'est quoi ?</div><p class="aide">Le plus simple possible : on doit comprendre dans 6 mois.</p>' +
        '<label class="champ"><span>' + (W.mode === 'Recette' ? 'Client' : 'Fournisseur / magasin') + '</span><input id="tiers" list="tiersListe" value="' + esc(o.tiers) + '" placeholder="' + (W.mode === 'Recette' ? 'Ex : Databricks' : 'Ex : Total, SNCF, Thomann') + '" autocomplete="off"></label>' +
        '<datalist id="tiersListe">' + tiersConnus.map(t => '<option value="' + esc(t) + '">').join('') + '</datalist>' +
        '<label class="champ"><span>Libellé</span><input id="libelle" value="' + esc(o.libelle) + '" placeholder="' + (W.mode === 'Recette' ? 'Ex : Encodage lumière décembre' : 'Ex : Gasoil tournée Sniper') + '" autocomplete="off"></label>' +
        '<label class="champ"><span>Date</span><input id="date" type="date" value="' + esc(o.date) + '"></label>' +
        '<div class="champ"><span>Catégorie</span></div><div class="puces">' + cats.map(c =>
          '<button class="puce' + (o.categorie === c.nom ? ' sel' : '') + '" data-act="categorie" data-v="' + esc(c.nom) + '">' + esc(c.nom) + '</button>').join('') + '</div>';
    }

    if (e === 'payeur' || e === 'de' || e === 'a') {
      let q, aide, liste, champ;
      if (e === 'payeur' && W.mode === 'Dépense') { q = 'Qui a payé ?'; aide = 'Avec quelle carte ou quel compte l\'argent est sorti.'; liste = ent(); champ = 'payePar'; }
      else if (e === 'payeur') { q = 'Qui a encaissé ?'; aide = 'Sur quel compte l\'argent est arrivé.'; liste = societes(); champ = 'payePar'; }
      else if (e === 'de') { q = 'Qui rend l\'argent ?'; aide = 'Celui qui fait le virement.'; liste = ent(); champ = 'payePar'; }
      else { q = 'À qui ?'; aide = 'Celui qui reçoit le virement.'; liste = ent().filter(x => x.nom !== o.payePar); champ = 'vers'; }
      h += '<div class="question">' + q + '</div><p class="aide">' + aide + '</p><div class="choix un">' + liste.map(x =>
        '<button class="opt' + (o[champ] === x.nom ? ' sel' : '') + '" data-act="choisirEnt" data-champ="' + champ + '" data-v="' + esc(x.nom) + '">' + esc(x.nom) +
        '<small>' + (x.type === 'Société' ? 'Compte de la société' : 'De sa poche (note de frais)') + '</small></button>').join('') + '</div>';
    }

    if (e === 'partage') {
      const cles = (S.etat && S.etat.cles) || [];
      h += '<div class="question">' + (W.mode === 'Dépense' ? 'Pour qui est la dépense ?' : 'À qui revient la recette ?') + '</div>' +
        '<p class="aide">Comment la répartir entre les sociétés.</p>' + barrePartage(o.parts) +
        '<div class="choix">' + cles.map((c, i) => '<button class="opt' + (!W.perso && o.cle === c.nom ? ' sel' : '') + '" data-act="cle" data-i="' + i + '">' + esc(c.nom) +
          '<small>' + ['LF', 'RB', 'MIZ'].filter(k => c.parts[k] > 0).map(k => k + ' ' + pct(c.parts[k])).join(' · ') + '</small></button>').join('') +
        '<button class="opt' + (W.perso ? ' sel' : '') + '" data-act="clePerso">Personnalisé<small>Je règle moi-même</small></button></div>';
      if (W.perso) {
        const tot = (o.parts.LF || 0) + (o.parts.RB || 0) + (o.parts.MIZ || 0);
        h += '<div class="carte" style="margin-top:14px">' + societes().map(s =>
          '<div class="reglage-part"><span class="nom">' + esc(s.nom) + '</span>' +
          '<button data-act="part" data-c="' + s.code + '" data-d="-0.05">−</button><span class="val">' + Math.round((o.parts[s.code] || 0) * 100) + '%</span>' +
          '<button data-act="part" data-c="' + s.code + '" data-d="0.05">+</button></div>').join('') +
          '<div class="total-part ' + (Math.abs(tot - 1) < 0.001 ? 'positif' : 'negatif') + '">Total ' + Math.round(tot * 100) + ' %' + (Math.abs(tot - 1) < 0.001 ? '' : ' : il faut 100 %') + '</div></div>';
      }
    }

    if (e === 'recap') h += recap(W);

    h += '</main>';
    const dernier = W.i === W.etapes.length - 1;
    const masquerSuiv = e === 'justif' && !W.justif;
    h += '<div class="pied etroite">' + (masquerSuiv ? '' : '<button class="btn principal" data-act="' + (dernier ? 'enregistrer' : 'etapeSuiv') + '"' + (etapeValide(W) ? '' : ' disabled') + '>' +
      (dernier ? (W.editId ? 'Enregistrer les modifications' : 'Enregistrer') : 'Suivant') + '</button>') + '</div>';
    h += '<input type="file" id="photoIn" class="cache" accept="image/*" capture="environment"><input type="file" id="fichierIn" class="cache" accept="image/*,application/pdf">';
    poser(h);
    lierChamps();
  }

  function barrePartage(parts) {
    return '<div class="barre-partage">' + societes().map(s => {
      const p = parts[s.code] || 0;
      return p > 0 ? '<div style="flex:' + p + ';background:' + COUL[s.code] + '">' + (p >= 0.12 ? s.code + ' ' + pct(p) : '') + '</div>' : '';
    }).join('') + '</div><div class="legende-partage">' + societes().map(s => '<span><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:' + COUL[s.code] + ';margin-right:4px"></i>' + esc(court(s.nom)) + '</span>').join('') + '</div>';
  }

  function recap(W) {
    const o = W.op, ttc = lireMontant(W.montantTxt), tva = calculerTva(W);
    let h = '<div class="question">On vérifie</div><p class="aide">Tout est bon ? Enregistre.</p><div class="carte recap">';
    h += '<div class="gros ' + (W.mode === 'Recette' ? 'positif' : W.mode === 'Remboursement' ? 'c-bleu' : '') + '">' + (W.mode === 'Recette' ? '+' : '') + fmt(ttc) + '</div>';
    const L = (a, b) => '<div class="ligne"><span>' + a + '</span><span>' + b + '</span></div>';
    if (W.mode === 'Remboursement') {
      h += L('De', esc(o.payePar)) + L('À', esc(o.vers));
    } else {
      h += L('Type', W.mode) + L(W.mode === 'Recette' ? 'Client' : 'Fournisseur', esc(o.tiers || '—')) + L('Libellé', esc(o.libelle || '—')) +
        L('Catégorie', esc(o.categorie)) + L('Date', dateLongue(o.date)) + L('HT / TVA', fmt(ttc - tva) + ' / ' + fmt(tva)) +
        L(W.mode === 'Dépense' ? 'Payé par' : 'Encaissé par', esc(o.payePar)) +
        L('Partage', ['LF', 'RB', 'MIZ'].filter(k => o.parts[k] > 0).map(k => k + ' ' + pct(o.parts[k])).join(' · '));
    }
    h += '</div>';
    if (W.mode === 'Remboursement') h += '<label class="champ" style="margin-top:14px"><span>Date du virement</span><input id="date" type="date" value="' + esc(o.date) + '"></label>';
    if (W.mode === 'Dépense' && W.justif) {
      const pl = (S.etat && S.etat.pennylane) || {};
      const connectees = societes().filter(s => pl[s.code]);
      if (connectees.length) {
        if (!o.plSociete) {
          const payeur = societes().find(s => s.nom === o.payePar);
          const grosse = societes().slice().sort((a, b) => (o.parts[b.code] || 0) - (o.parts[a.code] || 0))[0];
          o.plSociete = ((payeur && pl[payeur.code]) ? payeur : (pl[grosse.code] ? grosse : connectees[0])).nom;
        }
        h += '<div class="carte bascule" style="margin-top:14px" data-act="basculePl"><div class="txt"><b>Envoyer dans Pennylane</b><small>Le justificatif part comme facture fournisseur</small></div><div class="inter' + (W.envoyerPl ? ' on' : '') + '"></div></div>';
        if (W.envoyerPl) h += '<div class="champ" style="margin-top:12px"><span>Dans le Pennylane de</span></div><div class="puces">' + connectees.map(s =>
          '<button class="puce' + (o.plSociete === s.nom ? ' sel' : '') + '" data-act="plSociete" data-v="' + esc(s.nom) + '">' + esc(s.nom) + '</button>').join('') + '</div>';
      }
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
    if (tv) tv.addEventListener('input', () => { W.tvaTxt = tv.value; majSousMontant(); });
    ['photoIn', 'fichierIn'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', () => el.files[0] && lireJustif(el.files[0]).then(j => { W.justif = j; rendre(); }).catch(err => toast(err.message, true)));
    });
  }
  function majBouton() {
    const b = document.querySelector('.pied .btn.principal');
    if (b && S.W) b.disabled = !etapeValide(S.W);
  }
  function majSousMontant() {
    const W = S.W, ttc = lireMontant(W.montantTxt), tva = calculerTva(W);
    const el = document.querySelector('.sous-montant');
    if (el) el.textContent = W.mode !== 'Remboursement' && ttc > 0 ? 'HT ' + fmt(ttc - tva) + ' · TVA ' + fmt(tva) : '';
  }

  async function enregistrer() {
    const W = S.W, o = W.op;
    const ttc = arr(lireMontant(W.montantTxt));
    const op = {
      type: W.mode, date: o.date, libelle: o.libelle.trim() || (W.mode === 'Remboursement' ? 'Remboursement' : ''), tiers: o.tiers.trim(),
      categorie: o.categorie, ttc, tva: arr(calculerTva(W)), payePar: o.payePar, vers: o.vers,
      parts: o.parts, cle: W.perso ? 'Personnalisé' : o.cle, note: o.note, plSociete: W.envoyerPl ? o.plSociete : undefined,
    };
    const justificatif = W.justif ? { base64: W.justif.base64, plSociete: W.envoyerPl ? o.plSociete : '' } : null;
    charge(true, W.justif ? 'Envoi du justificatif…' : 'Enregistrement…');
    try {
      let rep;
      if (W.editId) rep = await api('modifier', { id: W.editId, op }, true);
      else if (W.banqueRef) rep = await api('classer', { ref: W.banqueRef, op, justificatif, envoyerPennylane: W.envoyerPl }, true);
      else rep = await api('ajouter', { op, justificatif, envoyerPennylane: W.envoyerPl }, true);
      toast(rep.message || 'Enregistré.', /refusé|erreur/i.test(rep.message || ''));
      const retour = W.retour;
      S.W = null; S.vue = retour;
      await rafraichir(true);
    } catch (e) {
      toast(e.message, true);
    } finally { charge(false); }
  }

  // ---------------------------------------------------------------- justificatif : photo → PDF
  function lireJustif(fichier) {
    return new Promise((ok, ko) => {
      const lecteur = new FileReader();
      if (fichier.type === 'application/pdf') {
        lecteur.onload = () => ok({ nom: fichier.name, base64: String(lecteur.result).split(',')[1], apercu: '' });
        lecteur.onerror = () => ko(new Error('Lecture du fichier impossible.'));
        lecteur.readAsDataURL(fichier);
        return;
      }
      lecteur.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1800, r = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
          const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
          const jpeg = c.toDataURL('image/jpeg', 0.82);
          const octets = Uint8Array.from(atob(jpeg.split(',')[1]), ch => ch.charCodeAt(0));
          ok({ nom: 'justificatif.pdf', base64: versBase64(pdfDepuisJpeg(octets, c.width, c.height)), apercu: jpeg });
        };
        img.onerror = () => ko(new Error('Image illisible.'));
        img.src = lecteur.result;
      };
      lecteur.onerror = () => ko(new Error('Lecture du fichier impossible.'));
      lecteur.readAsDataURL(fichier);
    });
  }

  /** Un PDF A4 d'une page avec la photo du ticket (Pennylane n'accepte que les PDF). */
  function pdfDepuisJpeg(jpeg, w, h) {
    const PW = 595.28, PH = 841.89, M = 24;
    const s = Math.min((PW - 2 * M) / w, (PH - 2 * M) / h);
    const dw = w * s, dh = h * s, dx = (PW - dw) / 2, dy = (PH - dh) / 2;
    const enc = new TextEncoder();
    const morceaux = []; const offsets = []; let taille = 0;
    const ajoute = b => { const u = typeof b === 'string' ? enc.encode(b) : b; morceaux.push(u); taille += u.length; };
    ajoute('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const obj = (n, contenu) => { offsets[n] = taille; ajoute(n + ' 0 obj\n'); contenu(); ajoute('\nendobj\n'); };
    obj(1, () => ajoute('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => ajoute('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
    obj(3, () => ajoute('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>'));
    obj(4, () => { ajoute('<< /Type /XObject /Subtype /Image /Width ' + w + ' /Height ' + h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n'); ajoute(jpeg); ajoute('\nendstream'); });
    const flux = 'q ' + dw.toFixed(2) + ' 0 0 ' + dh.toFixed(2) + ' ' + dx.toFixed(2) + ' ' + dy.toFixed(2) + ' cm /Im0 Do Q';
    obj(5, () => ajoute('<< /Length ' + flux.length + ' >>\nstream\n' + flux + '\nendstream'));
    const xref = taille;
    let t = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) t += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    t += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
    ajoute(t);
    const out = new Uint8Array(taille); let p = 0;
    morceaux.forEach(m => { out.set(m, p); p += m.length; });
    return out;
  }
  function versBase64(u8) {
    let s = ''; const pas = 0x8000;
    for (let i = 0; i < u8.length; i += pas) s += String.fromCharCode.apply(null, u8.subarray(i, i + pas));
    return btoa(s);
  }

  // ================================================================ à classer
  function vueClasser() {
    const E = S.etat || {}, liste = (E.banque || []).slice().sort((a, b) => b.date.localeCompare(a.date));
    const pl = E.pennylane || {};
    const connectees = societes().filter(s => pl[s.code]).length;
    let h = barre('À classer', E.derniereSynchro ? 'Banque récupérée le ' + E.derniereSynchro : 'Mouvements Pennylane', 'accueil');
    h += '<main class="page">';
    h += '<button class="btn" style="width:100%;flex:none;display:flex;align-items:center;justify-content:center;gap:10px" data-act="synchroniser">' +
      '<span style="width:20px;height:20px;display:inline-block">' + I.synchro + '</span>Récupérer la banque maintenant</button>';
    if (!connectees) h += '<div class="carte" style="margin-top:14px;color:var(--texte2);font-size:14px"><b style="color:var(--ambre)">Pennylane n\'est pas encore connecté.</b><br>Dans le Google Sheet : menu MIZ VISUEL › Connecter Pennylane.</div>';
    if (!liste.length) h += '<div class="vide-liste"><b>Rien à classer</b>Tous les mouvements de la banque sont rangés.</div>';
    else {
      h += '<p class="aide" style="margin-top:16px">Touche un mouvement pour dire ce que c\'est et pour qui.</p><div class="liste">' + liste.map(b =>
        '<button class="item" data-act="ouvrirBanque" data-ref="' + esc(b.ref) + '"><div class="pastille ' + (b.montant < 0 ? 'c-ambre' : 'c-vert') + '">' + (b.montant < 0 ? I.moins : I.plus) + '</div>' +
        '<div class="corps"><div class="l1">' + esc(b.libelle || 'Mouvement') + '</div><div class="l2">' + esc(b.societe) + ' · ' + dateFr(b.date) + '</div></div>' +
        '<div class="droite"><div class="mt ' + (b.montant < 0 ? '' : 'positif') + '">' + (b.montant > 0 ? '+' : '') + fmt(b.montant) + '</div></div></button>').join('') + '</div>';
    }
    h += '</main>';
    poser(h);
  }

  function ouvrirBanque(ref) {
    const b = ((S.etat && S.etat.banque) || []).find(x => x.ref === ref);
    if (!b) return;
    const f = feuille('<h3>' + esc(b.libelle || 'Mouvement') + '</h3><p class="aide">' + esc(b.societe) + ' · ' + dateLongue(b.date) + '</p>' +
      '<div class="recap"><div class="gros ' + (b.montant > 0 ? 'positif' : '') + '">' + (b.montant > 0 ? '+' : '') + fmt(b.montant) + '</div></div>' +
      '<div class="actions"><button class="btn principal" data-act="classerBanque" data-ref="' + esc(ref) + '">' + (b.montant < 0 ? 'C\'est une dépense' : 'C\'est une recette') + '</button>' +
      '<button class="btn" data-act="ignorerBanque" data-ref="' + esc(ref) + '">Ignorer (virement entre nos comptes, doublon…)</button>' +
      '<button class="btn" data-act="fermerFeuille">Annuler</button></div>');
    return f;
  }

  // ================================================================ historique
  function vueHistorique() {
    const E = S.etat || {};
    let ops = (E.operations || []).slice();
    if (S.filtreType !== 'Tout') ops = ops.filter(o => o.type === S.filtreType);
    if (S.filtreEntite) {
      const code = (ent().find(e => e.nom === S.filtreEntite) || {}).code;
      ops = ops.filter(o => o.payePar === S.filtreEntite || o.vers === S.filtreEntite || (o.parts && o.parts[code] > 0));
    }
    ops.sort((a, b) => (b.date + b.id).localeCompare(a.date + a.id));
    let h = barre('Historique', ops.length + ' opération' + (ops.length > 1 ? 's' : ''), 'accueil');
    h += '<main class="page">';
    h += '<div class="puces defile">' + [['Tout', 'Tout'], ['Dépense', 'Dépenses'], ['Recette', 'Recettes'], ['Remboursement', 'Remboursements']].map(([v, l]) =>
      '<button class="puce' + (S.filtreType === v ? ' sel' : '') + '" data-act="filtreType" data-v="' + v + '">' + l + '</button>').join('') + '</div>';
    h += '<div class="puces defile" style="margin-top:8px">' + [{ nom: '' }].concat(ent()).map(e =>
      '<button class="puce' + (S.filtreEntite === e.nom ? ' sel' : '') + '" data-act="filtreEntite" data-v="' + esc(e.nom) + '">' + (e.nom ? esc(court(e.nom)) : 'Tout le monde') + '</button>').join('') + '</div>';
    if (!ops.length) h += '<div class="vide-liste"><b>Aucune opération</b>Ajoute une dépense depuis l\'accueil.</div>';
    let moisCourant = '';
    ops.forEach((o, i) => {
      const m = o.date.slice(0, 7);
      if (m !== moisCourant) {
        if (moisCourant) h += '</div>';
        const [y, mm] = m.split('-').map(Number);
        h += '<div class="mois"><span>' + MOIS[mm - 1] + ' ' + y + '</span></div><div class="liste">';
        moisCourant = m;
      }
      h += ligneOp(o);
      if (i === ops.length - 1) h += '</div>';
    });
    h += '</main>';
    poser(h);
  }

  function ligneOp(o) {
    const ico = o.type === 'Recette' ? I.plus : o.type === 'Remboursement' ? I.echange : I.moins;
    const coul = o.type === 'Recette' ? 'c-vert' : o.type === 'Remboursement' ? 'c-bleu' : 'c-ambre';
    const l2 = o.type === 'Remboursement' ? court(o.payePar) + ' → ' + court(o.vers) : (o.categorie || '') + ' · ' + court(o.payePar || '');
    let etat = '';
    if (o.type === 'Dépense') {
      if (o.plStatut === 'Envoyé') etat = '<div class="etat positif">Pennylane ✓</div>';
      else if (o.plStatut === 'Erreur') etat = '<div class="etat negatif">Pennylane ✕</div>';
      else if (!o.justif) etat = '<div class="etat c-ambre">Sans justificatif</div>';
    }
    return '<button class="item" data-act="detail" data-id="' + esc(o.id) + '"><div class="pastille ' + coul + '">' + ico + '</div>' +
      '<div class="corps"><div class="l1">' + esc(o.tiers || o.libelle || o.type) + '</div><div class="l2">' + esc(dateFr(o.date)) + ' · ' + esc(l2) + '</div></div>' +
      '<div class="droite"><div class="mt ' + (o.type === 'Recette' ? 'positif' : o.type === 'Remboursement' ? 'c-bleu' : '') + '">' + (o.type === 'Recette' ? '+' : '') + fmt(o.ttc) + '</div>' + etat + '</div></button>';
  }

  function detail(id) {
    const o = ((S.etat && S.etat.operations) || []).find(x => x.id === id);
    if (!o) return;
    const L = (a, b) => b ? '<div class="ligne"><span>' + a + '</span><span>' + b + '</span></div>' : '';
    const pl = (S.etat && S.etat.pennylane) || {};
    const plOk = societes().some(s => pl[s.code]);
    let h = '<h3>' + esc(o.tiers || o.libelle || o.type) + '</h3><p class="aide">' + esc(o.type) + ' · ' + dateLongue(o.date) + '</p>' +
      '<div class="recap"><div class="gros ' + (o.type === 'Recette' ? 'positif' : o.type === 'Remboursement' ? 'c-bleu' : '') + '">' + fmt(o.ttc) + '</div>';
    if (o.type === 'Remboursement') h += L('De', esc(o.payePar)) + L('À', esc(o.vers));
    else h += L('Libellé', esc(o.libelle)) + L('Catégorie', esc(o.categorie)) + L('HT / TVA', fmt(o.ht) + ' / ' + fmt(o.tva)) +
      L(o.type === 'Dépense' ? 'Payé par' : 'Encaissé par', esc(o.payePar)) +
      L('Partage', ['LF', 'RB', 'MIZ'].filter(k => o.parts[k] > 0).map(k => k + ' ' + pct(o.parts[k])).join(' · ')) +
      L('Justificatif', o.justif ? 'Oui' : '<span class="c-ambre">Non</span>') +
      (o.type === 'Dépense' ? L('Pennylane', esc(o.plStatut === 'Envoyé' ? 'Envoyé (' + court(o.plSociete || '') + ')' : o.plStatut === 'Erreur' ? 'Erreur : ' + (o.plRef || '') : o.plStatut || 'Non')) : '');
    h += L('Note', esc(o.note)) + L('Saisi par', esc(o.saisiPar) + (o.source && o.source !== 'App' ? ' · ' + esc(o.source) : '')) + '</div>';
    h += '<div class="actions">';
    if (o.type !== 'Remboursement' && !o.justif) h += '<button class="btn principal" data-act="ajouterJustif" data-id="' + esc(o.id) + '">Ajouter le justificatif</button>';
    if (o.type === 'Dépense' && o.justif && o.plStatut !== 'Envoyé' && plOk) h += '<button class="btn principal" data-act="renvoyerPl" data-id="' + esc(o.id) + '">Envoyer à Pennylane</button>';
    h += '<button class="btn" data-act="modifier" data-id="' + esc(o.id) + '">Modifier</button>' +
      '<button class="btn danger" data-act="supprimer" data-id="' + esc(o.id) + '">Supprimer</button></div>' +
      '<input type="file" id="justifIn" class="cache" accept="image/*,application/pdf">';
    const f = feuille(h);
    const inp = f.querySelector('#justifIn');
    inp.addEventListener('change', () => {
      if (!inp.files[0]) return;
      lireJustif(inp.files[0]).then(j => {
        if (o.type === 'Dépense' && plOk) {
          feuille('<h3>Justificatif prêt</h3><p class="aide">On l\'envoie aussi dans Pennylane ?</p><div class="actions">' +
            societes().filter(s => pl[s.code]).map(s => '<button class="btn principal" data-act="envoyerJustif" data-id="' + esc(o.id) + '" data-pl="' + esc(s.nom) + '">Oui, dans ' + esc(s.nom) + '</button>').join('') +
            '<button class="btn" data-act="envoyerJustif" data-id="' + esc(o.id) + '" data-pl="">Non, juste le garder</button></div>');
          S.justifEnAttente = j;
        } else { S.justifEnAttente = j; envoyerJustif(o.id, ''); }
      }).catch(e => toast(e.message, true));
    });
  }

  async function envoyerJustif(id, plSociete) {
    fermerFeuille();
    const j = S.justifEnAttente; S.justifEnAttente = null;
    if (!j) return;
    try {
      const rep = await api('justificatif', { id, justificatif: { base64: j.base64, plSociete }, envoyerPennylane: !!plSociete });
      toast(rep.message, /refusé/i.test(rep.message));
      S.garderDefilement = window.scrollY;
      await rafraichir(true);
    } catch (e) { toast(e.message, true); }
  }

  // ================================================================ chiffres
  function vueChiffres() {
    const E = S.etat || {}, ops = E.operations || [];
    const annees = [...new Set(ops.map(o => +o.date.slice(0, 4)).concat([new Date().getFullYear()]))].sort();
    const codes = S.societeChiffres === 'Toutes' ? ['LF', 'RB', 'MIZ'] : [S.societeChiffres];
    const part = o => codes.reduce((t, c) => t + ((o.parts && o.parts[c]) || 0), 0);
    const doAn = ops.filter(o => +o.date.slice(0, 4) === S.annee && o.type !== 'Remboursement');
    let rec = 0, dep = 0;
    const parMois = Array.from({ length: 12 }, () => ({ r: 0, d: 0 }));
    const parCat = {};
    doAn.forEach(o => {
      const v = o.ht * part(o); if (!v) return;
      const m = +o.date.slice(5, 7) - 1;
      if (o.type === 'Recette') { rec += v; parMois[m].r += v; }
      else { dep += v; parMois[m].d += v; parCat[o.categorie || 'Sans catégorie'] = (parCat[o.categorie || 'Sans catégorie'] || 0) + v; }
    });
    const res = rec - dep;
    const maxM = Math.max(1, ...parMois.map(x => Math.max(x.r, x.d)));
    const cats = Object.entries(parCat).sort((a, b) => b[1] - a[1]);
    const maxC = Math.max(1, ...cats.map(c => c[1]));

    let h = barre('Chiffres', 'Montants HT, selon la part de chaque société', 'accueil');
    h += '<main class="page">';
    h += '<div class="puces defile">' + annees.map(a => '<button class="puce' + (S.annee === a ? ' sel' : '') + '" data-act="annee" data-v="' + a + '">' + a + '</button>').join('') + '</div>';
    h += '<div class="choix" style="grid-template-columns:repeat(4,1fr);margin-top:10px">' + [['Toutes', 'Toutes']].concat(societes().map(s => [s.code, s.code])).map(([v, l]) =>
      '<button class="opt' + (S.societeChiffres === v ? ' sel' : '') + '" style="min-height:46px;text-align:center;align-items:center" data-act="societeChiffres" data-v="' + v + '">' + l + '</button>').join('') + '</div>';
    h += '<div class="section-titre">' + (S.societeChiffres === 'Toutes' ? 'Les 3 sociétés' : esc(nomDe(S.societeChiffres))) + ' · ' + S.annee + '</div>';
    h += '<div class="kpis"><div class="kpi large"><div class="nom">Résultat</div><div class="val ' + (res > 0.004 ? 'positif' : res < -0.004 ? 'negatif' : '') + '">' + fmt(res) + '</div></div>' +
      '<div class="kpi"><div class="nom">Recettes</div><div class="val positif">' + fmt(rec) + '</div></div>' +
      '<div class="kpi"><div class="nom">Dépenses</div><div class="val c-ambre">' + fmt(dep) + '</div></div></div>';
    h += '<div class="duo"><div><div class="section-titre">Mois par mois</div><div class="carte"><div class="histo">' + parMois.map((x, i) =>
      '<div class="col"><div class="barres"><div class="b r" style="height:' + (x.r / maxM * 100) + '%"></div><div class="b d" style="height:' + (x.d / maxM * 100) + '%"></div></div><div class="m">' + MOIS_C[i] + '</div></div>').join('') +
      '</div><div class="legende"><span><i style="background:var(--vert)"></i>Recettes</span><span><i style="background:var(--ambre)"></i>Dépenses</span></div></div>';
    h += '</div><div><div class="section-titre">Où part l\'argent</div><div class="carte">' + (cats.length ? cats.map(([c, v]) =>
      '<div class="cat-ligne"><div class="h"><span>' + esc(c) + '</span><span>' + fmt(v) + '</span></div><div class="jauge"><div style="width:' + (v / maxC * 100) + '%"></div></div></div>').join('')
      : '<div class="vide-liste" style="padding:20px">Pas encore de dépense sur ' + S.annee + '.</div>') + '</div></div></div>';
    h += '</main>';
    poser(h);
  }

  // ================================================================ réglages
  function reglages() {
    const E = S.etat || {};
    const pl = E.pennylane || {};
    feuille('<h3>' + esc(S.utilisateur) + '</h3><p class="aide">MIZ VISUEL ' + VERSION + (E.version && E.version !== VERSION ? ' · serveur ' + esc(E.version) : '') + (S.serveur === 'demo' ? ' · démo' : '') + '</p>' +
      '<div class="carte recap">' + societes().map(s => '<div class="ligne"><span>Pennylane ' + esc(s.nom) + '</span><span class="' + (pl[s.code] ? 'positif' : 'c-gris') + '">' + (pl[s.code] ? 'Connecté' : 'Non connecté') + '</span></div>').join('') +
      '<div class="ligne"><span>Banque récupérée</span><span>' + esc(E.derniereSynchro || 'jamais') + '</span></div></div>' +
      '<div class="actions">' +
      '<button class="btn" data-act="actualiser">Actualiser les chiffres</button>' +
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
    changerServeur() { fermerFeuille(); deconnecter(true); LS.del('miz_serveur'); S.serveur = S.serveur === 'demo' ? (CFG.SERVEUR || '') : ''; rendre(); },
    choisirUtil(d) { S.connexion = { utilisateur: d.u, code: '', erreur: '' }; rendre(); },
    changerUtil() { S.connexion = { utilisateur: '', code: '', erreur: '' }; rendre(); },
    touche(d) {
      vibrer();
      if (d.cible === 'code') {
        const C = S.connexion;
        if (d.k === 'eff') C.code = C.code.slice(0, -1); else if (C.code.length < 4) C.code += d.k;
        C.erreur = '';
        rendre();
        if (C.code.length === 4) connexion();
        return;
      }
      const W = S.W;
      let t = W.montantTxt;
      if (d.k === 'eff') t = t.slice(0, -1);
      else if (d.k === ',') { if (t.indexOf(',') < 0) t = (t || '0') + ','; }
      else {
        if (t.indexOf(',') >= 0 && t.split(',')[1].length >= 2) return;
        if (t.replace(',', '').length >= 8) return;
        t = (t === '0' ? '' : t) + d.k;
      }
      W.montantTxt = t;
      const a = document.querySelector('.affiche-montant');
      if (a) { a.innerHTML = esc(t || '0') + '<span class="euro">€</span>'; a.classList.toggle('vide', !t); }
      majSousMontant(); majBouton();
    },
    taux(d) { S.W.taux = d.t === 'autre' ? 'autre' : parseFloat(d.t); rendre(); },
    categorie(d) { S.W.op.categorie = d.v; rendre(); },
    choisirEnt(d) {
      S.W.op[d.champ] = d.v;
      if (d.champ === 'payePar' && S.W.op.vers === d.v) S.W.op.vers = '';
      rendre();
      setTimeout(() => { if (S.W && etapeValide(S.W)) ACT.etapeSuiv(); }, 160);
    },
    cle(d) { const c = S.etat.cles[+d.i]; S.W.op.parts = Object.assign({}, c.parts); S.W.op.cle = c.nom; S.W.perso = false; rendre(); },
    clePerso() { S.W.perso = true; rendre(); },
    part(d) {
      const p = S.W.op.parts; const v = Math.round(((p[d.c] || 0) + parseFloat(d.d)) * 100) / 100;
      p[d.c] = Math.max(0, Math.min(1, v));
      // un tiers n'est pas un multiple de 5 % : on recale
      Object.keys(p).forEach(k => p[k] = Math.round(p[k] * 100) / 100);
      S.garderDefilement = window.scrollY; rendre();
    },
    basculePl() { S.W.envoyerPl = !S.W.envoyerPl; S.garderDefilement = window.scrollY; rendre(); },
    plSociete(d) { S.W.op.plSociete = d.v; S.garderDefilement = window.scrollY; rendre(); },
    prendrePhoto() { document.getElementById('photoIn').click(); },
    choisirFichier() { document.getElementById('fichierIn').click(); },
    retirerJustif() { S.W.justif = null; S.W.envoyerPl = false; rendre(); },
    etapeSuiv() {
      const W = S.W;
      if (W.etapes[W.i] !== 'justif' && !etapeValide(W)) return;
      if (W.i < W.etapes.length - 1) { W.i++; rendre(); }
    },
    etapePrec() {
      const W = S.W;
      if (W.i > 0) { W.i--; rendre(); } else { S.vue = W.retour; S.W = null; rendre(); }
    },
    enregistrer,
    nouvelle(d) { nouvelAssistant(d.mode); },
    aller(d) { S.vue = d.vue; rendre(); },
    accueil() { S.vue = 'accueil'; rendre(); },
    regler(d) {
      const x = qui_doit(S.etat.soldes)[+d.i];
      nouvelAssistant('Remboursement', { op: { payePar: x.de, vers: x.a, ttc: x.montant } });
      S.W.i = S.W.etapes.length - 1; rendre();
    },
    reglages, actualiser() { fermerFeuille(); rafraichir(); },
    ouvrirSheet() { window.open(S.etat.sheetUrl, '_blank'); },
    deconnexion() { fermerFeuille(); deconnecter(); },
    async synchroniser() {
      try { const r = await api('synchroniser'); toast(r.message.split('\n')[0], !r.ok); await rafraichir(true); } catch (e) { toast(e.message, true); }
    },
    ouvrirBanque(d) { ouvrirBanque(d.ref); },
    classerBanque(d) {
      fermerFeuille();
      const b = S.etat.banque.find(x => x.ref === d.ref);
      const mode = b.montant < 0 ? 'Dépense' : 'Recette';
      nouvelAssistant(mode, { banqueRef: b.ref, retour: 'classer', op: { date: b.date, ttc: Math.abs(b.montant), libelle: b.libelle, payePar: b.societe } });
      // TVA inconnue depuis la banque : 20 % par défaut sur une dépense, à corriger si besoin
      S.W.taux = 0.2; rendre();
    },
    async ignorerBanque(d) {
      fermerFeuille();
      try { await api('ignorer', { ref: d.ref }); toast('Mouvement ignoré.'); await rafraichir(true); } catch (e) { toast(e.message, true); }
    },
    filtreType(d) { S.filtreType = d.v; rendre(); },
    filtreEntite(d) { S.filtreEntite = d.v; rendre(); },
    detail(d) { detail(d.id); },
    modifier(d) {
      fermerFeuille();
      const o = S.etat.operations.find(x => x.id === d.id);
      nouvelAssistant(o.type, { editId: o.id, retour: 'historique', op: JSON.parse(JSON.stringify(o)) });
    },
    supprimer(d) {
      feuille('<h3>Supprimer cette opération ?</h3><p class="aide">Elle disparaît du Sheet et les soldes sont recalculés. Le justificatif reste dans le Drive' +
        ' et, s\'il a été envoyé, dans Pennylane.</p><div class="actions"><button class="btn danger" data-act="confirmerSuppr" data-id="' + esc(d.id) + '">Oui, supprimer</button>' +
        '<button class="btn" data-act="fermerFeuille">Non, garder</button></div>');
    },
    async confirmerSuppr(d) {
      fermerFeuille();
      try { await api('supprimer', { id: d.id }); toast('Supprimé.'); S.garderDefilement = window.scrollY; await rafraichir(true); } catch (e) { toast(e.message, true); }
    },
    ajouterJustif() { document.getElementById('justifIn').click(); },
    envoyerJustif(d) { envoyerJustif(d.id, d.pl); },
    async renvoyerPl(d) {
      fermerFeuille();
      try { const r = await api('envoyerPennylane', { id: d.id }); toast(r.message); await rafraichir(true); } catch (e) { toast(e.message, true); await rafraichir(true); }
    },
    annee(d) { S.annee = +d.v; rendre(); },
    societeChiffres(d) { S.societeChiffres = d.v; rendre(); },
  };

  async function connexion() {
    const C = S.connexion;
    try {
      const rep = await api('connexion', { utilisateur: C.utilisateur, code: C.code });
      S.session = rep.session; LS.set('miz_session', rep.session);
      S.utilisateur = rep.utilisateur; LS.set('miz_utilisateur', rep.utilisateur);
      S.vue = 'accueil';
      await rafraichir();
    } catch (e) {
      C.code = ''; C.erreur = e.message; rendre();
    }
  }

  // un seul écouteur pour toute la page (l'app et les feuilles du bas)
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const f = ACT[el.dataset.act];
    if (f) f(el.dataset, el);
  });

  // ================================================================ clavier (ordinateur)
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const champ = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '');
    if (e.key === 'Escape') {
      if (document.querySelector('.feuille')) return fermerFeuille();
      if (S.vue === 'assistant' && S.W) return ACT.etapePrec();
      if (S.session && S.vue !== 'accueil') return ACT.accueil();
      return;
    }
    if (champ && e.key !== 'Enter') return;
    const chiffre = /^[0-9]$/.test(e.key);
    // code de connexion
    if (S.serveur && !S.session && S.connexion.utilisateur) {
      if (chiffre) { e.preventDefault(); ACT.touche({ cible: 'code', k: e.key }); }
      else if (e.key === 'Backspace') { e.preventDefault(); ACT.touche({ cible: 'code', k: 'eff' }); }
      return;
    }
    if (S.vue !== 'assistant' || !S.W || document.querySelector('.feuille')) return;
    const etape = S.W.etapes[S.W.i];
    if (etape === 'montant' && !champ) {
      if (chiffre) { e.preventDefault(); return ACT.touche({ cible: 'montant', k: e.key }); }
      if (e.key === ',' || e.key === '.') { e.preventDefault(); return ACT.touche({ cible: 'montant', k: ',' }); }
      if (e.key === 'Backspace') { e.preventDefault(); return ACT.touche({ cible: 'montant', k: 'eff' }); }
    }
    if (e.key === 'Enter' && (document.activeElement || {}).tagName !== 'TEXTAREA') {
      const b = document.querySelector('.pied .btn.principal');
      if (b && !b.disabled) { e.preventDefault(); b.click(); }
    }
  });

  // ================================================================ démo (sans serveur)
  const DEMO = {
    lire() {
      let d = LS.get('miz_demo', null);
      if (!d) {
        const op = (id, date, type, libelle, tiers, categorie, ttc, tva, payePar, parts, extra) => Object.assign({
          id, date, type, libelle, tiers, categorie, ttc, tva, ht: arr(ttc - tva), payePar, vers: '', parts, cle: '', justif: '', plSociete: '',
          plStatut: type === 'Dépense' ? 'Non' : '', plRef: '', note: '', saisiPar: 'Léo', source: 'App', banqueRef: '',
        }, extra || {});
        const y = new Date().getFullYear();
        d = {
          operations: [
            op('OP-1', y + '-11-04', 'Dépense', 'Frais de création', 'Infogreffe', 'Frais de création', 240, 0, 'LF CONSULTING', { LF: .5, RB: .5, MIZ: 0 }, { justif: 'x', plStatut: 'Envoyé', plSociete: 'MIZ VISUEL' }),
            op('OP-2', y + '-11-18', 'Dépense', 'Gasoil tournée Sniper', 'TotalEnergies', 'Carburant', 96, 16, 'Léo (perso)', { LF: 0, RB: 0, MIZ: 1 }),
            op('OP-3', y + '-12-02', 'Recette', 'Encodage lumière', 'Databricks', 'Prestation facturée', 3600, 600, 'MIZ VISUEL', { LF: 0, RB: 0, MIZ: 1 }),
            op('OP-4', y + '-12-05', 'Dépense', 'Abonnement Pennylane', 'Pennylane', 'Logiciels / abonnements', 59.88, 9.98, 'RB CONSULTING', { LF: 0, RB: 0, MIZ: 1 }, { justif: 'x', plStatut: 'Erreur', plRef: 'Pennylane 422 : fournisseur inconnu' }),
            op('OP-5', y + '-12-09', 'Remboursement', 'Remboursement', '', '', 50, 0, 'MIZ VISUEL', { LF: 0, RB: 0, MIZ: 0 }, { vers: 'Léo (perso)' }),
          ],
          banque: [
            { ref: 'MIZ:1', societe: 'MIZ VISUEL', date: y + '-12-10', libelle: 'CB THOMANN GMBH', montant: -189.9, statut: 'À classer' },
            { ref: 'MIZ:2', societe: 'MIZ VISUEL', date: y + '-12-11', libelle: 'PRLV SFR BUSINESS', montant: -36, statut: 'À classer' },
          ],
        };
        LS.set('miz_demo', d);
      }
      return d;
    },
    etat(d) {
      const cles = [
        { nom: '50/50 LF · RB', parts: { LF: .5, RB: .5, MIZ: 0 } }, { nom: '100 % MIZ VISUEL', parts: { LF: 0, RB: 0, MIZ: 1 } },
        { nom: '100 % LF CONSULTING', parts: { LF: 1, RB: 0, MIZ: 0 } }, { nom: '100 % RB CONSULTING', parts: { LF: 0, RB: 1, MIZ: 0 } },
        { nom: 'Tiers égaux', parts: { LF: 1 / 3, RB: 1 / 3, MIZ: 1 / 3 } },
      ];
      const categories = ['Matériel', 'Location de matériel', 'Sous-traitance', 'Carburant', 'Péage / parking', 'Train / avion', 'Repas', 'Hébergement',
        'Logiciels / abonnements', 'Téléphone / internet', 'Fournitures', 'Honoraires comptable', 'Banque / assurance', 'Frais de création', 'Autre dépense']
        .map(n => ({ nom: n, type: 'Dépense' })).concat(['Prestation facturée', 'Refacturation', 'Apport en capital', 'Autre recette'].map(n => ({ nom: n, type: 'Recette' })));
      return {
        ok: true, version: VERSION, entites: ENT_DEFAUT, cles, categories, operations: d.operations,
        soldes: calculerSoldes(d.operations), banque: d.banque.filter(b => b.statut === 'À classer'),
        pennylane: { LF: false, RB: true, MIZ: true }, derniereSynchro: '', sheetUrl: '', utilisateur: S.utilisateur || 'Léo',
      };
    },
    async appel(c) {
      await new Promise(r => setTimeout(r, 250));
      const d = this.lire();
      const sauve = () => LS.set('miz_demo', d);
      const versOp = (op, base) => Object.assign(base || { id: 'OP-' + Date.now().toString(36).toUpperCase(), saisiPar: S.connexion.utilisateur || S.utilisateur, source: 'App', plStatut: op.type === 'Dépense' ? 'Non' : '', justif: '', plRef: '', banqueRef: '' },
        op, { ht: arr(op.ttc - op.tva), plSociete: op.plSociete || (base && base.plSociete) || '' });
      switch (c.action) {
        case 'connexion': if (c.code !== '0000') return { ok: false, erreur: 'Code incorrect (démo : 0000).' }; return { ok: true, session: 'demo', utilisateur: c.utilisateur };
        case 'etat': return this.etat(d);
        case 'ajouter': case 'classer': {
          const o = versOp(c.op);
          if (c.justificatif) { o.justif = 'x'; if (o.type === 'Dépense') o.plStatut = c.envoyerPennylane ? 'Envoyé' : 'Non'; }
          if (c.action === 'classer') { o.source = 'Banque'; o.banqueRef = c.ref; const b = d.banque.find(x => x.ref === c.ref); if (b) b.statut = 'Classée'; }
          d.operations.push(o); sauve();
          return { ok: true, id: o.id, message: c.envoyerPennylane ? 'Enregistré et envoyé à Pennylane (démo).' : 'Enregistré.' };
        }
        case 'modifier': { const i = d.operations.findIndex(x => x.id === c.id); d.operations[i] = versOp(c.op, d.operations[i]); sauve(); return { ok: true, message: 'Modifié.' }; }
        case 'supprimer': { const o = d.operations.find(x => x.id === c.id); if (o && o.banqueRef) { const b = d.banque.find(x => x.ref === o.banqueRef); if (b) b.statut = 'À classer'; } d.operations = d.operations.filter(x => x.id !== c.id); sauve(); return { ok: true, message: 'Supprimé.' }; }
        case 'justificatif': { const o = d.operations.find(x => x.id === c.id); o.justif = 'x'; if (c.envoyerPennylane) { o.plStatut = 'Envoyé'; o.plSociete = c.justificatif.plSociete; } sauve(); return { ok: true, message: c.envoyerPennylane ? 'Enregistré et envoyé à Pennylane (démo).' : 'Enregistré avec le justificatif.' }; }
        case 'envoyerPennylane': { const o = d.operations.find(x => x.id === c.id); o.plStatut = 'Envoyé'; o.plRef = ''; sauve(); return { ok: true, message: 'Envoyé à Pennylane (démo).' }; }
        case 'ignorer': { const b = d.banque.find(x => x.ref === c.ref); if (b) b.statut = 'Ignorée'; sauve(); return { ok: true, message: 'Mouvement ignoré.' }; }
        case 'synchroniser': return { ok: true, message: 'Démo : pas de vraie banque.' };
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
