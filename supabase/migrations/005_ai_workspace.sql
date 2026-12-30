-- Additive AI workspace. No provider tokens, model API calls, or copied KPI values.
begin;
create unique index channels_owner_id_pair on public.channels(owner_id,id);
create table public.assistant_entries (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 channel_id uuid,
 kind text not null check(kind in ('report','calendar','kpi')),
 title text not null check(length(title) between 1 and 160),
 note text not null default '' check(length(note)<=12000),
 origin text not null default 'manual' check(origin in ('manual','assistant_rules','external_ai')),
 scheduled_on date,
 status text not null default 'draft' check(status in ('draft','planned','in_progress','done')),
 metric text, metric_kind text, metric_source text, entity_id text,
 before_on date, after_on date,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(owner_id,channel_id) references public.channels(owner_id,id) on delete cascade,
 check((kind='calendar' and scheduled_on is not null) or (kind<>'calendar' and scheduled_on is null)),
 check((kind='kpi' and channel_id is not null and metric is not null and metric_kind is not null and metric_kind in ('daily','snapshot') and metric_source is not null and before_on is not null and after_on is not null and before_on<after_on)
       or (kind<>'kpi' and metric is null and metric_kind is null and metric_source is null and entity_id is null and before_on is null and after_on is null)),
 check(metric is null or length(metric)<=80), check(metric_source is null or length(metric_source)<=100), check(entity_id is null or length(entity_id)<=200)
);
create index assistant_entries_owner_kind on public.assistant_entries(owner_id,kind,created_at desc,id);
create index assistant_calendar_owner_date on public.assistant_entries(owner_id,scheduled_on) where kind='calendar';
alter table public.assistant_entries enable row level security;
revoke all on public.assistant_entries from public,anon,authenticated;
grant all on public.assistant_entries to service_role;
-- Preserve existing retention and add 30-day report history. Calendar/KPI configuration
-- contains user-authored text and date references, not cached provider values.
create or replace function public.prune_expired() returns void language plpgsql security definer set search_path=public as $$
begin
 delete from metrics where source<>'manual.csv' and date < current_date-30;
 delete from oauth_states where expires_at<now();
 delete from sync_jobs where status in ('done','partial','failed') and finished_at<now()-interval '30 days';
 delete from usage_budget where day<current_date-35;
 delete from assistant_entries where kind='report' and created_at<now()-interval '30 days';
end $$;
-- Bound response by 20 channels, 24 raw observations/channel; page every channel.
-- Never aggregate across channels/sources or mix daily and lifetime snapshots.
create function public.assistant_channel_insights(p_owner uuid,p_from date,p_to date,p_platform text default null,p_project uuid default null,p_channel uuid default null,p_source text default null,p_page integer default 0)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare result jsonb;
begin
 if p_page<0 or p_page>1000 or p_to<p_from or p_to-p_from>30 then raise exception 'Invalid insight range'; end if;
 with picked as (
  select id,title,platform,status,last_synced_at,last_error from channels
  where owner_id=p_owner and (p_platform is null or platform=p_platform) and (p_project is null or project_id=p_project) and (p_channel is null or id=p_channel)
  order by title,id limit 21 offset p_page*20
 ), selected as (select * from picked order by title,id limit 20),
 data as (
  select c.*,v.content_count,m.observations,m.observations_truncated
  from selected c
  cross join lateral (select count(*) as content_count from contents v where v.channel_id=c.id and v.published_at>=p_from::timestamp at time zone 'UTC' and v.published_at<(p_to+1)::timestamp at time zone 'UTC') v
  cross join lateral (
   with latest as (
    select distinct on(metric,source,kind,unit,currency) metric,value,date,source,kind,unit,currency
    from metrics where channel_id=c.id and entity='channel' and dimension='' and kind in ('daily','snapshot')
     and date between p_from and p_to and (p_source is null or source=p_source) and metric in ('views','followers','likes','comments','shares','watch_minutes','avg_watch_seconds','avg_watch_percent','impressions','ctr','reach','content_count','engaged_views')
    order by metric,source,kind,unit,currency,date desc
   ), limited as (select * from latest order by metric,source,kind,unit,currency limit 25)
   select coalesce((select jsonb_agg(to_jsonb(x)) from (select * from limited limit 24) x),'[]'::jsonb) observations,
    (select count(*)>24 from limited) observations_truncated
  ) m
 )
 select jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(data) order by title,id) from data),'[]'::jsonb),'hasMore',(select count(*)>20 from picked)) into result;
 return result;
end $$;
revoke all on function public.assistant_channel_insights(uuid,date,date,text,uuid,uuid,text,integer) from public,anon,authenticated;
grant execute on function public.assistant_channel_insights(uuid,date,date,text,uuid,uuid,text,integer) to service_role;
commit;
