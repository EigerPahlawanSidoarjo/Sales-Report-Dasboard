# Supabase setup — EIGER 2077 Sales Dashboard

## What this config does
- Self Assessment submissions are written to Supabase table `public.assessment_submissions`.
- Anonymous visitors can INSERT a submission, but cannot SELECT assessment records.
- Only users whose Auth user ID exists in `public.assessment_admins` can read/delete recap data.
- Admin access uses Supabase Auth email + password. The old shared recap password is removed.

## 1. Create the Supabase project
Create a project at https://supabase.com/dashboard.

## 2. Create the tables and Row Level Security policies
Open SQL Editor and run all SQL from `supabase/schema.sql`.

## 3. Configure the dashboard
Open Project Settings → API (or Connect) and copy:
- Project URL
- Publishable key (starts with `sb_publishable_`; legacy anon key is also supported)

Edit `supabase-config.js` and replace the two placeholder strings. These values are intended for browser use. Never paste a secret/service_role key here.

## 4. Create the admin login
In Supabase → Authentication → Users, create the admin user with the admin email and a strong password.
Copy that user's UUID, then run this SQL in SQL Editor (replace the UUID):
```sql
insert into public.assessment_admins (user_id)
values ('PASTE_AUTH_USER_UUID_HERE')
on conflict (user_id) do nothing;
```
Only this registered user can open the recap. Do not add sales staff to `assessment_admins`.

## 5. Test
1. Open the dashboard and submit a new Self Assessment.
2. Confirm one row appears in `assessment_submissions`.
3. Open the recap and sign in using the admin email/password.
4. Confirm the record and individual report appear.
5. Sign out and confirm recap is hidden again.

## Security notes
The sales form is intentionally public for submissions. RLS blocks public reads; only registered admins can read recap data. The existing name/last-word sales verification is a convenience check, not strong identity verification. For stronger anti-spam and verified sales identities, add per-sales Supabase Auth or an Edge Function with rate limiting/CAPTCHA.
