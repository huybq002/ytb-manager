-- Additive migration; run once after 001_core.sql and 002_analytics.sql. Never stores plaintext MCP credentials.
begin;
create table public.mcp_keys (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users on delete cascade,
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 label text not null check(length(label) between 1 and 80),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now() + interval '30 days')
);
create index mcp_keys_owner on public.mcp_keys(owner_id);
alter table public.mcp_keys enable row level security;
revoke all on public.mcp_keys from public, anon, authenticated;
grant all on public.mcp_keys to service_role;

create function public.issue_mcp_key(p_owner uuid,p_hash text,p_label text)
returns table(id uuid,label text,created_at timestamptz,expires_at timestamptz)
language plpgsql security invoker set search_path=public as $$
begin
 perform pg_advisory_xact_lock(hashtext('mcp-key:'||p_owner::text));
 delete from mcp_keys k where k.owner_id=p_owner and k.expires_at<=now();
 if (select count(*) from mcp_keys k where k.owner_id=p_owner)>=5 then return; end if;
 if not reserve_budget('mcp_issue:'||p_owner::text,1,20) then return; end if;
 return query insert into mcp_keys(owner_id,token_hash,label) values(p_owner,p_hash,p_label)
 returning mcp_keys.id,mcp_keys.label,mcp_keys.created_at,mcp_keys.expires_at;
end $$;

-- Both budgets are atomic across competing requests and reset at UTC midnight.
create function public.consume_mcp_key(p_hash text)
returns table(owner_id uuid,limited boolean)
language plpgsql security invoker set search_path=public as $$
declare v_owner uuid;
begin
 select k.owner_id into v_owner from mcp_keys k where k.token_hash=p_hash and k.expires_at>now();
 if v_owner is null then return; end if;
 if not reserve_budget('mcp_read:'||v_owner::text,1,200)
 or not reserve_budget('mcp_read_global',1,1000) then
  return query select v_owner,true; return;
 end if;
 return query select v_owner,false;
end $$;
revoke all on function public.issue_mcp_key(uuid,text,text) from public,anon,authenticated;
revoke all on function public.consume_mcp_key(text) from public,anon,authenticated;
grant execute on function public.issue_mcp_key(uuid,text,text) to service_role;
grant execute on function public.consume_mcp_key(text) to service_role;
commit;
