-- Yori · Compter les retours, sans savoir qui revient
-- À exécuter une fois dans Supabase (SQL Editor), après 01, 02 et 03. Peut être relancé sans risque.
--
-- Le téléphone calcule lui-même ce qu'il a à dire (v2/mesure.js) et l'envoie une seule fois par étape :
-- « une personne arrivée la semaine 2026-50 a créé une page pendant sa deuxième semaine ».
-- Ici, on ajoute 1 à un compteur. Il n'y a pas de ligne par personne, pas d'identifiant, pas d'heure,
-- pas de vidéo d'origine, et rien de ce qui est écrit dans un journal.
-- Personne ne lit ni n'écrit la table depuis l'extérieur : l'app passe par une fonction.

create table if not exists public.mesures (
  semaine text   not null check (semaine ~ '^20[0-9]{2}-[0-5][0-9]$'),   -- semaine d'arrivée
  etape   text   not null check (etape ~ '^[a-z0-9_]{2,40}(\.[a-z0-9_]{2,30})?$'),
  profil  text   not null default '' check (profil in ('', 'ni', 'c3', 'e4', 'c3e4')),
  nb      bigint not null default 0,
  primary key (semaine, etape, profil)
);
comment on table public.mesures is
  'Compteurs anonymes par semaine d''arrivée. Accès extérieur fermé : seule la fonction compter_etapes y écrit.';
alter table public.mesures enable row level security;
alter table public.mesures force row level security;
revoke all on table public.mesures from anon, authenticated, public;

-- Garde-fou contre un robot : le nombre d'appels acceptés pendant la minute en cours, rien d'autre.
create table if not exists public.mesures_debit (minute timestamptz primary key, nb int not null default 0);
alter table public.mesures_debit enable row level security;
alter table public.mesures_debit force row level security;
revoke all on table public.mesures_debit from anon, authenticated, public;

create or replace function public.compter_etapes(p_semaine text, p_etapes text[], p_profil text default '') returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_nb     int;
  v_debut  date;
begin
  if p_semaine is null or p_semaine !~ '^20[0-9]{2}-(0[1-9]|[1-4][0-9]|5[0-3])$' then
    raise exception 'semaine invalide' using errcode = '22023';
  end if;
  v_debut := to_date(replace(p_semaine, '-', ''), 'IYYYIW');
  if v_debut > current_date + 7 or v_debut < current_date - 420 then
    raise exception 'semaine invalide' using errcode = '22023';
  end if;
  if p_etapes is null or coalesce(array_length(p_etapes, 1), 0) not between 1 and 20 then
    raise exception 'etapes invalides' using errcode = '22023';
  end if;
  if coalesce(p_profil, '') not in ('', 'ni', 'c3', 'e4', 'c3e4') then
    raise exception 'profil invalide' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(p_etapes) as e
    where e is null or e !~ '^(arrivee|retour(\.creation)?|(visite|collection|creation|attachement)\.(j1|j7|j30|j90|s1|s2|m2|m4)|troisjours\.(s1|s2|m2|m4)|(enveloppes4|creations3|lesdeux)\.s1|essai\.[a-z0-9_]{2,30})$'
  ) then
    raise exception 'etape inconnue' using errcode = '22023';
  end if;

  delete from public.mesures_debit where minute < v_minute - interval '1 hour';
  insert into public.mesures_debit as d (minute, nb) values (v_minute, 1)
    on conflict (minute) do update set nb = d.nb + 1
    returning nb into v_nb;
  if v_nb > 600 then
    raise exception 'trop de demandes' using errcode = '53400';
  end if;
  -- Un nom d'essai inventé ne doit pas pouvoir remplir la table.
  if (select count(*) from public.mesures where semaine = p_semaine) > 400 then
    raise exception 'trop d''étapes' using errcode = '53400';
  end if;

  insert into public.mesures as m (semaine, etape, profil, nb)
  select p_semaine, e, coalesce(p_profil, ''), 1 from (select distinct unnest(p_etapes) as e) as u
  on conflict (semaine, etape, profil) do update set nb = m.nb + 1;
end;
$$;
comment on function public.compter_etapes(text, text[], text) is
  'Seule porte d''entrée des compteurs anonymes.';
