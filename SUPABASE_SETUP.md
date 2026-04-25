# ClickSmart Supabase Setup

1. Create a Supabase project from the Supabase dashboard.
2. Open the SQL editor and run [`supabase/schema.sql`](./supabase/schema.sql).
3. Copy [`.env.example`](./.env.example) to `.env` and fill in:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Create any staff or admin accounts in the Supabase Auth dashboard.
5. Promote those accounts after they exist:

```sql
update public.profiles
set role = 'staff', barangay = 'Barangay 123'
where email = 'staff@example.com';

update public.profiles
set role = 'admin', barangay = 'National'
where email = 'admin@example.com';
```

6. Start the app with `npm start` for device testing or `npm run web` for browser testing.

Notes:
- Public sign-up in the app creates `user` accounts only.
- Report evidence uploads go to the private `report-evidence` storage bucket created by the schema.
- Dashboard announcements are stored in the database and seeded by the schema.
