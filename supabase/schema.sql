-- EIGER 2077 Sales Self Assessment — Supabase schema
-- Run this entire file in Supabase SQL Editor.

create table if not exists public.assessment_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.assessment_submissions (
  id text primary key,
  submitted_at timestamptz not null,
  name text not null,
  period text not null,
  week text not null check (week in ('Week 1','Week 3')),
  average numeric(5,2) not null,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists assessment_submissions_period_idx
  on public.assessment_submissions(period);
create index if not exists assessment_submissions_name_idx
  on public.assessment_submissions(name);
create index if not exists assessment_submissions_submitted_at_idx
  on public.assessment_submissions(submitted_at desc);

alter table public.assessment_admins enable row level security;
alter table public.assessment_submissions enable row level security;

drop policy if exists "Admins can read own admin membership" on public.assessment_admins;
create policy "Admins can read own admin membership"
  on public.assessment_admins for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Public can submit assessment" on public.assessment_submissions;
create policy "Public can submit assessment"
  on public.assessment_submissions for insert to anon, authenticated
  with check (
    length(trim(name)) between 1 and 120
    and period ~ '^\\d{4}-\\d{2}$'
    and week in ('Week 1','Week 3')
    and jsonb_typeof(answers) = 'array'
  );

drop policy if exists "Only registered admins can read assessments" on public.assessment_submissions;
create policy "Only registered admins can read assessments"
  on public.assessment_submissions for select to authenticated
  using (
    exists (
      select 1 from public.assessment_admins a
      where a.user_id = auth.uid()
    )
  );

drop policy if exists "Only registered admins can delete assessments" on public.assessment_submissions;
create policy "Only registered admins can delete assessments"
  on public.assessment_submissions for delete to authenticated
  using (
    exists (
      select 1 from public.assessment_admins a
      where a.user_id = auth.uid()
    )
  );

grant usage on schema public to anon, authenticated;
grant insert on public.assessment_submissions to anon, authenticated;
grant select, delete on public.assessment_submissions to authenticated;
grant select on public.assessment_admins to authenticated;
