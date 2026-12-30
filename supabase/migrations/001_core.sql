-- Run once on a dedicated FREE Supabase project. Service-role-only application data.
create extension if not exists pgcrypto;
create table public.projects (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 name text not null check(length(name) between 1 and 120), created_at timestamptz not null default now(), unique(owner_id,name)
);
create table public.channels (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 project_id uuid references public.projects on delete set null, platform text not null check(platform in ('youtube','tiktok','facebook')),
 external_id text not null, title text not null, avatar_url text, token_cipher text, token_expires_at timestamptz,
 scopes text[] not null default '{}', status text not null default 'connected', next_sync_at timestamptz not null default now(),
 last_synced_at timestamptz, last_error text, created_at timestamptz not null default now(),
 unique(owner_id,platform,external_id)
);
create index channels_due on public.channels(next_sync_at) where status='connected';
create table public.contents (
 id uuid primary key default gen_random_uuid(), channel_id uuid not null references public.channels on delete cascade,
 external_id text not null, title text not null, url text, thumbnail_url text, published_at timestamptz, duration_seconds integer,
 format text, created_at timestamptz not null default now(), unique(channel_id,external_id)
);
create index contents_channel_recent on public.contents(channel_id,published_at desc);
create table public.metrics (
 channel_id uuid not null references public.channels on delete cascade, entity text not null check(entity in ('channel','content')),
 entity_id text not null, date date not null, metric text not null, value double precision not null,
 kind text not null check(kind in ('snapshot','daily','window')), source text not null, unit text not null,
 dimension text not null default '', currency text not null default '', collected_at timestamptz not null default now(),
 primary key(channel_id,entity,entity_id,date,metric,kind,source,dimension,currency)
);
create index metrics_channel_date on public.metrics(channel_id,date desc);
create table public.oauth_states (
 state_hash text primary key, owner_id uuid not null references auth.users on delete cascade,
 platform text not null, expires_at timestamptz not null, verifier_cipher text
);
create table public.sync_jobs (
 id uuid primary key default gen_random_uuid(), channel_id uuid not null references public.channels on delete cascade,
 status text not null default 'queued' check(status in ('queued','running','done','failed')),
 attempts integer not null default 0, available_at timestamptz not null default now(), created_at timestamptz not null default now(),
 started_at timestamptz, finished_at timestamptz, error text, cursor text
);
create unique index sync_one_active on public.sync_jobs(channel_id) where status in ('queued','running');
create index sync_pending on public.sync_jobs(available_at) where status='queued';
create table public.usage_budget (
 day date not null, key text not null, used bigint not null default 0, primary key(day,key)
);
create table public.media_assets (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 project_id uuid references public.projects on delete set null, provider text not null check(provider in ('r2','imagekit','supabase')),
 name text not null, object_key text not null, provider_id text, size_bytes bigint not null check(size_bytes>0),
 mime_type text not null, url text, status text not null default 'reserved' check(status in ('reserved','ready','failed')),
 created_at timestamptz not null default now(), unique(provider,object_key)
);
create table public.production_costs (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 project_id uuid references public.projects on delete set null, channel_id uuid references public.channels on delete cascade,
 date date not null, amount numeric(14,2) not null check(amount>=0), currency text not null, note text
);
create table public.audit_logs (
 id bigint generated always as identity primary key, owner_id uuid references auth.users on delete cascade,
 action text not null, detail text, created_at timestamptz not null default now()
);
-- Reject all direct client access to privileged tables, including encrypted credentials.
do $$ declare t text; begin
 foreach t in array array['projects','channels','contents','metrics','oauth_states','sync_jobs','usage_budget','media_assets','production_costs','audit_logs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
create function public.reserve_budget(p_key text,p_amount integer,p_limit integer) returns boolean language plpgsql security definer set search_path=public as $$
declare n bigint;
begin
 if p_amount<1 or p_limit<p_amount then return false; end if;
 insert into usage_budget(day,key,used) values ((now() at time zone 'utc')::date,p_key,p_amount)
 on conflict(day,key) do update set used=usage_budget.used+excluded.used where usage_budget.used+excluded.used<=p_limit
 returning used into n;
 return n is not null;
end $$;
create function public.consume_oauth(p_hash text,p_platform text,p_owner uuid) returns setof oauth_states language sql security definer set search_path=public as $$
 delete from oauth_states where state_hash=p_hash and platform=p_platform and owner_id=p_owner and expires_at>now() returning *;
$$;
create function public.enqueue_sync(p_channel uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare job uuid;
begin
 insert into sync_jobs(channel_id) values(p_channel) on conflict do nothing returning id into job;
 if job is null then select id into job from sync_jobs where channel_id=p_channel and status in ('queued','running') limit 1; end if;
 return job;
end $$;
create function public.schedule_due(p_limit integer default 20) returns setof sync_jobs language plpgsql security definer set search_path=public as $$
begin
 update sync_jobs set status='queued',available_at=now(),error='Recovered expired execution' where status='running' and started_at<now()-interval '20 minutes' and attempts<3;
 update sync_jobs set status='failed',finished_at=now(),error='Expired execution' where status='running' and started_at<now()-interval '20 minutes' and attempts>=3;
 insert into sync_jobs(channel_id) select id from channels where status='connected' and next_sync_at<=now() and not exists(select 1 from sync_jobs j where j.channel_id=channels.id and j.status in ('queued','running')) order by next_sync_at limit least(p_limit,50) on conflict do nothing;
 return query select * from sync_jobs where status='queued' and available_at<=now() order by available_at limit least(p_limit,50);
end $$;
create function public.claim_sync(p_job uuid) returns setof sync_jobs language sql security definer set search_path=public as $$
 update sync_jobs set status='running',started_at=now(),attempts=attempts+1 where id=p_job and status='queued' and available_at<=now() returning *;
$$;
create function public.reserve_media(p_owner uuid,p_provider text,p_key text,p_name text,p_size bigint,p_mime text,p_cap bigint,p_project uuid default null) returns uuid language plpgsql security definer set search_path=public as $$
declare asset uuid; bytes bigint;
begin
 perform pg_advisory_xact_lock(hashtext('media:'||p_provider));
 select coalesce(sum(size_bytes),0) into bytes from media_assets where provider=p_provider and status in ('reserved','ready');
 if p_size<=0 or bytes+p_size>p_cap then return null; end if;
 insert into media_assets(owner_id,provider,object_key,name,size_bytes,mime_type,project_id) values(p_owner,p_provider,p_key,p_name,p_size,p_mime,p_project) returning id into asset;
 return asset;
end $$;
create function public.resource_usage() returns jsonb language sql security definer set search_path=public as $$
 select jsonb_build_object('database_bytes',pg_database_size(current_database()),'media',(select coalesce(jsonb_object_agg(provider,bytes),'{}') from (select provider,sum(size_bytes) bytes from media_assets where status in ('reserved','ready') group by provider) x),'operations',(select coalesce(jsonb_object_agg(key,used),'{}') from usage_budget where day=(now() at time zone 'utc')::date));
$$;
-- Restrict definer RPCs to the backend.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('reserve_budget','consume_oauth','enqueue_sync','schedule_due','claim_sync','reserve_media','resource_usage') loop
 execute format('revoke all on function %s from public,anon,authenticated',f.sig);
 execute format('grant execute on function %s to service_role',f.sig);
 end loop;
end $$;
-- Private bucket: only backend service role can upload or remove.
insert into storage.buckets(id,name,public,file_size_limit) values('media','media',false,8388608) on conflict(id) do nothing;

-- Conservative retention: API data is refreshed or deleted after 30 days.
-- This does not grant permission to store data, and manual imports must be lawful.
create function public.prune_expired() returns void language plpgsql security definer set search_path=public as $$
begin
 delete from metrics where source<>'manual.csv' and date < current_date-30;
 delete from oauth_states where expires_at<now();
 delete from sync_jobs where status in ('done','failed') and finished_at<now()-interval '30 days';
 delete from usage_budget where day<current_date-35;
end $$;
revoke all on function public.prune_expired() from public,anon,authenticated;
grant execute on function public.prune_expired() to service_role;
