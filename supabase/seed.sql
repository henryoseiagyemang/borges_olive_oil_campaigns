-- ⚠️  LOCAL STACK ONLY. DO NOT RUN AGAINST A HOSTED PROJECT.
-- Applied only by `npx supabase db reset` on a local Docker stack. `supabase db push`
-- never runs it (unless --include-seed is passed: don't). It writes fake users
-- straight into auth.users with a known password.
-- On a hosted project, sign up through the app and use
-- supabase/snippets/bootstrap-super-admin.sql instead.

insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000001', 'authenticated', 'authenticated',
   'admin@borges.local', extensions.crypt('Borges2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Sara Admin"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000002', 'authenticated', 'authenticated',
   'participant@borges.local', extensions.crypt('Borges2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Pablo Participant"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-a000-000000000003', 'authenticated', 'authenticated',
   'voter@borges.local', extensions.crypt('Borges2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"full_name":"Vera Voter"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), u.id, u.id::text,
       jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users u
where u.email like '%@borges.local';

select public.bootstrap_super_admin('admin@borges.local');
