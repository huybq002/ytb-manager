-- Additive, after 003. Dedicated OAuth grants, not Supabase user sessions.
begin;
create table public.mcp_oauth_clients (
 id uuid primary key default gen_random_uuid(), label text not null check(length(label) between 1 and 80),
 redirect_uris text[] not null, auth_method text not null check(auth_method in ('none','client_secret_post','client_secret_basic')), secret_hash text check(secret_hash is null or secret_hash ~ '^[a-f0-9]{64}$'), created_at timestamptz not null default now(),
 check ((auth_method='none' and secret_hash is null) or (auth_method<>'none' and secret_hash is not null))
);
create table public.mcp_oauth_codes (
 code_hash text primary key check(code_hash ~ '^[a-f0-9]{64}$'),
 owner_id uuid not null references auth.users on delete cascade, client_id uuid not null references mcp_oauth_clients on delete cascade,
 redirect_uri text not null, challenge text not null, resource text not null,
 expires_at timestamptz not null default (now()+interval '5 minutes')
);
create table public.mcp_oauth_grants (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users on delete cascade,
 client_id uuid not null references mcp_oauth_clients on delete cascade, label text not null,
 resource text not null, access_hash text not null unique check(access_hash ~ '^[a-f0-9]{64}$'),
 refresh_hash text not null unique check(refresh_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(), access_expires_at timestamptz not null default(now()+interval '1 hour'),
 expires_at timestamptz not null default(now()+interval '30 days')
);
create index mcp_oauth_grants_owner on public.mcp_oauth_grants(owner_id);
do $$ declare t text; begin
 foreach t in array array['mcp_oauth_clients','mcp_oauth_codes','mcp_oauth_grants'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
end $$;

create function public.register_mcp_oauth_client(p_label text,p_redirects text[],p_method text,p_secret text)
returns uuid language plpgsql security invoker set search_path=public as $$
declare v_id uuid;
begin
 if not reserve_budget('mcp_oauth_register',1,60) then return null; end if;
 delete from mcp_oauth_codes where expires_at<=now();
 delete from mcp_oauth_grants where expires_at<=now();
 -- Registrations retained while grants or pending codes exist.
 delete from mcp_oauth_clients c where c.created_at<now()-interval '90 days'
 and not exists(select 1 from mcp_oauth_grants g where g.client_id=c.id)
 and not exists(select 1 from mcp_oauth_codes k where k.client_id=c.id);
 insert into mcp_oauth_clients(label,redirect_uris,auth_method,secret_hash) values(p_label,p_redirects,p_method,p_secret) returning id into v_id;
 return v_id;
end $$;

create function public.issue_mcp_oauth_code(p_owner uuid,p_client uuid,p_hash text,p_redirect text,p_challenge text,p_resource text)
returns boolean language plpgsql security invoker set search_path=public as $$
begin
 if not exists(select 1 from mcp_oauth_clients c where c.id=p_client and p_redirect=any(c.redirect_uris)) then return false; end if;
 if not reserve_budget('mcp_oauth_issue:'||p_owner::text,1,20) then return false; end if;
 delete from mcp_oauth_codes where owner_id=p_owner and expires_at<=now();
 insert into mcp_oauth_codes(code_hash,owner_id,client_id,redirect_uri,challenge,resource)
 values(p_hash,p_owner,p_client,p_redirect,p_challenge,p_resource);
 return true;
end $$;

create function public.exchange_mcp_oauth_code(p_client uuid,p_hash text,p_redirect text,p_challenge text,p_resource text,p_access text,p_refresh text)
returns boolean language plpgsql security invoker set search_path=public as $$
declare v_owner uuid; v_label text;
begin
 -- Match all bindings before consuming, atomically; an invalid verifier cannot burn the code.
 delete from mcp_oauth_codes k where k.code_hash=p_hash and k.client_id=p_client and k.redirect_uri=p_redirect
 and k.challenge=p_challenge and k.resource=p_resource and k.expires_at>now() returning k.owner_id into v_owner;
 if v_owner is null then return false; end if;
 perform pg_advisory_xact_lock(hashtext('mcp-oauth-grant:'||v_owner::text));
 delete from mcp_oauth_grants where owner_id=v_owner and expires_at<=now();
 if (select count(*) from mcp_oauth_grants where owner_id=v_owner)>=10 then return false; end if;
 select label into v_label from mcp_oauth_clients where id=p_client;
 insert into mcp_oauth_grants(owner_id,client_id,label,resource,access_hash,refresh_hash)
 values(v_owner,p_client,v_label,p_resource,p_access,p_refresh);
 return true;
end $$;

create function public.refresh_mcp_oauth_grant(p_client uuid,p_hash text,p_resource text,p_access text,p_refresh text)
returns boolean language plpgsql security invoker set search_path=public as $$
declare changed uuid;
begin
 -- Rotate both secrets atomically; never extend the original 30-day grant.
 update mcp_oauth_grants g set access_hash=p_access,refresh_hash=p_refresh,access_expires_at=least(now()+interval '1 hour',g.expires_at)
 where g.client_id=p_client and g.refresh_hash=p_hash and g.resource=p_resource and g.expires_at>now()
 returning g.id into changed;
 return changed is not null;
end $$;

create function public.consume_mcp_oauth_token(p_hash text,p_resource text)
returns table(owner_id uuid,limited boolean) language plpgsql security invoker set search_path=public as $$
declare v_owner uuid;
begin
 select g.owner_id into v_owner from mcp_oauth_grants g where g.access_hash=p_hash and g.resource=p_resource
 and g.access_expires_at>now() and g.expires_at>now();
 if v_owner is null then return; end if;
 if not reserve_budget('mcp_read:'||v_owner::text,1,200) or not reserve_budget('mcp_read_global',1,1000) then
 return query select v_owner,true; return; end if;
 return query select v_owner,false;
end $$;
create function public.revoke_mcp_oauth_grant(p_client uuid,p_hash text)
returns void language sql security invoker set search_path=public as $$
 delete from mcp_oauth_grants where client_id=p_client and (access_hash=p_hash or refresh_hash=p_hash);
$$;
do $$ declare sig text; begin
 foreach sig in array array['register_mcp_oauth_client(text,text[],text,text)','issue_mcp_oauth_code(uuid,uuid,text,text,text,text)','exchange_mcp_oauth_code(uuid,text,text,text,text,text,text)','refresh_mcp_oauth_grant(uuid,text,text,text,text)','consume_mcp_oauth_token(text,text)','revoke_mcp_oauth_grant(uuid,text)'] loop
 execute 'revoke all on function public.'||sig||' from public,anon,authenticated';
 execute 'grant execute on function public.'||sig||' to service_role';
 end loop;
end $$;
commit;
