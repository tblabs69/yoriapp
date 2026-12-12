-- Yori · Comptes et sauvegarde du journal
-- À exécuter une fois dans Supabase (SQL Editor), après 01_liste_attente.sql. Peut être relancé sans risque.
--
-- Principe : le journal vit d'abord sur le téléphone. Le serveur en garde une copie, rangée par
-- « éléments » (une page, une lettre, l'état de la collection), chacun avec un numéro de version.
-- Chaque personne ne voit et ne modifie que ses propres lignes : c'est la base qui l'impose,
-- pas le code de l'app.

-- ---------------------------------------------------------------------------------------------
-- 1. Le compte : la trace des accords donnés (sauvegarde, et à part, humeurs)
-- ---------------------------------------------------------------------------------------------
create table if not exists public.comptes (
  user_id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  cree_le            timestamptz not null default now(),
  -- Version du texte accepté au moment de créer la sauvegarde.
  accord_sauvegarde  text not null check (accord_sauvegarde ~ '^[a-z0-9_-]{1,40}$'),
  -- Les humeurs peuvent relever de la santé : accord séparé, jamais présumé.
  accord_humeurs     boolean not null default false,
  accord_humeurs_le  timestamptz
);

alter table public.comptes enable row level security;
revoke all on table public.comptes from anon, authenticated, public;
grant select, insert, update on table public.comptes to authenticated;

drop policy if exists "compte : lire le sien" on public.comptes;
create policy "compte : lire le sien" on public.comptes
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "compte : créer le sien" on public.comptes;
create policy "compte : créer le sien" on public.comptes
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "compte : modifier le sien" on public.comptes;
create policy "compte : modifier le sien" on public.comptes
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- 2. Le journal : pages, lettres, état de la collection
-- ---------------------------------------------------------------------------------------------
create table if not exists public.journal_elements (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- « copie » : une version mise de côté quand deux téléphones ont modifié la même page.
  genre       text not null check (genre in ('page', 'lettre', 'etat', 'copie')),
  -- La date d'une page (2026-12-12), l'identifiant d'une lettre, ou « etat ».
  cle         text not null check (cle ~ '^[A-Za-z0-9_.:-]{1,64}$'),
  contenu     jsonb,
  -- Un élément effacé garde sa ligne, vide, pour que l'effacement arrive aussi sur l'autre téléphone.
  supprime    boolean not null default false,
  version     bigint not null default 1,
  modifie_le  timestamptz not null default now(),
  primary key (user_id, genre, cle),
  constraint contenu_ou_supprime check ((supprime and contenu is null) or (not supprime and contenu is not null)),
  constraint taille_raisonnable check (contenu is null or octet_length(contenu::text) <= 300000)
);

-- Si la table existait déjà avec l'ancienne liste de genres, on la met à jour.
alter table public.journal_elements drop constraint if exists journal_elements_genre_check;
alter table public.journal_elements add constraint journal_elements_genre_check check (genre in ('page', 'lettre', 'etat', 'copie'));

alter table public.journal_elements enable row level security;
revoke all on table public.journal_elements from anon, authenticated, public;
grant select, insert, update, delete on table public.journal_elements to authenticated;

drop policy if exists "journal : lire le sien" on public.journal_elements;
create policy "journal : lire le sien" on public.journal_elements
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "journal : écrire dans le sien" on public.journal_elements;
create policy "journal : écrire dans le sien" on public.journal_elements
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "journal : modifier le sien" on public.journal_elements;
create policy "journal : modifier le sien" on public.journal_elements
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "journal : effacer le sien" on public.journal_elements;
create policy "journal : effacer le sien" on public.journal_elements
  for delete to authenticated using (user_id = (select auth.uid()));

-- La version et la date sont tenues par la base : l'app ne peut pas les truquer.
create or replace function public.journal_tenir_version() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
    if (select count(*) from public.journal_elements where user_id = new.user_id) >= 6000 then
      raise exception 'journal plein' using errcode = '53400';
    end if;
  else
    new.user_id := old.user_id;
    new.genre := old.genre;
    new.cle := old.cle;
    new.version := old.version + 1;
  end if;
  new.modifie_le := now();
  return new;
end;
$$;
revoke all on function public.journal_tenir_version() from public, anon, authenticated;

drop trigger if exists journal_tenir_version on public.journal_elements;
create trigger journal_tenir_version
  before insert or update on public.journal_elements
  for each row execute function public.journal_tenir_version();

-- Enregistrer plusieurs éléments d'un coup, sans jamais écraser une version que l'app n'a pas vue.
-- Pour chaque élément, l'app dit quelle version elle connaît (0 = « je crois qu'il n'existe pas »).
-- Si le serveur en a une autre, rien n'est écrit et la version du serveur est renvoyée : c'est à
-- l'app de fusionner, puis de réessayer.
-- La fonction s'exécute avec les droits de la personne connectée : les règles ci-dessus s'appliquent.
create or replace function public.pousser_journal(p_elements jsonb) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id       uuid := auth.uid();
  v_e        jsonb;
  v_ligne    public.journal_elements;
  v_resultat jsonb := '[]'::jsonb;
  v_genre    text;
  v_cle      text;
  v_connue   bigint;
  v_supprime boolean;
  v_contenu  jsonb;
begin
  if v_id is null then
    raise exception 'connexion requise' using errcode = '28000';
  end if;
  if jsonb_typeof(p_elements) is distinct from 'array' or jsonb_array_length(p_elements) > 200 then
    raise exception 'liste invalide' using errcode = '22023';
  end if;

  for v_e in select * from jsonb_array_elements(p_elements) loop
    v_genre    := v_e ->> 'genre';
    v_cle      := v_e ->> 'cle';
    v_connue   := coalesce((v_e ->> 'version')::bigint, 0);
    v_supprime := coalesce((v_e ->> 'supprime')::boolean, false);
    v_contenu  := case when v_supprime then null else v_e -> 'contenu' end;
    v_ligne    := null;

    if v_connue = 0 then
      insert into public.journal_elements (user_id, genre, cle, contenu, supprime)
      values (v_id, v_genre, v_cle, v_contenu, v_supprime)
      on conflict (user_id, genre, cle) do nothing
      returning * into v_ligne;
    else
      update public.journal_elements
      set contenu = v_contenu, supprime = v_supprime
      where user_id = v_id and genre = v_genre and cle = v_cle and version = v_connue
      returning * into v_ligne;
    end if;

    if v_ligne.user_id is not null then
      v_resultat := v_resultat || jsonb_build_object('genre', v_genre, 'cle', v_cle, 'ok', true, 'version', v_ligne.version);
    else
      select * into v_ligne from public.journal_elements where user_id = v_id and genre = v_genre and cle = v_cle;
      v_resultat := v_resultat || jsonb_build_object(
        'genre', v_genre, 'cle', v_cle, 'ok', false,
        'version', coalesce(v_ligne.version, 0),
        'supprime', coalesce(v_ligne.supprime, false),
        'contenu', v_ligne.contenu);
    end if;
  end loop;
  return v_resultat;
end;
$$;
revoke all on function public.pousser_journal(jsonb) from public, anon;
grant execute on function public.pousser_journal(jsonb) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Les photos et les stickers faits maison : un dossier privé par personne
-- ---------------------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "photos : lire les siennes" on storage.objects;
create policy "photos : lire les siennes" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Garde-fou : pas plus de 600 images par personne. Le compte se fait dans une fonction à part,
-- car une règle ne peut pas interroger la table qu'elle protège.
create or replace function public.mon_nombre_de_photos() returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from storage.objects
  where bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text;
$$;
revoke all on function public.mon_nombre_de_photos() from public, anon;
grant execute on function public.mon_nombre_de_photos() to authenticated;

drop policy if exists "photos : ajouter les siennes" on storage.objects;
create policy "photos : ajouter les siennes" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[a-z0-9]{6,40}$'
    and public.mon_nombre_de_photos() < 600
  );
