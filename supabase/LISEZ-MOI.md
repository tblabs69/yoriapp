# Liste d'attente de Yori : mode d'emploi

Les e-mails laissés sur getyori.app et dans l'app arrivent dans Supabase, dans le projet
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
| `origine` | `site` (getyori.app), `app` (la carte « Yori en app, ça te dit ? ») ou `import` (ancienne feuille Google) |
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
visiteuse passe du site à l'app, et il se retrouve dans la colonne `video`.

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

- **Personne ne peut lire la liste depuis l'extérieur.** Le site et l'app peuvent seulement
  ajouter une adresse. C'est vérifié par `node outils/tester-liste-attente.mjs`, qui ajoute une
  adresse et un vote de test à supprimer ensuite (les commandes sont indiquées en haut du fichier).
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

# Vote sur les avantages Yori+ : mode d'emploi

Dans l'app, en bas de **Moi**, la carte Yori+ demande : « Qu'est-ce qui te ferait le plus envie ? »
Chaque utilisatrice choisit une fois entre la collection du mois, les Polaroïds en plus et la
papeterie en plus. Le choix est compté sans nom ni adresse.

Pour voir les résultats : dans Supabase, **SQL Editor**, colle ceci et clique sur **Run** :

    select choix, count(*) as votes
    from public.votes_yori_plus
    group by choix
    order by votes desc;

Et par vidéo TikTok :

    select coalesce(video, '(sans lien de vidéo)') as video, choix, count(*) as votes
    from public.votes_yori_plus
    group by 1, 2
    order by 1, votes desc;

Le script qui a créé cette table est dans `supabase/03_votes_yori_plus.sql`.

---

# L'app en production : ce qu'il faut savoir

- **L'adresse de l'app est https://getyori.app/app/.** C'est celle à donner partout. Une copie tourne
  aussi sur https://tblabs69.github.io/yoriapp/v2/ ; les journaux écrits sur l'une ne se voient pas
  sur l'autre, sauf en se connectant à la même sauvegarde.
- **Publier une nouvelle version** : GitHub se met à jour tout seul quand Claude pousse le code, mais
  getyori.app ne change que lorsque tu redéposes le dossier `Documents\getyori-site` sur Netlify.
- **Les raccourcis de test** (pages d'exemple, rouvrir une enveloppe, faire arriver les lettres,
  revoir l'accueil) ne sont plus visibles. Pour les retrouver sur un appareil, ouvre l'app une fois
  avec `?outils=1` à la fin de l'adresse ; `?outils=0` les recache.

---

# Comptes et sauvegarde du journal : mode d'emploi

## Où on en est

La sauvegarde est **ouverte à tout le monde** depuis le 12 décembre 2026. Le compte
reste facultatif : on écrit sans s'inscrire, et « Sauvegarder mon journal » est proposé dans **Moi**,
puis sur l'accueil après deux jours d'écriture.

La connexion se fait sans mot de passe : l'utilisatrice donne son e-mail et reçoit un code à
6 chiffres, valable 30 minutes, dans un e-mail en français envoyé par `Yori <hello@getyori.app>`.
Ce code se recopie dans l'app : c'est la seule façon de se connecter.

Reste à faire : compléter la page de confidentialité (`v2/confidentialite.html`) avec le nom, le
statut et l'adresse de qui édite Yori, et la faire relire.

## L'essayer toi-même

1. Ouvre l'app (https://getyori.app/app/), va dans **Moi**, puis **Sauvegarder mon journal**.
2. Donne ton adresse e-mail, puis recopie le code reçu.
3. Pour vérifier que tout suit : ouvre l'app dans un autre navigateur, touche
   « J'ai déjà un journal » sur le premier écran, et connecte-toi avec la même adresse.

## Les e-mails : Resend

Les codes partent par **Resend** (compte créé avec ton compte Google, offre gratuite), depuis
l'Irlande. Le domaine getyori.app y est vérifié grâce à trois réglages ajoutés dans Netlify
(`resend._domainkey`, `rsend`, `send`). Ta boîte `hello@getyori.app` n'a pas changé.

- **Voir les e-mails partis** : https://resend.com/emails (statut « Delivered » quand c'est arrivé).
- **Limite de l'offre gratuite : 100 e-mails par jour**, 3 000 par mois. Au-delà, les nouvelles
  connexions échouent jusqu'au lendemain ; l'offre suivante coûte 20 $ par mois.
- **Limites côté Supabase** : 25 e-mails par heure, et un seul par minute pour une même adresse.
  Elles se règlent dans Authentication > Rate Limits.
- **Les textes des e-mails** : Supabase, Authentication > Emails, modèles « Confirm sign up » et
  « Magic link or OTP ». Ils doivent garder `{{ .Token }}`, qui est remplacé par le code.
- Resend a un accès aux réglages de connexion de l'organisation Supabase « yori ». Pour le
  retirer : Supabase, réglages de l'organisation, applications autorisées.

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

## Recacher la sauvegarde en cas de souci

Dans `v2/app.js`, passer `COMPTES_OUVERTS` à `false`, puis publier. Les comptes déjà créés
continuent de fonctionner, et la sauvegarde reste accessible avec `?comptes=1` à la fin de l'adresse.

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

# Savoir si l'on revient : mode d'emploi

L'app compte les retours sans savoir qui revient. Il n'y a pas de ligne par personne, seulement des
totaux par semaine d'arrivée (`04_mesure.sql`, `v2/mesure.js`).

**Installation, une seule fois.** Dans Supabase, **SQL Editor** : colle tout le fichier
`supabase/04_mesure.sql`, clique sur **Run**. Tant que ce n'est pas fait, l'app fonctionne normalement
et garde ses compteurs pour plus tard.

**Lire les résultats.** Dans **SQL Editor** :

    select * from public.retours;                  -- qui revient, semaine d'arrivée par semaine d'arrivée
    select * from public.creer_ou_collectionner;   -- créer fait-il plus revenir que collectionner ?
    select * from public.ce_qui_est_essaye;        -- lettres, photos, blocs de texte, cartes…

Les nombres sont **arrondis à la dizaine**, comme le recommande la CNIL : c'est normal de voir 0 ou
rien au début. En dessous d'une centaine d'arrivées par semaine, regarde la tendance sur un mois,
pas l'écart d'une semaine à l'autre.

| Colonne de `retours` | Ce qu'elle dit |
|---|---|
| `arrivees` | nouvelles venues cette semaine-là, y compris celles qui ne reviennent jamais |
| `lendemain`, `jour_7`, `jour_30` | revenues ce jour précis |
| `semaine_2`, `mois_2`, `mois_4` | revenues au moins une fois pendant cette période |
| `creent_en_semaine_2` | ont écrit ou décoré une page elles-mêmes en deuxième semaine : **le chiffre à suivre** |
| `revenues_apres_absence`, `dont_creent` | de retour après 7 à 14 jours, et ont créé une page dans les 3 jours |

Une page posée automatiquement à la sortie de l'enveloppe ne compte pas comme une création.

**Les limites.** Quelqu'un qui efface son navigateur ou change de téléphone est compté deux fois. Sur
iPhone, l'icône de l'écran d'accueil compte aussi comme une nouvelle arrivée. Ces chiffres sont un peu
pessimistes, mais comparables d'une semaine à l'autre.

**Vérifier que tout marche** (sans serveur) : `node outils/tester-mesure.mjs`.
