-- Yori · Vote sur les avantages Yori+
-- À exécuter une fois dans Supabase (SQL Editor), après 01 et 02. Peut être relancé sans risque.
--
-- Dans l'app, la carte « Yori+ » demande quel avantage ferait le plus envie. Chaque réponse est une
-- ligne : le choix, la date, et la vidéo d'où vient la personne s'il y en a une. Ni nom, ni adresse,
-- ni identifiant d'appareil. Comme pour la liste d'attente, personne ne lit ni n'écrit directement
-- dans la table depuis l'extérieur : l'app passe par une fonction.

create table if not exists public.votes_yori_plus (
  id       uuid primary key default gen_random_uuid(),
  choix    text not null check (choix in ('collection', 'polaroids', 'papeterie')),
  video    text check (video ~ '^[a-z0-9_-]{1,40}$'),
  vote_le  timestamptz not null default now()
);

comment on table public.votes_yori_plus is
  'Avantage Yori+ préféré, compté sans nom ni adresse. Accès extérieur fermé : seule la fonction voter_yori_plus y écrit.';

alter table public.votes_yori_plus enable row level security;
alter table public.votes_yori_plus force row level security;
revoke all on table public.votes_yori_plus from anon, authenticated, public;

create or replace function public.voter_yori_plus(p_choix text, p_video text default null) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_video text := lower(btrim(coalesce(p_video, '')));
begin
  if p_choix is null or p_choix not in ('collection', 'polaroids', 'papeterie') then
    raise exception 'choix invalide' using errcode = '22023';
  end if;
  if v_video !~ '^[a-z0-9_-]{1,40}$' then
    v_video := null;
  end if;
  -- Garde-fou contre un robot qui voterait en rafale.
  if (select count(*) from public.votes_yori_plus where vote_le > now() - interval '1 minute') >= 120 then
    raise exception 'trop de demandes' using errcode = '53400';
  end if;
  insert into public.votes_yori_plus (choix, video) values (p_choix, v_video);
end;
$$;

comment on function public.voter_yori_plus(text, text) is
  'Seule porte d''entrée du vote sur les avantages Yori+.';

revoke all on function public.voter_yori_plus(text, text) from public;
grant execute on function public.voter_yori_plus(text, text) to anon, authenticated;
