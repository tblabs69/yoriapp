# Liste d'attente de Yori : mode d'emploi

Les e-mails laissés sur getyori.app et dans la démo arrivent dans Supabase, dans le projet
« yori » (hébergé à Paris, offre gratuite). Aucune adresse n'est écrite dans ce dépôt.

## Voir la liste

1. Ouvre https://supabase.com/dashboard et connecte-toi.
2. Clique sur le projet **yori**.
3. Dans la barre de gauche, clique sur l'icône de tableau : **Table Editor**.
4. Clique sur **liste_attente**.

Chaque ligne est une inscrite :

| Colonne | Ce qu'elle contient |
|---|---|
| `email` | son adresse (une seule fois, même si elle s'inscrit deux fois) |
| `inscrite_le` | la date et l'heure de l'inscription |
| `origine` | `site` (getyori.app), `demo` (la carte « Envie de garder Yori ? ») ou `import` (ancienne feuille Google) |
| `video` | la vidéo qui l'a amenée, si elle est arrivée par un lien de vidéo |
| `consentement` | la version du texte affiché sous le formulaire ce jour-là |

Le nombre total est affiché en bas de la table (« records »).

## Exporter la liste

Dans la colonne de gauche du Table Editor, passe la souris sur **liste_attente**, clique sur
les trois petits points, puis **Export data**. Tu obtiens un fichier CSV, qui s'ouvre dans
Excel ou Google Sheets.

Ce fichier contient des adresses personnelles : garde-le sur ton ordinateur, ne le mets ni
dans ce dépôt ni dans une conversation.

## Un lien par vidéo TikTok

Mets dans la bio ou la description de chaque vidéo un lien de cette forme :

    https://getyori.app/?v=souvenirs

Le mot après `?v=` est libre : lettres minuscules sans accent, chiffres, tiret ou tiret bas,
40 caractères au plus (`souvenirs`, `creative`, `collection-2`…). Il est retenu quand la
visiteuse passe du site à la démo, et il se retrouve dans la colonne `video`.

## Compter les inscrites par vidéo

Dans la barre de gauche, ouvre **SQL Editor**, colle ceci et clique sur **Run** :

    select coalesce(video, '(sans lien de vidéo)') as video, origine, count(*) as inscrites
    from public.liste_attente
    group by 1, 2
    order by inscrites desc;

## Retirer une adresse

Quand quelqu'un écrit à hello@getyori.app pour être retirée : dans le Table Editor, coche sa
ligne puis clique sur **Delete**. La suppression est définitive.

## À savoir

- **Personne ne peut lire la liste depuis l'extérieur.** Le site et la démo peuvent seulement
  ajouter une adresse. C'est vérifié par `node outils/tester-liste-attente.mjs`, qui ajoute une
  adresse de test à supprimer ensuite (la commande est indiquée en haut du fichier).
- **La clé visible dans le code du site est la clé publique.** C'est normal et sans risque.
  La clé secrète (« Secret key » dans Settings > API Keys) ne doit jamais être copiée dans le
  code, dans un message ou dans ce dépôt.
- **Offre gratuite :** Supabase met un projet en pause après une semaine sans activité et
  prévient par e-mail. Pendant la pause, les formulaires affichent « Ça n'a pas marché cette
  fois » au lieu d'un faux « C'est noté ». Pour le réveiller : ouvre le projet et clique sur
  **Restore project**.
- **Si les formulaires sont pris d'assaut par un robot :** au-delà de 60 inscriptions dans la
  même minute, les suivantes sont refusées pendant un instant.
- Le script qui a créé la table est dans `supabase/01_liste_attente.sql`.

---

# Comptes et sauvegarde du journal : mode d'emploi

## Où on en est

La sauvegarde est construite et testée, mais **cachée du public**. Il manque une seule chose pour
l'ouvrir : un service d'envoi d'e-mails. Sans lui, Supabase n'écrit qu'à l'adresse de ton propre
compte Supabase, deux fois par heure au plus, avec un e-mail en anglais qui contient un lien au lieu
d'un code.

## L'essayer toi-même

1. Sur ton téléphone, ouvre la démo avec `?comptes=1` à la fin de l'adresse :
   `https://tblabs69.github.io/yoriapp/v2/?comptes=1`
2. Va dans **Moi**, puis **Sauvegarder mon journal**.
3. Donne l'adresse e-mail de ton compte Supabase (c'est la seule acceptée pour l'instant).
4. Ouvre l'e-mail « Your sign-in link » **sur le même téléphone** et touche « Sign in ».
5. La démo se rouvre et affiche « C'est fait ! ».

Pour vérifier que tout suit : ouvre la même adresse dans un autre navigateur, touche
« J'ai déjà un journal » sur le premier écran, et refais les étapes 3 à 5.

Pour recacher la sauvegarde sur un appareil : ajoute `?comptes=0` à l'adresse.

## Ce que fait la sauvegarde

- Le journal reste d'abord sur le téléphone : l'app marche sans réseau, et sans compte.
- Avec un compte, les pages, les lettres, la collection et les photos partent sur Supabase et
  reviennent sur un autre appareil.
- Si une page a été modifiée sur deux appareils, **les deux versions sont gardées**. L'autre se
  retrouve dans **Moi > Versions mises de côté**.
- Les humeurs restent sur le téléphone, sauf si la case « Sauvegarder aussi mes humeurs » est cochée.
- L'année de naissance n'est jamais envoyée.
- **Télécharger mes données** (dans Moi) donne un fichier avec tout le journal et les photos.
- **Supprimer mon compte** (Moi > Gérer) efface la sauvegarde, les photos en ligne, l'adresse e-mail
  et l'inscription à la liste d'attente.

## Voir les comptes

Dans Supabase : **Authentication > Users**. Chaque ligne est un compte, avec son adresse e-mail et sa
dernière connexion.

Les journaux sont dans la table `journal_elements`. Tu peux techniquement les ouvrir depuis le
tableau de bord : la page de confidentialité promet de ne jamais le faire, sauf si une utilisatrice
le demande pour résoudre un problème.

## Ouvrir la sauvegarde à tout le monde

Trois étapes, à faire avec Claude :

1. **Un service d'envoi d'e-mails** (par exemple Brevo) : créer le compte, puis ajouter quelques
   lignes dans les réglages du domaine getyori.app pour que les e-mails n'arrivent pas en spam.
2. **Dans Supabase**, Authentication > Emails > SMTP Settings : brancher ce service. Puis remplacer
   les deux modèles « Confirm sign up » et « Magic link or OTP » par un e-mail en français qui donne
   le code. Texte proposé :

   Objet : `{{ .Token }} est ton code Yori`

       <h2>Ton code Yori</h2>
       <p>Recopie ce code dans l'app pour retrouver ton journal :</p>
       <p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
       <p>Il est valable 30 minutes. Si tu n'as rien demandé, tu peux ignorer cet e-mail.</p>

3. **Dans `v2/app.js`**, passer `COMPTES_OUVERTS` à `true`, puis publier.

Avant cela : compléter la page de confidentialité (qui édite Yori) et la faire relire.

## Les tests

    node outils/tester-comptes.mjs       isolement : un compte ne peut ni lire ni modifier le journal d'un autre
    node outils/tester-sauvegarde.mjs    sauvegarde : deux téléphones, hors connexion, conflits, effacement, humeurs
    node outils/tester-session.mjs       connexion : renouvellement automatique, session perdue, code faux

Ils créent des comptes de test sans e-mail, puis les suppriment. Pour cela il faut activer, le temps
du test, **Authentication > Sign In / Providers > Allow anonymous sign-ins**, et le désactiver après.

## Les limites de l'offre gratuite

- 500 Mo de base et 1 Go de photos. Garde-fous en place : 600 photos et 6 000 éléments par compte,
  3 Mo par photo.
- Le projet se met en pause après une semaine sans activité.
- **Aucune copie de secours automatique de la base.** Avant un vrai lancement, passer à l'offre
  payante (25 $ par mois) pour avoir des sauvegardes quotidiennes.
