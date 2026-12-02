-- App ratings: stored in Supabase, summary shown publicly on the landing page.
create table if not exists public.app_ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id)
);
alter table public.app_ratings enable row level security;

drop policy if exists app_ratings_select_own on public.app_ratings;
create policy app_ratings_select_own on public.app_ratings for select to authenticated using (user_id = auth.uid());
drop policy if exists app_ratings_insert_own on public.app_ratings;
create policy app_ratings_insert_own on public.app_ratings for insert to authenticated with check (user_id = auth.uid());
drop policy if exists app_ratings_update_own on public.app_ratings;
create policy app_ratings_update_own on public.app_ratings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Public summary: average, count, and up to 6 comments with 4+ stars (first name only).
create or replace function public.get_app_rating_summary()
returns jsonb
language sql
stable
security definer
set search_path to 'public'
as $$
  select jsonb_build_object(
    'avg', coalesce(round(avg(r.stars)::numeric, 1), 0),
    'count', count(*),
    'reviews', coalesce((
      select jsonb_agg(x) from (
        select split_part(coalesce(nullif(btrim(p.name),''),'Redeo'),' ',1) as name, r2.stars, btrim(r2.comment) as comment
          from app_ratings r2 left join profiles p on p.id = r2.user_id
         where r2.stars >= 4 and r2.comment is not null and char_length(btrim(r2.comment)) >= 10
         order by r2.created_at desc limit 6) x), '[]'::jsonb)
  ) from app_ratings r;
$$;
revoke all on function public.get_app_rating_summary() from public;
grant execute on function public.get_app_rating_summary() to anon, authenticated;
