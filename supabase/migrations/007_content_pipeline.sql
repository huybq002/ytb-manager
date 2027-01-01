-- Additive; no platform publishing, file deletion or provider credentials.
begin;
create table public.content_sources (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 channel_id uuid not null,
 repository text not null check(length(repository) between 3 and 200),
 branch text not null check(length(branch) between 1 and 160),
 root_path text not null default '' check(length(root_path)<=240),
 mode text not null check(mode in ('public','runner')),
 brief text not null default '' check(length(brief)<=2000),
 created_at timestamptz not null default now(),
 unique(owner_id,id), unique(owner_id,channel_id,repository,branch,root_path),
 foreign key(owner_id,channel_id) references public.channels(owner_id,id) on delete cascade
);
create table public.production_tasks (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 source_id uuid not null,
 title text not null check(length(title) between 1 and 160),
 status text not null default 'idea' check(status in ('idea','producing','review','changes_requested','approved','rejected')),
 revision integer not null default 1 check(revision>0),
 package jsonb not null default '{}' check(jsonb_typeof(package)='object' and octet_length(package::text)<=24000),
 feedback text not null default '' check(length(feedback)<=2000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(owner_id,id),
 foreign key(owner_id,source_id) references public.content_sources(owner_id,id) on delete cascade
);
create index production_tasks_owner_status on public.production_tasks(owner_id,status,updated_at desc,id);
create table public.production_events (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 task_id uuid not null, revision integer not null, action text not null,
 actor text not null check(actor in ('human','runner')), feedback text not null default '',
 snapshot jsonb, created_at timestamptz not null default now(),
 foreign key(owner_id,task_id) references public.production_tasks(owner_id,id) on delete cascade
);
create index production_events_task on public.production_events(owner_id,task_id,created_at desc);
create table public.production_key_sources (
 key_id uuid primary key references public.mcp_keys on delete cascade,
 owner_id uuid not null, source_id uuid not null,
 foreign key(owner_id,source_id) references public.content_sources(owner_id,id) on delete cascade
);
do $$ declare t text; begin
 foreach t in array array['content_sources','production_tasks','production_events','production_key_sources'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;
create function public.issue_production_key(p_owner uuid,p_source uuid,p_hash text,p_label text)
returns table(id uuid,label text,created_at timestamptz,expires_at timestamptz)
language plpgsql security invoker set search_path=public as $$
declare k record;
begin
 if not exists(select 1 from content_sources s where s.owner_id=p_owner and s.id=p_source) then return; end if;
 select * into k from issue_mcp_key(p_owner,p_hash,p_label);
 if k.id is null then return; end if;
 insert into production_key_sources values(k.id,p_owner,p_source);
 return query select k.id,k.label,k.created_at,k.expires_at;
end $$;
create function public.consume_production_key(p_hash text)
returns table(owner_id uuid,source_id uuid,limited boolean)
language plpgsql security invoker set search_path=public as $$
declare k record;
begin
 select s.owner_id,s.source_id into k from production_key_sources s join mcp_keys m on m.id=s.key_id and m.owner_id=s.owner_id
 where m.token_hash=p_hash and m.expires_at>now();
 if k.owner_id is null then return; end if;
 return query select k.owner_id,k.source_id,c.limited from consume_mcp_key(p_hash) c where c.owner_id=k.owner_id;
end $$;
-- Serialize changes and retain exact approved package. Stale tabs and replayed runner calls cannot change it.
create function public.production_transition(p_owner uuid,p_task uuid,p_revision integer,p_action text,p_actor text,p_source uuid default null,p_package jsonb default null,p_feedback text default '')
returns jsonb language plpgsql security invoker set search_path=public as $$
declare t production_tasks%rowtype; next_status text;
begin
 select * into t from production_tasks where owner_id=p_owner and id=p_task and (p_source is null or source_id=p_source) for update;
 if not found or t.revision<>p_revision then return null; end if;
 if p_actor='runner' and (p_source is null or p_action not in ('start','submit')) then return null; end if;
 if p_actor not in ('human','runner') then return null; end if;
 next_status=case
 when p_action='start' and t.status in ('idea','changes_requested') then 'producing'
 when p_action='submit' and t.status in ('idea','producing','changes_requested','review') and p_package is not null then 'review'
 when p_action='approve' and p_actor='human' and t.status='review' and t.package->>'video_sha256' ~ '^[0-9a-f]{64}$' then 'approved'
 when p_action='changes' and p_actor='human' and t.status in ('review','approved') and length(trim(p_feedback))>0 then 'changes_requested'
 when p_action='reject' and p_actor='human' and t.status='review' and length(trim(p_feedback))>0 then 'rejected'
 else null end;
 if next_status is null then return null; end if;
 update production_tasks set status=next_status,revision=revision+1, package=case when p_action='submit' then p_package else package end,
 feedback=case when p_action in ('changes','reject') then p_feedback else feedback end,updated_at=now()
 where id=t.id returning * into t;
 insert into production_events(owner_id,task_id,revision,action,actor,feedback,snapshot)
 values(p_owner,t.id,t.revision,p_action,p_actor,p_feedback,case when p_action='approve' then t.package else null end);
 return to_jsonb(t);
end $$;
revoke all on function public.issue_production_key(uuid,uuid,text,text), public.consume_production_key(text), public.production_transition(uuid,uuid,integer,text,text,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.issue_production_key(uuid,uuid,text,text), public.consume_production_key(text), public.production_transition(uuid,uuid,integer,text,text,uuid,jsonb,text) to service_role;
commit;
