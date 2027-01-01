-- Additive, service-role only. Apply before deploying the new sync Worker.
begin;
create or replace function public.commit_sync_step(
 p_job uuid,p_attempt integer,p_channel uuid,p_cipher text,p_step text,p_payload jsonb
) returns boolean language plpgsql security definer set search_path=public as $$
declare j sync_jobs%rowtype; c channels%rowtype; v_now timestamptz:=now(); v_status text; v_available timestamptz;
begin
 select * into j from sync_jobs where id=p_job and channel_id=p_channel and status='running' and attempts=p_attempt and started_at>now()-interval '20 minutes' for update;
 if not found then return false; end if;
 select * into c from channels where id=p_channel for update;
 if not found then return false; end if;
 -- Exact sealed ciphertext changes on every reconnect or refresh, even if expiry is identical.
 if c.status<>'connected' or c.token_cipher is null or c.token_cipher is distinct from p_cipher then
  update sync_jobs set status='failed',finished_at=v_now,error='Connection changed during sync',cursor=null where id=j.id;
  return false;
 end if;
 if p_step='token' then
  if coalesce(p_payload->>'token_cipher','')='' then raise exception 'Invalid token step'; end if;
  update channels set token_cipher=p_payload->>'token_cipher',token_expires_at=(p_payload->>'token_expires_at')::timestamptz where id=c.id;
 elsif p_step='page' then
  v_status:=p_payload->>'status';v_available:=(p_payload->>'available_at')::timestamptz;
  if v_status is null or v_status not in ('queued','partial','done') or v_available is null or (p_payload->>'pages_completed')::integer is distinct from j.pages_completed+1 then raise exception 'Invalid page step'; end if;
  insert into contents(channel_id,external_id,title,url,thumbnail_url,published_at,duration_seconds,format)
  select c.id,r.external_id,r.title,r.url,r.thumbnail_url,r.published_at,r.duration_seconds,r.format
  from jsonb_to_recordset(p_payload->'contents') as r(external_id text,title text,url text,thumbnail_url text,published_at timestamptz,duration_seconds integer,format text)
  on conflict(channel_id,external_id) do update set title=excluded.title,url=excluded.url,thumbnail_url=excluded.thumbnail_url,published_at=excluded.published_at,duration_seconds=excluded.duration_seconds,format=excluded.format;
  insert into metrics(channel_id,entity,entity_id,date,metric,value,kind,source,unit,dimension,currency,collected_at)
  select c.id,r.entity,r.entity_id,r.date,r.metric,r.value,r.kind,r.source,r.unit,coalesce(r.dimension,''),coalesce(r.currency,''),v_now
  from jsonb_to_recordset(p_payload->'metrics') as r(entity text,entity_id text,date date,metric text,value double precision,kind text,source text,unit text,dimension text,currency text)
  on conflict(channel_id,entity,entity_id,date,metric,kind,source,dimension,currency) do update set value=excluded.value,unit=excluded.unit,collected_at=excluded.collected_at;
  update sync_jobs set status=v_status,available_at=v_available,finished_at=case when v_status='queued' then null else v_now end,
   pages_completed=j.pages_completed+1,failure_count=0,cursor=p_payload->>'cursor',
   warnings=array(select jsonb_array_elements_text(p_payload->'warnings')),error=p_payload->>'error' where id=j.id;
  if v_status<>'queued' then update channels set last_synced_at=v_now,next_sync_at=v_now+interval '1 day',last_error=p_payload->>'error' where id=c.id;end if;
 elsif p_step='failure' then
  v_status:=p_payload->>'status';v_available:=(p_payload->>'available_at')::timestamptz;
  if v_status is null or v_status not in ('queued','failed') or v_available is null then raise exception 'Invalid failure step';end if;
  update sync_jobs set status=v_status,failure_count=j.failure_count+1,error=p_payload->>'error',available_at=v_available,
   finished_at=case when v_status='failed' then v_now else null end where id=j.id;
  update channels set last_error=p_payload->>'error',status=case when p_payload->>'permanent'='true' then 'reauth_required' else c.status end,
   next_sync_at=case when v_status='failed' and p_payload->>'permanent'<>'true' then greatest(v_available,v_now+interval '1 day') else v_available end where id=c.id;
 else raise exception 'Invalid sync step';
 end if;
 return true;
end $$;
revoke all on function public.commit_sync_step(uuid,integer,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.commit_sync_step(uuid,integer,uuid,text,text,jsonb) to service_role;

-- Back off terminal lease recoveries before the scheduler considers new jobs.
create or replace function public.schedule_due(p_limit integer default 20) returns setof sync_jobs language plpgsql security definer set search_path=public as $$
begin
 with recovered as (
  update sync_jobs set status=case when failure_count+1>=3 then 'failed' else 'queued' end,
   failure_count=failure_count+1,available_at=now()+interval '15 minutes',
   finished_at=case when failure_count+1>=3 then now() else null end,error='Recovered expired execution'
  where status='running' and started_at<now()-interval '20 minutes' returning channel_id,status
 )
 update channels c set next_sync_at=greatest(c.next_sync_at,now()+interval '1 day'),last_error='Recovered expired execution'
 from recovered r where r.channel_id=c.id and r.status='failed' and c.status='connected';
 insert into sync_jobs(channel_id,cursor)
 select c.id,case when last_job.status='partial' then last_job.cursor else null end
 from channels c left join lateral (select status,cursor from sync_jobs j where j.channel_id=c.id order by created_at desc,id desc limit 1) last_job on true
 where c.status='connected' and c.next_sync_at<=now()
 and not exists(select 1 from sync_jobs j where j.channel_id=c.id and j.status in ('queued','running'))
 order by c.next_sync_at limit least(p_limit,50) on conflict do nothing;
 return query select * from sync_jobs where status='queued' and available_at<=now() order by available_at limit least(p_limit,50);
end $$;
-- Preserve existing pruning and remove expired GitHub OAuth state.
create or replace function public.prune_expired() returns void language plpgsql security definer set search_path=public as $$
begin
 delete from metrics where source<>'manual.csv' and date < current_date-30;
 delete from oauth_states where expires_at<now();
 delete from github_connect_states where expires_at<now();
 delete from sync_jobs where status in ('done','partial','failed') and finished_at<now()-interval '30 days';
 delete from usage_budget where day<current_date-35;
 delete from assistant_entries where kind='report' and created_at<now()-interval '30 days';
end $$;
commit;
