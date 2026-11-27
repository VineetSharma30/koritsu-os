-- Password accounts use handles. Only a verified identity provider can supply a real email.
create or replace function public.check_koritsu_handle()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data->>'provider', 'email') = 'email'
     and coalesce(new.email, '') !~ '^[a-z][a-z0-9_-]{0,30}@accounts\.koritsu\.invalid$' then
    raise exception 'Choose a Koritsu username to create a password account.';
  end if;
  return new;
end;
$$;
revoke all on function public.check_koritsu_handle() from public, anon, authenticated;
create trigger check_koritsu_handle before insert or update of email on auth.users
for each row execute function public.check_koritsu_handle();

create table public.workspace_backups (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision uuid not null,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and octet_length(snapshot::text) <= 8000000)
);
alter table public.workspace_backups enable row level security;
revoke all on public.workspace_backups from public, anon, authenticated;
grant select, insert, update, delete on public.workspace_backups to authenticated;
create policy owner_only on public.workspace_backups for all to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