drop policy if exists "photos : effacer les siennes" on storage.objects;
create policy "photos : effacer les siennes" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------------------------
-- 4. Supprimer son compte : tout part, pour de bon
-- ---------------------------------------------------------------------------------------------
-- L'app efface d'abord les photos (seul le service de stockage sait retirer les fichiers eux-mêmes),
-- puis appelle cette fonction. Elle refuse de continuer s'il reste une photo : pas de fichier orphelin.
-- Elle efface le journal, la trace des accords, l'adresse sur la liste d'attente et le compte.
create or replace function public.supprimer_mon_compte() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid := auth.uid();
  v_email text;
begin
  if v_id is null then
    raise exception 'connexion requise' using errcode = '28000';
  end if;
  if exists (select 1 from storage.objects
             where bucket_id = 'photos' and (storage.foldername(name))[1] = v_id::text) then
    raise exception 'il reste des photos à effacer' using errcode = 'P0001';
  end if;
  select email into v_email from auth.users where id = v_id;
  delete from public.journal_elements where user_id = v_id;
  delete from public.comptes where user_id = v_id;
  if v_email is not null then
    delete from public.liste_attente where lower(email::text) = lower(v_email);
  end if;
  delete from auth.users where id = v_id;
end;
$$;
revoke all on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;
