-- Yori · Liste d'attente
-- À exécuter une fois dans Supabase (SQL Editor). Peut être relancé sans risque.
--
-- Principe : personne ne lit ni n'écrit directement dans la table depuis l'extérieur.
-- Le site et l'app appellent une seule fonction, qui vérifie l'adresse et l'ajoute.
-- La fonction répond toujours pareil, que l'adresse soit nouvelle ou déjà inscrite :
-- on ne peut donc pas s'en servir pour savoir si quelqu'un est sur la liste.

create extension if not exists citext with schema extensions;

create table if not exists public.liste_attente (
  id           uuid primary key default gen_random_uuid(),
  email        extensions.citext not null unique,
  inscrite_le  timestamptz not null default now(),
  -- D'où vient l'inscription : le site, l'app, ou la reprise de l'ancienne feuille Google.
  origine      text not null check (origine in ('site', 'app', 'import')),
  -- Le lien de la vidéo qui l'a amenée (getyori.app/?v=souvenirs donne « souvenirs »), s'il y en a un.
  video        text check (video ~ '^[a-z0-9_-]{1,40}$'),
  -- La version du texte affiché sous le formulaire au moment de l'inscription.
  consentement text not null check (consentement ~ '^[a-z0-9_-]{1,40}$')
);

comment on table public.liste_attente is
  'E-mails à prévenir du lancement. Accès extérieur fermé : seule la fonction rejoindre_liste_attente y écrit.';

-- Si la table existait déjà avec l'ancien nom « demo » pour l'app, on la met à jour.
alter table public.liste_attente drop constraint if exists liste_attente_origine_check;
update public.liste_attente set origine = 'app' where origine = 'demo';
alter table public.liste_attente add constraint liste_attente_origine_check check (origine in ('site', 'app', 'import'));

-- Accès fermé : la sécurité par ligne est active et aucune règle n'ouvre quoi que ce soit.
alter table public.liste_attente enable row level security;
alter table public.liste_attente force row level security;
revoke all on table public.liste_attente from anon, authenticated, public;

create or replace function public.rejoindre_liste_attente(
  p_email        text,
  p_origine      text,
  p_video        text default null,
  p_consentement text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_video text := lower(btrim(coalesce(p_video, '')));
  -- Les téléphones qui ont encore l'ancienne version de l'app envoient « demo » : c'est la même chose.
  v_origine text := case when p_origine = 'demo' then 'app' else p_origine end;
begin
  if length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$' then
    raise exception 'adresse invalide' using errcode = '22023';
  end if;
  if v_origine is null or v_origine not in ('site', 'app') then
    raise exception 'origine invalide' using errcode = '22023';
  end if;
  if p_consentement is null or p_consentement !~ '^[a-z0-9_-]{1,40}$' then
    raise exception 'consentement requis' using errcode = '22023';
  end if;
  -- Un lien de vidéo mal formé ne bloque pas l'inscription : on l'ignore.
  if v_video !~ '^[a-z0-9_-]{1,40}$' then
    v_video := null;
  end if;

  -- Garde-fou contre un envoi en rafale par un robot : au-delà de 60 inscriptions
  -- dans la même minute, on demande de réessayer un peu plus tard.
  if (select count(*) from public.liste_attente where inscrite_le > now() - interval '1 minute') >= 60 then
    raise exception 'trop de demandes' using errcode = '53400';
  end if;

  insert into public.liste_attente (email, origine, video, consentement)
  values (v_email, v_origine, v_video, p_consentement)
  on conflict (email) do nothing;
end;
$$;

comment on function public.rejoindre_liste_attente(text, text, text, text) is
  'Seule porte d''entrée de la liste d''attente pour le site et l''app.';

revoke all on function public.rejoindre_liste_attente(text, text, text, text) from public;
grant execute on function public.rejoindre_liste_attente(text, text, text, text) to anon, authenticated;

-- Réglage du projet : Supabase crée une fonction interne (rls_auto_enable) quand on active
-- « la sécurité par ligne sur toutes les nouvelles tables ». Elle n'a pas à être appelable
-- depuis l'extérieur : on retire ce droit. Elle continue de faire son travail.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
  end if;
end $$;
