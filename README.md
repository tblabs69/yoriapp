# Yori

Un journal intime à décorer. Chaque jour, on ouvre une enveloppe, on découvre trois stickers ou
papiers, et on compose sa page.

L'app s'utilise dans le navigateur, sur téléphone comme sur ordinateur : https://getyori.app/app/

## Ce que contient ce dépôt

- `v2/` : l'app (HTML, CSS et JavaScript, sans étape de construction).
  - `app.js` : les écrans et la logique de l'app.
  - `serveur.js` : le lien avec le serveur (connexion par code reçu par e-mail, journal, photos).
  - `sauvegarde.js` : la sauvegarde du journal et son rapprochement entre deux appareils.
  - `formats.js` : la forme attendue de chaque chose du journal, contrôlée à chaque entrée (téléphone, sauvegarde, cadeau).
  - `demenagement.js` : le passage d'un journal de l'ancienne adresse (GitHub) à getyori.app, sans serveur ni compte.
  - `data.js` : les visuels, les modèles de pages, les couvertures et ce que chaque collection permet de créer.
  - `mesure.js` : des compteurs anonymes pour savoir si l'on revient, sans savoir qui.
  - `confidentialite.html` : la page « Tes données, en clair ».
- `supabase/` : les scripts de la base de données, et un mode d'emploi (`LISEZ-MOI.md`).
- `outils/` : les tests qui vérifient les règles d'accès et la sauvegarde, contre le vrai serveur.
- Le site vitrine (getyori.app) vit sur la branche `site/getyori`, dossier `site/`.

## Une seule adresse

L'app vit à https://getyori.app/app/. Sa copie sur GitHub Pages ne sert plus qu'à accompagner les journaux commencés
là-bas : sans journal on est envoyé à la nouvelle adresse, avec un journal l'app propose de l'emporter (rien ne s'efface
sans qu'on le demande). Elle doit rester en ligne tant que des journaux peuvent s'y trouver. Pour essayer l'app sur
GitHub sans être envoyé ailleurs : l'ouvrir une fois avec `?outils=1`.

Netlify et GitHub doivent servir la même version. Déposer Netlify d'abord, puis pousser `main`.

## Principes

- On écrit sans compte. Le journal vit d'abord sur l'appareil.
- Le compte est facultatif et sert à sauvegarder son journal pour le retrouver ailleurs.
- Chaque personne ne peut lire que ses propres données : c'est la base de données qui l'impose.
- Aucune clé secrète dans ce dépôt, seulement la clé publique du serveur.

## Tests

    node outils/tester-liste-attente.mjs   liste d'attente et vote Yori+ : accès depuis l'extérieur
    node outils/tester-comptes.mjs         un compte ne peut ni lire ni modifier le journal d'un autre
    node outils/tester-sauvegarde.mjs      deux téléphones, hors connexion, conflits, effacement
    node outils/tester-session.mjs         tenue de la connexion dans la durée

    node outils/tester-mesure.mjs          compteurs anonymes et nouveautés du carnet (sans serveur)
    node outils/tester-formats.mjs         un journal normal ressort identique des contrôles (sans serveur)

Règle d'affichage : toute valeur du journal passe par `echappe` ou `nb` avant d'entrer dans du HTML. Un nouveau
champ du journal s'ajoute aussi dans `formats.js`.

Les tests des comptes, de la sauvegarde et de la session créent des comptes de test puis les suppriment ; voir `supabase/LISEZ-MOI.md`.
