-- Apply once after 001_core.sql; no destructive schema changes.
begin;
alter table public.sync_jobs add column pages_completed integer not null default 0 check (pages_completed>=0);
alter table public.sync_jobs add column failure_count integer not null default 0 check (failure_count>=0);
alter table public.sync_jobs add column warnings text[] not null default '{}';
alter table public.sync_jobs drop constraint sync_jobs_status_check;
alter table public.sync_jobs add constraint sync_jobs_status_check check(status in ('queued','running','done','partial','failed'));

-- A new pass can continue from a saved cursor, without reusing a running job.
create function public.resume_sync(p_channel uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare job uuid; saved text;
begin
 select case when status in ('partial','failed') then cursor else null end into saved from sync_jobs where channel_id=p_channel order by created_at desc,id desc limit 1;
 if saved is null then return null; end if;
 insert into sync_jobs(channel_id,cursor) values(p_channel,saved) on conflict do nothing returning id into job;
 if job is null then select id into job from sync_jobs where channel_id=p_channel and status in ('queued','running') limit 1; end if;
 return job;
end $$;

create or replace function public.schedule_due(p_limit integer default 20) returns setof sync_jobs language plpgsql security definer set search_path=public as $$
begin
 update sync_jobs set status=case when failure_count+1>=3 then 'failed' else 'queued' end,
 failure_count=failure_count+1, available_at=now()+interval '15 minutes',
 finished_at=case when failure_count+1>=3 then now() else null end,
 error='Recovered expired execution'
 where status='running' and started_at<now()-interval '20 minutes';
 insert into sync_jobs(channel_id) select id from channels where status='connected' and next_sync_at<=now()
 and not exists(select 1 from sync_jobs j where j.channel_id=channels.id and j.status in ('queued','running'))
 order by next_sync_at limit least(p_limit,50) on conflict do nothing;
 return query select * from sync_jobs where status='queued' and available_at<=now() order by available_at limit least(p_limit,50);
end $$;

create or replace function public.prune_expired() returns void language plpgsql security definer set search_path=public as $$
begin
 delete from metrics where source<>'manual.csv' and date < current_date-30;
 delete from oauth_states where expires_at<now();
 delete from sync_jobs where status in ('done','partial','failed') and finished_at<now()-interval '30 days';
 delete from usage_budget where day<current_date-35;
end $$;

create index if not exists metrics_report_channel_date on public.metrics(channel_id,entity,metric,date desc);
create index if not exists channels_owner_platform_project on public.channels(owner_id,platform,project_id);

-- All reporting filters are applied in SQL before paging. The authenticated
-- owner is supplied only by the server, not by the client. JSONB prevents
-- PostgREST row caps from silently truncating a report or chart.
create function public.report_rows(
 p_owner uuid,p_resource text,p_from date,p_to date,p_platform text default null,
 p_project uuid default null,p_channel uuid default null,p_page integer default 0,
 p_metric text default null,p_kind text default null,p_source text default null,
 p_query text default null,p_entity text default 'channel',p_entity_id text default null,
 p_revenue boolean default false
) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
 if p_page<0 or p_page>1000 or p_to<p_from or p_to-p_from>365 then raise exception 'Invalid report range'; end if;
 if p_resource='contents' then
  with picked as (
   select v.id,v.channel_id,v.external_id,v.title,v.url,v.thumbnail_url,v.published_at,v.duration_seconds,v.format
   from contents v join channels c on c.id=v.channel_id
   where c.owner_id=p_owner and (p_platform is null or c.platform=p_platform)
   and (p_project is null or c.project_id=p_project) and (p_channel is null or c.id=p_channel)
   and v.published_at>=p_from::timestamp at time zone 'UTC'
   and v.published_at<(p_to+1)::timestamp at time zone 'UTC'
   and (p_query is null or strpos(lower(v.title||' '||v.external_id||' '||c.title),lower(p_query))>0)
   order by v.published_at desc,v.id limit 251 offset p_page*250
  ), page as (select * from picked order by published_at desc,id limit 250)
  select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(page) order by published_at desc,id) from page),'[]'::jsonb),'hasMore',(select count(*)>250 from picked)) into result;
 elsif p_resource='metrics' then
  with picked as (
   select m.channel_id,m.entity,m.entity_id,m.date,m.metric,m.value,m.kind,m.source,m.unit,m.dimension,m.currency
   from metrics m join channels c on c.id=m.channel_id
   where c.owner_id=p_owner and (p_platform is null or c.platform=p_platform)
   and (p_project is null or c.project_id=p_project) and (p_channel is null or c.id=p_channel)
   and m.date between p_from and p_to and m.entity=p_entity
   and (p_entity_id is null or m.entity_id=p_entity_id)
   and (p_metric is null or m.metric=p_metric) and (p_kind is null or m.kind=p_kind)
   and (p_source is null or m.source=p_source)
   and (not p_revenue or m.currency<>'' or m.metric like '%revenue%')
   and (p_query is null or strpos(lower(m.metric||' '||m.source||' '||m.dimension||' '||c.title),lower(p_query))>0)
   order by m.date desc,m.channel_id,m.entity_id,m.metric,m.kind,m.source,m.dimension,m.currency limit 251 offset p_page*250
  ), page as (select * from picked order by date desc,channel_id,entity_id,metric,kind,source,dimension,currency limit 250)
  select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(page) order by date desc,channel_id,entity_id,metric,kind,source,dimension,currency) from page),'[]'::jsonb),'hasMore',(select count(*)>250 from picked)) into result;
 else raise exception 'Invalid report resource';
 end if;
 return result;
