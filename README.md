# MIZ VISUEL — qui fait rentrer quoi, qui dépense quoi

App (iPhone et ordinateur) pour **Léo** et **Robinson** : chaque facture et chaque dépense de MIZ VISUEL est répartie entre eux deux. L'argent reste dans MIZ VISUEL, et chacun voit **sa cagnotte**.

- **App** : https://miz-visuel.github.io/MIZ-VIZUEL/ — sur iPhone : Safari › Partager › Sur l'écran d'accueil
- **Base de données** : un Google Sheet sur le Drive, mis en forme aux couleurs MIZ VISUEL
- **Pennylane** (facultatif) : les justificatifs de dépense partent dans le Pennylane de MIZ VISUEL

Version **2.0.0**

---

## Le principe

| Opération | Exemple | Effet |
|---|---|---|
| **Facture** | 2 000 € HT à une prod : Léo 1 500 €, Robinson 500 € | La cagnotte de Léo monte de 1 500 €, celle de Robinson de 500 €. |
| **Dépense** | Gasoil 96 € TTC (80 € HT), 100 % Léo | La cagnotte de Léo baisse de 80 €. Payé de sa poche ? MIZ lui doit 96 €. |
| **Sortie d'argent** | Facture de LF CONSULTING à MIZ VISUEL : 1 000 € HT | Léo fait remonter 1 000 € dans sa holding : sa cagnotte baisse d'autant. |
| **Sortie d'argent** | Remboursement de frais : 96 € | MIZ rend à Léo les frais qu'il a avancés. |

- **Cagnotte** = sa part des factures − sa part des dépenses − ce qu'il a remonté dans sa holding (tout en **HT**).
- **MIZ lui doit** = dépenses payées de sa poche (TTC) − frais déjà remboursés.
- La part se saisit en **€** ou en **%** : on tape celle de l'un, l'autre se calcule toute seule.

L'app sert à piloter entre associés. La comptabilité officielle reste dans Pennylane avec le comptable.

---

## Installation

### 1. Le Google Sheet
1. Ouvre le Google Sheet, puis **Extensions › Apps Script**.
2. Remplace tout le contenu de `Code.gs` par [`apps-script/Code.gs`](apps-script/Code.gs) et enregistre (⌘S).
3. Recharge le Sheet, puis **MIZ VISUEL › 1 · Installer / remettre en forme** (accepte les autorisations la première fois).
4. **MIZ VISUEL › 2 · Codes d'accès de l'app** : 4 chiffres pour Léo, 4 pour Robinson.
5. Facultatif : **MIZ VISUEL › 3 · Connecter Pennylane** (jeton API de MIZ VISUEL : droits fournisseurs, factures fournisseurs, pièces jointes).

### 2. Le serveur
Apps Script › **Déployer › Nouveau déploiement › Application Web** — exécuter en tant que **Moi**, accès **Tout le monde**. Le lien `/exec` va dans [`config.js`](config.js).

À chaque nouvelle version du code : **Déployer › Gérer les déploiements › ✏️ › Nouvelle version** (le lien ne change pas).

Pour essayer sans serveur : ajoute `?demo=1` à l'adresse (code `0000`).

---

## Le Google Sheet

| Onglet | Contenu |
|---|---|
| **Synthèse** | Cagnottes (depuis le début), frais à rembourser, factures / dépenses / résultat de l'année, dépenses par catégorie. Tout en formules. |
| **Opérations** | Une ligne par facture, dépense ou sortie : montants HT / TVA / TTC, part de Léo, part de Robinson, qui a payé, justificatif, Pennylane. On peut saisir ici directement. |
| **Catégories** | Liste modifiable. Après un ajout : *MIZ VISUEL › Mettre à jour la synthèse*. |

Les justificatifs sont rangés en PDF dans le dossier Drive **MIZ VISUEL — Justificatifs**.

## Sécurité
- Aucun chiffre ni jeton dans ce dépôt : les données restent dans le Google Sheet, le jeton Pennylane et les codes dans les propriétés du script.
- Code à 4 chiffres stocké haché. 5 erreurs : blocage 15 min, puis 30 min, 1 h… jusqu'à 24 h.
- Changer un code déconnecte les téléphones de la personne.
