-- M01: bounded, read-only, owner-scoped dashboard summary. No new stored data.
begin;
create function public.report_overview_m01(
 p_owner uuid,p_from date,p_to date,p_platform text default null,
 p_project uuid default null,p_channel uuid default null,p_page integer default 0
) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb; prior_from date;
begin
 if p_from is null or p_to is null or p_to<p_from or p_to-p_from>365
 or p_page is null or p_page<0 or p_page>1000 then raise exception 'Invalid overview range'; end if;
 prior_from:=p_from-(p_to-p_from+1);
 with owned as materialized (
  select id,external_id,platform,title,project_id,status,last_synced_at,avatar_url,(last_error is not null) as has_error
  from channels where owner_id=p_owner
  and (p_platform is null or platform=p_platform)
  and (p_project is null or project_id=p_project) and (p_channel is null or id=p_channel)
 ), page as materialized (
  select * from owned order by lower(title),id limit 10 offset p_page*10
 ), candidates as materialized (
  select m.channel_id,m.metric,m.kind,m.source,m.unit,m.date,m.value,
   case when m.source='manual.csv' then 1 else 0 end as priority
  from metrics m join page c on c.id=m.channel_id and c.external_id=m.entity_id
  where m.entity='channel' and m.dimension='' and m.currency=''
  and m.value>=0 and m.value<'Infinity'::float8
  and ((m.kind='daily' and m.date between prior_from and p_to
    and ((m.metric in ('views','followers_gained') and m.unit='count') or (m.metric='watch_minutes' and m.unit='minutes')))
   or (m.kind='snapshot' and m.date between p_from and p_to and m.metric in ('followers','views') and m.unit='count'))
  and (m.source='manual.csv'
   or (c.platform='youtube' and ((m.kind='daily' and m.source='youtube.analytics') or (m.kind='snapshot' and m.source='youtube.data')))
   or (c.platform='tiktok' and m.source='tiktok.display' and m.kind='snapshot')
   or (c.platform='facebook' and m.source='facebook.graph' and m.kind='snapshot'))
 ), choices as (
  select distinct on(channel_id,metric,kind) channel_id,metric,kind,source,unit
  from candidates where date>=p_from
  order by channel_id,metric,kind,priority,source
 ), series as (
  select d.channel_id,d.metric,d.kind,d.source,d.unit,
    jsonb_agg(jsonb_build_array(d.date,d.value) order by d.date) as points
  from candidates d join choices c using(channel_id,metric,kind,source,unit)
  where d.kind='daily' or d.date=(select max(s.date) from candidates s where s.channel_id=d.channel_id and s.metric=d.metric and s.kind=d.kind and s.source=d.source and s.unit=d.unit)
  group by d.channel_id,d.metric,d.kind,d.source,d.unit
 ), detail as (
  select c.*,
   (select count(*) from contents v where v.channel_id=c.id and v.published_at>=p_from::timestamp at time zone 'UTC' and v.published_at<(p_to+1)::timestamp at time zone 'UTC') as published_count,
   coalesce((select jsonb_agg(jsonb_build_object('metric',s.metric,'kind',s.kind,'source',s.source,'unit',s.unit,'points',s.points) order by s.metric,s.kind) from series s where s.channel_id=c.id),'[]'::jsonb) as series,
   tops.data as top
  from page c
  left join lateral (
   -- Only compare videos from one channel, same snapshot date and source.
   with observed as materialized (
    select v.id,v.title,m.date,m.value,m.source
    from metrics m join contents v on v.channel_id=m.channel_id and v.external_id=m.entity_id
    where m.channel_id=c.id and m.entity='content' and m.metric='views' and m.kind='snapshot'
    and m.dimension='' and m.currency='' and m.unit='count' and m.value>=0 and m.value<'Infinity'::float8
    and m.date between p_from and p_to
    and (m.source='manual.csv' or (c.platform='youtube' and m.source='youtube.data') or (c.platform='tiktok' and m.source='tiktok.display') or (c.platform='facebook' and m.source='facebook.video_insights'))
   ), chosen as (
    select date,source from observed order by (source='manual.csv'),date desc,source limit 1
   ), same_day as (
    select o.id,o.title,o.value from observed o join chosen using(date,source)
   )
   select (select jsonb_build_object('date',date,'source',source,'observed',(select count(*) from same_day),
    'items',coalesce((select jsonb_agg(to_jsonb(t) order by value desc,id) from (select * from same_day order by value desc,id limit 3) t),'[]'::jsonb)) from chosen) as data
  ) tops on true
 )
 select jsonb_build_object('total',(select count(*) from owned),
 'connected',(select count(*) from owned where status='connected'),
 'published',(select count(*) from contents v join owned o on o.id=v.channel_id where v.published_at>=p_from::timestamp at time zone 'UTC' and v.published_at<(p_to+1)::timestamp at time zone 'UTC'),
 'activeJobs',(select count(*) from sync_jobs j join owned o on j.channel_id=o.id where j.status in ('queued','running')),
 'platforms',coalesce((select jsonb_object_agg(platform,jsonb_build_object('total',n,'connected',connected)) from (select platform,count(*) n,count(*) filter(where status='connected') connected from owned group by platform) grouped),'{}'::jsonb),
 'recentJobs',coalesce((select jsonb_agg(to_jsonb(j) order by created_at desc,id) from (select j.id,o.title,j.status,j.created_at from sync_jobs j join owned o on o.id=j.channel_id order by j.created_at desc,j.id limit 4) j),'[]'::jsonb),
 'alerts',coalesce((select jsonb_agg(to_jsonb(a) order by lower(title),id) from (select id,title from owned where status<>'connected' or has_error or last_synced_at is null or last_synced_at<now()-interval '2 days' order by lower(title),id limit 3) a),'[]'::jsonb),
 'items',coalesce((select jsonb_agg(to_jsonb(d) order by lower(title),id) from detail d),'[]'::jsonb)) into result;
 return result;
end $$;
revoke all on function public.report_overview_m01(uuid,date,date,text,uuid,uuid,integer) from public,anon,authenticated;
grant execute on function public.report_overview_m01(uuid,date,date,text,uuid,uuid,integer) to service_role;
commit;
