-- SmartVaad – 06 migration: keep the login e-mail on the profile so managers can list users.
-- Safe to run once on a project where 01-05 already ran.
alter table profiles add column if not exists email text;
update profiles p set email = u.email from auth.users u where u.id = p.id and p.email is null;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, phone, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', ''), new.raw_user_meta_data ->> 'phone', new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end $$;