end $$;

create function public.report_overview(
 p_owner uuid,p_from date,p_to date,p_metric text,p_platform text default null,
 p_project uuid default null,p_channel uuid default null,p_source text default null,p_kind text default 'daily'
) returns jsonb language sql stable security definer set search_path=public as $$
 with owned as (
  select id from channels where owner_id=p_owner and (p_platform is null or platform=p_platform)
  and (p_project is null or project_id=p_project) and (p_channel is null or id=p_channel)
 ), daily as (
  select m.channel_id,m.entity,m.entity_id,m.date,m.metric,m.value,m.kind,m.source,m.unit,m.dimension,m.currency
  from metrics m join owned c on c.id=m.channel_id
  where m.entity='channel' and m.kind=p_kind and p_kind in ('daily','snapshot') and m.dimension='' and m.metric=p_metric
  and m.date between p_from and p_to and (p_source is null or m.source=p_source)
 ), grouped as (
  select channel_id,source,unit,currency,count(*) as n from daily group by channel_id,source,unit,currency
 ), leader as (select unit,currency from grouped order by n desc,channel_id,source,unit,currency limit 1),
 chosen as (
  select g.channel_id,g.source,g.unit,g.currency from grouped g join leader l using(unit,currency)
  order by g.n desc,g.channel_id,g.source limit 4
 ), snapshots as (
  select distinct on (m.channel_id,m.metric,m.source,m.unit,m.currency)
  m.channel_id,m.entity,m.entity_id,m.date,m.metric,m.value,m.kind,m.source,m.unit,m.dimension,m.currency
  from metrics m join owned c on c.id=m.channel_id
  where m.entity='channel' and m.kind='snapshot' and m.dimension='' and m.date between p_from and p_to
  and m.metric in ('views','followers','likes','content_count') and (p_source is null or m.source=p_source)
  order by m.channel_id,m.metric,m.source,m.unit,m.currency,m.date desc
  limit 4001
 )
 select jsonb_build_object(
 'series',coalesce((select jsonb_agg(to_jsonb(d) order by d.date,d.channel_id,d.source) from daily d join chosen c using(channel_id,source,unit,currency)),'[]'::jsonb),
 'seriesTotal',(select count(*) from grouped),'seriesShown',(select count(*) from chosen),
 'snapshots',coalesce((select jsonb_agg(to_jsonb(s)) from (select * from snapshots limit 4000) s),'[]'::jsonb),
 'snapshotsTruncated',(select count(*)>4000 from snapshots),
 'contentCount',(select count(*) from contents v join owned o on v.channel_id=o.id where v.published_at>=p_from::timestamp at time zone 'UTC' and v.published_at<(p_to+1)::timestamp at time zone 'UTC')
 );
$$;

-- Private manual research list; no scraping, no API quota or derived metrics.
create table public.research_items (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 platform text not null check(platform in ('youtube','tiktok','facebook')),
 kind text not null check(kind in ('competitor','content','topic')),
 title text not null check(length(title) between 1 and 160),
 topic text not null default '' check(length(topic)<=120),
 url text check(length(url)<=1000), note text not null default '' check(length(note)<=2000),
 last_reviewed_at timestamptz, created_at timestamptz not null default now()
);
create index research_owner_created on public.research_items(owner_id,created_at desc,id);
alter table public.research_items enable row level security;
revoke all on public.research_items from public,anon,authenticated;
grant all on public.research_items to service_role;
revoke all on function public.resume_sync(uuid) from public,anon,authenticated;
grant execute on function public.resume_sync(uuid) to service_role;
revoke all on function public.report_rows(uuid,text,date,date,text,uuid,uuid,integer,text,text,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.report_rows(uuid,text,date,date,text,uuid,uuid,integer,text,text,text,text,text,text,boolean) to service_role;
revoke all on function public.report_overview(uuid,date,date,text,text,uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.report_overview(uuid,date,date,text,text,uuid,uuid,text,text) to service_role;
commit;
