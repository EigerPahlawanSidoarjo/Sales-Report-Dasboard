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

## 6. Migrate old Self Assessment data
The dashboard keeps the previous browser storage key separate from the new Supabase cache, so opening the admin recap will not overwrite old local data.

1. Publish the latest GitHub Pages deployment and open the dashboard on the same browser/device that previously held old Self Assessment data.
2. Open the recap and sign in as the registered Supabase admin.
3. In **Migrasi Data Lama ke Supabase**, check the number of legacy records detected.
4. Click **Migrasikan Data dari Browser Ini**. Existing records are skipped by ID; new records are written to Supabase.
5. If old data is on another browser/device, click **Ekspor Data Lama JSON** there. On the admin device, use **Import File JSON** to import that file.
6. Keep the exported JSON and original browser data until the admin confirms all records and answers are present in the Supabase recap.

The migration tool reports inserted, duplicate, and rejected records. It does not delete original browser data. If a browser has no old local records, it cannot migrate records that existed only on another device.

The old Google Apps Script spreadsheet was previously checked and reported header-only tabs (no assessment records). If it now contains records, export them as JSON in the dashboard record format and use **Import File JSON**.

## Security notes
The sales form is intentionally public for submissions. RLS blocks public reads; only registered admins can read recap data. The existing name/last-word sales verification is a convenience check, not strong identity verification. For stronger anti-spam and verified sales identities, add per-sales Supabase Auth or an Edge Function with rate limiting/CAPTCHA.
