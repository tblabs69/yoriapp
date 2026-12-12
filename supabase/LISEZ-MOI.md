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
