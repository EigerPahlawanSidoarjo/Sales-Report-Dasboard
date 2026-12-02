-- Jalankan sekali di Supabase SQL Editor untuk mengaktifkan fitur reset dan tanda "Sudah Mengisi".
create table if not exists public.assessment_completion (
  name text primary key,
  completed_at timestamptz not null default now()
);
alter table public.assessment_completion enable row level security;

create or replace function public.track_assessment_completion()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.assessment_completion(name) values (trim(new.name))
  on conflict (name) do update set completed_at = greatest(public.assessment_completion.completed_at, excluded.completed_at);
  return new;
end;
$$;

drop trigger if exists assessment_completion_after_insert on public.assessment_submissions;
create trigger assessment_completion_after_insert
after insert on public.assessment_submissions
for each row execute function public.track_assessment_completion();

create or replace function public.get_assessment_completion_names()
returns table(name text)
language sql stable security definer set search_path = public
as $$
  select c.name from public.assessment_completion c order by c.name;
$$;
grant execute on function public.get_assessment_completion_names() to anon, authenticated;

create or replace function public.reset_assessment_submissions_preserve_completion()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  preserved integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.assessment_admins a where a.user_id = auth.uid()
  ) then
    raise exception 'Akses ditolak: hanya admin terdaftar yang dapat menghapus data.';
  end if;

  insert into public.assessment_completion(name)
  select distinct trim(s.name)
  from public.assessment_submissions s
  where nullif(trim(s.name), '') is not null
  on conflict (name) do update set completed_at = greatest(public.assessment_completion.completed_at, now());

  delete from public.assessment_submissions;
  select count(*) into preserved from public.assessment_completion;
  return jsonb_build_object('deleted', true, 'preserved_names', preserved);
end;
$$;
revoke all on function public.reset_assessment_submissions_preserve_completion() from public;
grant execute on function public.reset_assessment_submissions_preserve_completion() to authenticated;
