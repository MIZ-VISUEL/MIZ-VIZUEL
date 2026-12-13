# MIZ VISUEL — gestion des comptes

App iPhone pour tenir les comptes entre **LF CONSULTING**, **RB CONSULTING** et **MIZ VISUEL**, et entre **Léo** et **Robinson** quand ils avancent de l'argent de leur poche.

- **App** : https://miz-visuel.github.io/MIZ-VIZUEL/ (à ajouter sur l'écran d'accueil de l'iPhone)
- **Base de données** : un Google Sheet sur le Drive, lisible et mis en forme aux couleurs MIZ VISUEL
- **Pennylane** : récupère les mouvements bancaires des 3 sociétés et y envoie les justificatifs de dépense

Version **1.0.3**

---

## Ce que fait l'app

| Écran | À quoi il sert |
|---|---|
| **Qui doit quoi** | En un coup d'œil : « MIZ VISUEL doit 98,18 € à LF CONSULTING ». Bouton **Régler** pour enregistrer le virement. |
| **Dépense** | Photo du ticket → montant → fournisseur et catégorie → qui a payé → pour qui (clé de partage) → envoi dans Pennylane si on veut. |
| **Recette** | Montant → client → qui a encaissé → à qui elle revient. |
| **Remboursement** | Quand l'un rend de l'argent à l'autre (société ↔ société, société → associé). |
| **À classer** | Les mouvements bancaires récupérés depuis Pennylane, à transformer en opérations en 3 touches. |
| **Historique** | Toutes les opérations, filtrables par type et par société ou associé. Modifier, supprimer, ajouter un justificatif après coup, renvoyer à Pennylane. |
| **Chiffres** | Résultat HT par société et par année, mois par mois, et répartition par catégorie. |

### Comment les soldes sont calculés

Pour chaque opération (montants TTC) :

- **Dépense** : celui qui a payé avance l'argent (+), chaque société supporte sa part (−).
- **Recette** : celui qui encaisse garde l'argent des autres (−), chaque société reçoit sa part (+).
- **Remboursement** : celui qui rend (+), celui qui reçoit (−).

Un solde **positif** veut dire qu'on lui doit de l'argent, un solde **négatif** qu'il doit de l'argent. La somme des soldes fait toujours 0.

L'app sert à **piloter**. La comptabilité officielle reste dans Pennylane : les refacturations et les avances entre sociétés doivent être formalisées avec le comptable (factures de refacturation, comptes courants d'associés).

---

## Installation (une seule fois)

### 1. Le Google Sheet

1. Dans Google Drive, crée un Google Sheet vide nommé **MIZ VISUEL — Comptes**, puis partage-le avec Robinson.
2. Ouvre **Extensions › Apps Script**.
3. Efface le contenu, puis colle tout le fichier [`apps-script/Code.gs`](apps-script/Code.gs). Renomme le projet **MIZ VISUEL** et enregistre.
4. Recharge le Sheet : un menu **MIZ VISUEL** apparaît.
5. **MIZ VISUEL › 1 · Installer / remettre en forme** : Google demande des autorisations (accès au Sheet, au Drive pour les justificatifs, et à Internet pour Pennylane). Accepte. Les onglets sont créés et mis en forme.
6. **MIZ VISUEL › 2 · Codes d'accès de l'app** : choisis un code à 4 chiffres pour Léo, puis un pour Robinson.
7. **MIZ VISUEL › 3 · Connecter Pennylane** : colle le jeton API de chaque société.
   Pour le créer : dans Pennylane, va dans *Paramètres › Connectivité › Développeurs › Générer un jeton API*. Coche les droits **transactions** (lecture), **fournisseurs**, **factures fournisseurs** et **pièces jointes / file attachments**. Il faut un rôle dirigeant ou comptable.

### 2. Le serveur de l'app

Dans Apps Script : **Déployer › Nouveau déploiement**, type **Application Web**.

- *Exécuter en tant que* : **Moi**
- *Qui peut accéder* : **Tout le monde** (l'app est protégée par les codes à 4 chiffres ; 5 erreurs bloquent 15 min, puis 30 min, 1 h… jusqu'à 24 h)

Copie le lien qui se termine par **/exec** et colle-le dans [`config.js`](config.js) (`SERVEUR: '…'`). Tu peux aussi le coller dans l'app au premier lancement.

> Mise à jour du code serveur : **Déployer › Gérer les déploiements › ✏️ › Version : Nouvelle version**. Le lien /exec ne change pas.

### 3. Sur les iPhone

1. Ouvre l'adresse de l'app dans **Safari**.
2. Touche **Partager** (le carré avec la flèche), puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Ouvre MIZ VISUEL depuis l'écran d'accueil, choisis ton prénom et tape ton code.

Pour l'essayer sans serveur : ajoute `?demo=1` à l'adresse (code de démo : `0000`).

---

## Le Google Sheet

| Onglet | Contenu |
|---|---|
| **Synthèse** | Soldes entre nous, résultat HT par société (année au choix), choses à faire, dépenses par catégorie. Tout est en formules : le Sheet se lit très bien sans l'app. |
| **Opérations** | Une ligne par dépense, recette ou remboursement. Listes déroulantes partout, part en %, justificatif en lien, statut Pennylane. On peut saisir directement ici. |
| **À classer** | Mouvements bancaires venus de Pennylane (récupérés chaque matin à 6 h, ou à la demande). |
| **Clés de partage** | 50/50 LF · RB, 100 % MIZ VISUEL, tiers égaux… Ajoute les tiennes : elles apparaissent dans l'app. |
| **Catégories** | Liste modifiable (dépenses et recettes). Après un ajout : *MIZ VISUEL › Mettre à jour la synthèse*. |
| **Entités** | Les 3 sociétés et les 2 associés. |

Les justificatifs sont rangés en PDF dans le dossier Drive **MIZ VISUEL — Justificatifs**, à côté du Sheet. Les photos sont converties en PDF par l'app, car Pennylane n'accepte que les PDF.

## Sécurité

- Aucun chiffre ni aucun jeton dans ce dépôt GitHub : les données restent dans le Google Sheet, les jetons Pennylane et les codes dans les propriétés du script Google.
- Les codes sont stockés hachés. Changer un code déconnecte les téléphones de la personne.

## Fichiers

```
index.html            page de l'app
app.js                l'app (écrans, pavé numérique, photo → PDF, démo)
style.css             MIZ VISUEL UI (noir, blanc cassé, ambre)
config.js             lien du serveur Apps Script
manifest.webmanifest  installation sur l'écran d'accueil
sw.js                 ouverture hors ligne
assets/               logo, œil, icônes
apps-script/Code.gs   serveur : mise en forme du Sheet, API, soldes, Pennylane
```