revoke all on function public.compter_etapes(text, text[], text) from public;
grant execute on function public.compter_etapes(text, text[], text) to anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Pour lire les résultats : arrondis à la dizaine (recommandation de la CNIL), donc muets au tout début.
-- Ces vues sont réservées au tableau de bord Supabase.
-- ---------------------------------------------------------------------------------------------
create or replace view public.retours with (security_invoker = true) as
with t as (
  select semaine,
    sum(nb) filter (where etape = 'arrivee')      as arrivees,
    sum(nb) filter (where etape = 'visite.j1')    as j1,
    sum(nb) filter (where etape = 'visite.j7')    as j7,
    sum(nb) filter (where etape = 'visite.s2')    as s2,
    sum(nb) filter (where etape = 'creation.s2')  as creent_s2,
    sum(nb) filter (where etape = 'visite.j30')   as j30,
    sum(nb) filter (where etape = 'visite.m2')    as m2,
    sum(nb) filter (where etape = 'creation.m2')  as creent_m2,
    sum(nb) filter (where etape = 'visite.m4')    as m4,
    sum(nb) filter (where etape = 'retour')       as absentes,
    sum(nb) filter (where etape = 'retour.creation') as absentes_creent
  from public.mesures group by semaine
)
select semaine as semaine_arrivee,
  (round(arrivees / 10.0) * 10)::int        as arrivees,
  (round(j1 / 10.0) * 10)::int              as lendemain,
  (round(j7 / 10.0) * 10)::int              as jour_7,
  (round(s2 / 10.0) * 10)::int              as semaine_2,
  (round(creent_s2 / 10.0) * 10)::int       as creent_en_semaine_2,
  (round(j30 / 10.0) * 10)::int             as jour_30,
  (round(m2 / 10.0) * 10)::int              as mois_2,
  (round(creent_m2 / 10.0) * 10)::int       as creent_en_mois_2,
  (round(m4 / 10.0) * 10)::int              as mois_4,
  (round(absentes / 10.0) * 10)::int        as revenues_apres_absence,
  (round(absentes_creent / 10.0) * 10)::int as dont_creent
from t order by semaine desc;
revoke all on public.retours from anon, authenticated, public;

-- « Celles qui créent trois pages la première semaine reviennent-elles plus que celles qui ouvrent surtout
-- des enveloppes ? » Toutes les semaines d'arrivée réunies, pour que les nombres veuillent dire quelque chose.
create or replace view public.creer_ou_collectionner with (security_invoker = true) as
with n as (
  select
    coalesce(sum(nb) filter (where etape = 'creations3.s1'), 0)  as creent,
    coalesce(sum(nb) filter (where etape = 'enveloppes4.s1'), 0) as ouvrent,
    coalesce(sum(nb) filter (where etape = 'lesdeux.s1'), 0)     as les_deux,
    coalesce(sum(nb) filter (where etape = 'visite.m2' and profil in ('c3', 'c3e4')), 0) as creent_m2,
    coalesce(sum(nb) filter (where etape = 'visite.m2' and profil = 'e4'), 0)            as ouvrent_m2
  from public.mesures
)
select 'Trois pages ou plus la première semaine' as premiere_semaine,
       (round(creent / 10.0) * 10)::int as personnes, (round(creent_m2 / 10.0) * 10)::int as revenues_le_deuxieme_mois from n
union all
select 'Quatre enveloppes ou plus, moins de trois pages',
       (round((ouvrent - les_deux) / 10.0) * 10)::int, (round(ouvrent_m2 / 10.0) * 10)::int from n;
revoke all on public.creer_ou_collectionner from anon, authenticated, public;

-- Ce que les nouvelles venues essaient au moins une fois (une lettre, un bloc de texte, une photo…).
create or replace view public.ce_qui_est_essaye with (security_invoker = true) as
select replace(etape, 'essai.', '') as quoi, (round(sum(nb) / 10.0) * 10)::int as personnes
from public.mesures where etape like 'essai.%' group by etape order by sum(nb) desc;
revoke all on public.ce_qui_est_essaye from anon, authenticated, public;
