begin;
create table public.github_installations (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 installation_id text not null check(installation_id ~ '^[0-9]{1,20}$'),
 account_login text not null, account_type text not null check(account_type in ('User','Organization')),
 created_at timestamptz not null default now(), disabled_at timestamptz,
 unique(owner_id,id), unique(owner_id,installation_id)
);
create table public.github_connect_states (
 state_hash text primary key, owner_id uuid not null references auth.users on delete cascade,
 expires_at timestamptz not null
);
alter table public.github_installations enable row level security;
alter table public.github_connect_states enable row level security;
revoke all on public.github_installations,public.github_connect_states from anon,authenticated;
grant all on public.github_installations,public.github_connect_states to service_role;
create function public.consume_github_connect(p_owner uuid,p_hash text) returns boolean
language sql security definer set search_path=public as $$
 with consumed as (delete from github_connect_states where owner_id=p_owner and state_hash=p_hash and expires_at>now() returning 1)
 select exists(select 1 from consumed);
$$;
revoke all on function public.consume_github_connect(uuid,text) from public,anon,authenticated;
grant execute on function public.consume_github_connect(uuid,text) to service_role;
alter table public.content_sources add column github_installation_id uuid;
alter table public.content_sources add constraint source_github_installation_fk foreign key(owner_id,github_installation_id) references public.github_installations(owner_id,id) on delete restrict;
alter table public.content_sources drop constraint content_sources_mode_check;
alter table public.content_sources add constraint content_sources_mode_check check(mode in ('public','runner','github'));
alter table public.content_sources add constraint source_github_mode check ((mode='github')=(github_installation_id is not null));
commit;
