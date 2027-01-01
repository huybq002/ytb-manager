-- Additive, service-role only. No new provider API calls or cached metrics.
begin;
alter table public.assistant_entries drop constraint assistant_entries_kind_check;
alter table public.assistant_entries add constraint assistant_entries_kind_check
 check(kind in ('report','calendar','kpi','keyword','experiment'));
-- Experiment is a KPI with an explicit variant in the note. Existing KPI rows unchanged.
-- Discover the original compound check by definition (Postgres assigns its name).
do $$ declare n text; begin
 select conname into strict n from pg_constraint where conrelid='public.assistant_entries'::regclass
 and contype='c' and pg_get_constraintdef(oid) like '%before_on < after_on%';
 execute format('alter table public.assistant_entries drop constraint %I',n);
end $$;
alter table public.assistant_entries add constraint assistant_entries_measurement_check
 check((kind in ('kpi','experiment') and channel_id is not null and metric is not null and metric_kind in ('daily','snapshot') and metric_kind is not null and metric_source is not null and before_on is not null and after_on is not null and before_on<after_on)
 or (kind not in ('kpi','experiment') and metric is null and metric_kind is null and metric_source is null and entity_id is null and before_on is null and after_on is null));
alter table public.assistant_entries add constraint assistant_entries_keyword_channel check(kind<>'keyword' or channel_id is not null);
alter table public.assistant_entries add constraint assistant_entries_experiment_video check(kind<>'experiment' or (entity_id is not null and length(trim(note))>0));

-- One owned channel, max 31 days. Counts from the entire stored catalog, independently from date.
create function public.assistant_quality(p_owner uuid,p_channel uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare result jsonb;
begin
 if p_to<p_from or p_to-p_from>30 then raise exception 'Invalid quality range'; end if;
 with owned as (
  select id,external_id,title,platform,status,last_synced_at,(last_error is not null and last_error<>'') as has_error
  from channels where owner_id=p_owner and id=p_channel
 ), catalog as (
  select count(*) as stored_count,count(*) filter(where published_at is null) as undated_count,
  count(*) filter(where published_at>=p_from::timestamp at time zone 'UTC' and published_at<(p_to+1)::timestamp at time zone 'UTC') as period_count,
  max(published_at) as latest_published_at
  from contents v join owned c on c.id=v.channel_id
 ), selected as (
  select m.* from metrics m join owned c on c.id=m.channel_id
  where m.date between p_from and p_to and
    ((m.entity='channel' and m.entity_id=c.external_id) or (m.entity='content' and exists(select 1 from contents v where v.channel_id=c.id and v.external_id=m.entity_id)))
 ), groups as (
  select entity,metric,kind,source,unit,currency,
  case when dimension='' then '' else split_part(dimension,':',1) end as dimension_group,
  count(*) as rows,count(distinct date) as days,min(date) as first_date,max(date) as last_date
  from selected group by 1,2,3,4,5,6,7
 ), limited as (select * from groups order by (metric not in ('views','followers','likes','comments','shares','watch_minutes','avg_watch_seconds','avg_watch_percent','impressions','ctr','reach','content_count','engaged_views','audience_watch_ratio','relative_retention','completion_rate')),entity,metric,kind,source,unit,currency,dimension_group limit 101),
 totals as (
  select distinct on(source,unit,currency) date,source,unit,currency,value from selected
  where entity='channel' and metric='content_count' and kind='snapshot' and dimension=''
  order by source,unit,currency,date desc limit 21
 ), view_dates as (
  select source,unit,currency,max(date) as date from selected
  where entity='content' and metric='views' and kind='snapshot' and dimension='' and unit='count'
  group by source,unit,currency order by source,unit,currency limit 21
 ), video_views as (
  select d.source,d.unit,d.currency,d.date,count(*) as observed,count(*) filter(where m.value=0) as zero_count
  from view_dates d join selected m on (m.source,m.unit,m.currency,m.date)=(d.source,d.unit,d.currency,d.date)
  where m.entity='content' and m.metric='views' and m.kind='snapshot' and m.dimension=''
  group by d.source,d.unit,d.currency,d.date order by d.source,d.unit,d.currency
 ), job as (
  select j.status,j.finished_at,j.pages_completed,j.failure_count from sync_jobs j join owned c on c.id=j.channel_id
  order by j.created_at desc,j.id desc limit 1
 )
 select jsonb_build_object('channel',to_jsonb(c)-'external_id','catalog',to_jsonb(v),
 'coverage',coalesce((select jsonb_agg(to_jsonb(g)) from (select * from limited limit 100) g),'[]'::jsonb),
 'coverage_truncated',(select count(*)>100 from limited),
 'counts',coalesce((select jsonb_agg(to_jsonb(t)) from (select * from totals limit 20) t),'[]'::jsonb),
 'counts_truncated',(select count(*)>20 from totals),'video_views',coalesce((select jsonb_agg(to_jsonb(x)) from (select * from video_views limit 20) x),'[]'::jsonb),'video_views_truncated',(select count(*)>20 from video_views),'job',(select to_jsonb(job) from job))
 into result from owned c cross join catalog v;
 return result;
end $$;
revoke all on function public.assistant_quality(uuid,uuid,date,date) from public,anon,authenticated;
grant execute on function public.assistant_quality(uuid,uuid,date,date) to service_role;
commit;
