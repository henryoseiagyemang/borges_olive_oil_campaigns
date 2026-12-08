-- Make the first super administrator on a hosted project.
-- 1. Sign up through the app with your email and confirm it.
-- 2. Paste this into Supabase Dashboard → SQL Editor, set your email, and run it.
--    (The SQL editor runs as a privileged role; the function is not callable from the app.)
-- After that, grant further admins from the app (super admins only).

select public.bootstrap_super_admin('you@example.com');

-- Check:
-- select p.email, r.role from public.user_roles r join public.profiles p on p.id = r.user_id;
