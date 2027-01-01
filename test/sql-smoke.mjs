import {PGlite} from "@electric-sql/pglite";
import fs from "node:fs/promises";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const root=fileURLToPath(new URL("..",import.meta.url)),db=new PGlite();
await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint)");
for(const file of ["001_core.sql","002_analytics.sql","003_mcp_keys.sql","004_mcp_oauth.sql","005_ai_workspace.sql","006_seo_intelligence.sql","007_content_pipeline.sql","008_github_integration.sql","009_sync_fencing.sql","010_overview_m01.sql"]){
 const sql=await fs.readFile(root+"/supabase/migrations/"+file,"utf8");
 // gen_random_uuid is built into Postgres; managed Supabase provides pgcrypto.
 await db.exec(sql.replace("create extension if not exists pgcrypto;",""));
 console.log("migration applied:",file);
}
const owner="11111111-1111-1111-1111-111111111111",other="22222222-2222-2222-2222-222222222222",channel="33333333-3333-3333-3333-333333333333",foreign="44444444-4444-4444-4444-444444444444",project="55555555-5555-5555-5555-555555555555";
await db.exec(`insert into auth.users values ('${owner}'),('${other}');insert into projects(id,owner_id,name) values('${project}','${owner}','Project');
insert into channels(id,owner_id,platform,external_id,title,project_id,status) values ('${channel}','${owner}','youtube','yt','Owned','${project}','connected'),('${foreign}','${other}','youtube','other','Other',null,'connected');
insert into metrics(channel_id,entity,entity_id,date,metric,value,kind,source,unit)
select '${channel}','channel','yt','2026-12-01'::date + (i%29), 'metric_'||i,i,'daily','manual.csv','count' from generate_series(1,300)i;
insert into metrics(channel_id,entity,entity_id,date,metric,value,kind,source,unit)
select '${channel}','channel','yt','2026-12-01'::date + i,'views',i,'daily','youtube.analytics','count' from generate_series(0,28)i;
insert into metrics(channel_id,entity,entity_id,date,metric,value,kind,source,unit)
values ('${foreign}','channel','other','2026-12-04','views',999,'daily','youtube.analytics','count'),('${channel}','channel','yt','2026-12-29','views',0,'snapshot','youtube.data','count');
insert into contents(channel_id,external_id,title,published_at) select '${channel}',i::text,'Video '||i,'2026-12-15T00:00:00Z' from generate_series(1,300)i;
insert into contents(channel_id,external_id,title,published_at) values ('${foreign}','x','Foreign video','2026-12-15T00:00:00Z');`);
const call=async(sql,params)=>(await db.query(sql,params)).rows[0].r;
const args=[owner,'2026-12-01','2026-12-29','youtube',project,channel];
const summary=await call("select report_overview($1,$2,$3,'views',$4,$5,$6) r",args);
assert.equal(summary.series.length,29);assert.equal(summary.snapshots[0].value,0);assert.equal(summary.contentCount,300);assert.ok(summary.series.every(x=>x.channel_id===channel));
const snap=await call("select report_overview($1,$2,$3,'views',$4,$5,$6,null,'snapshot') r",args);
assert.equal(snap.series.length,1);assert.equal(snap.series[0].value,0);
const page0=await call("select report_rows($1,'metrics',$2,$3,$4,$5,$6,0) r",args),page1=await call("select report_rows($1,'metrics',$2,$3,$4,$5,$6,1) r",args);
assert.equal(page0.items.length,250);assert.equal(page0.hasMore,true);assert.equal(page1.items.length,80);assert.equal(page1.hasMore,false);assert.ok(page0.items.every(x=>x.channel_id===channel));
const c=await call("select report_rows($1,'contents',$2,$3,$4,$5,$6,1) r",args);assert.equal(c.items.length,50);assert.equal(c.hasMore,false);
const noAccess=await call("select report_overview($1,$2,$3,'views',$4,$5,$6) r",[owner,'2026-12-01','2026-12-29','youtube',null,foreign]);assert.equal(noAccess.series.length,0);assert.equal(noAccess.contentCount,0);
// M01: correct source, true zero, missing days, snapshot cohort and tenant boundary.
await db.exec(`insert into metrics(channel_id,entity,entity_id,date,metric,value,kind,source,unit) values
 ('${channel}','channel','yt','2026-11-28','views',100,'daily','youtube.analytics','count'),
 ('${channel}','channel','yt','2026-12-01','views',99999,'daily','manual.csv','count'),
 ('${channel}','channel','yt','2026-12-29','followers',0,'snapshot','youtube.data','count'),
 ('${channel}','content','1','2026-12-29','views',0,'snapshot','youtube.data','count'),
 ('${channel}','content','2','2026-12-29','views',5,'snapshot','youtube.data','count'),
 ('${channel}','content','3','2026-12-28','views',1000,'snapshot','youtube.data','count');`);
const m01=await call("select report_overview_m01($1,$2,$3,$4,$5,$6,0) r",args);
assert.equal(m01.total,1);assert.equal(m01.connected,1);assert.equal(m01.published,300);assert.deepEqual(m01.platforms,{youtube:{total:1,connected:1}});assert.equal(m01.alerts.length,1);assert.deepEqual(m01.recentJobs,[]);
assert.equal(m01.items[0].series.find(x=>x.metric==="views"&&x.kind==="daily").source,"youtube.analytics");
assert.ok(m01.items[0].series.find(x=>x.metric==="views"&&x.kind==="daily").points.some(([d,v])=>d==="2026-12-01"&&v===0));
assert.deepEqual(m01.items[0].series.find(x=>x.metric==="followers").points,[["2026-12-29",0]]);
assert.equal(m01.items[0].top.observed,2);assert.deepEqual(m01.items[0].top.items.map(v=>v.value),[5,0]);
assert.ok(!("token_cipher" in m01.items[0]));
assert.equal((await call("select report_overview_m01($1,$2,$3,null,null,$4,0) r",[owner,"2026-12-01","2026-12-29",foreign])).total,0);
assert.equal((await call("select report_overview_m01($1,$2,$3,$4,$5,$6,1) r",args)).items.length,0);
await assert.rejects(db.query("select report_overview_m01($1,$2,$3,null,null,null,-1)",[owner,"2026-12-01","2026-12-29"]));
await db.exec(`delete from metrics where channel_id='${channel}' and ((source='manual.csv' and metric='views') or (entity='content' and metric='views') or metric='followers' or date='2026-11-28');`);
await db.exec(`insert into sync_jobs(channel_id,status,cursor) values('${channel}','partial','resume-here');`);
const resume=await call("select resume_sync($1) r",[channel]);assert.ok(resume);const resumed=(await db.query("select cursor,status from sync_jobs where id=$1",[resume])).rows[0];assert.equal(resumed.cursor,"resume-here");assert.equal(resumed.status,"queued");
// Fencing: stale attempts and changed cipher cannot write catalog, metrics or tokens.
await db.query("update channels set token_cipher='current' where id=$1",[channel]);
await db.query("select * from claim_sync($1)",[resume]);
const commitStep=(attempt,cipher,step,payload)=>call("select commit_sync_step($1,$2,$3,$4,$5,$6) r",[resume,attempt,channel,cipher,step,JSON.stringify(payload)]);
const pagePayload={status:"done",pages_completed:1,available_at:new Date().toISOString(),warnings:[],contents:[{external_id:"fence-video",title:"Fenced"}],metrics:[{entity:"content",entity_id:"fence-video",date:"2026-12-30",metric:"views",value:0,kind:"snapshot",source:"youtube.data",unit:"count"}]};
assert.equal(await commitStep(0,"current","page",pagePayload),false);
assert.equal(await call("select count(*)::integer r from contents where external_id='fence-video'",[]),0);
assert.equal(await commitStep(1,"current","token",{token_cipher:"refreshed",token_expires_at:null}),true);
assert.equal(await commitStep(1,"refreshed","page",pagePayload),true);
assert.equal(await call("select count(*)::integer r from contents where external_id='fence-video'",[]),1);
assert.equal(await call("select value r from metrics where entity_id='fence-video'",[]),0);
assert.equal(await commitStep(1,"refreshed","page",pagePayload),false);
const stale=await call("select enqueue_sync($1) r",[channel]);await db.query("select * from claim_sync($1)",[stale]);await db.query("update channels set token_cipher='reconnected' where id=$1",[channel]);
assert.equal(await call("select commit_sync_step($1,1,$2,'refreshed','token',$3) r",[stale,channel,JSON.stringify({token_cipher:"stale"})]),false);
assert.equal(await call("select token_cipher r from channels where id=$1",[channel]),"reconnected");
assert.equal(await call("select status r from sync_jobs where id=$1",[stale]),"failed");
await db.exec("delete from metrics where entity_id='fence-video';delete from contents where external_id='fence-video'");
// OAuth MCP: one-time code, wrong PKCE cannot consume, scope/resource and client binding, rotation, revocation.
const mcpResource="https://manager.example.com/api/mcp",redirect="http://localhost:8934/callback";
const oauthClient=await call("select register_mcp_oauth_client($1,$2,$3,$4) r",["Claude",[redirect],"none",null]);
const code="a".repeat(64),access="b".repeat(64),refresh="c".repeat(64),nextAccess="d".repeat(64),nextRefresh="e".repeat(64);
assert.equal(await call("select issue_mcp_oauth_code($1,$2,$3,$4,$5,$6) r",[owner,oauthClient,code,redirect,"challenge",mcpResource]),true);
const exchange=(challenge)=>call("select exchange_mcp_oauth_code($1,$2,$3,$4,$5,$6,$7) r",[oauthClient,code,redirect,challenge,mcpResource,access,refresh]);
assert.equal(await exchange("wrong"),false);
assert.equal(await exchange("challenge"),true);
assert.equal(await exchange("challenge"),false);
const consume=async(hash,resource)=>(await db.query("select * from consume_mcp_oauth_token($1,$2)",[hash,resource])).rows;
assert.deepEqual(await consume(access,"https://other.example.com/mcp"),[]);
assert.equal((await consume(access,mcpResource))[0].owner_id,owner);
const rotate=()=>call("select refresh_mcp_oauth_grant($1,$2,$3,$4,$5) r",[oauthClient,refresh,mcpResource,nextAccess,nextRefresh]);
assert.equal(await rotate(),true);assert.equal(await rotate(),false);
assert.deepEqual(await consume(access,mcpResource),[]);
assert.equal((await consume(nextAccess,mcpResource))[0].owner_id,owner);
await db.query("select revoke_mcp_oauth_grant($1,$2)",[oauthClient,nextRefresh]);
assert.deepEqual(await consume(nextAccess,mcpResource),[]);
const insight=await call("select assistant_channel_insights($1,$2,$3,null,null,null,null,0) r",[owner,"2026-12-01","2026-12-29"]);
assert.equal(insight.items.length,1);assert.equal(insight.items[0].id,channel);assert.equal(insight.items[0].content_count,300);assert.ok(insight.items[0].observations.some(x=>x.source==="youtube.data"&&x.value===0));
const filtered=await call("select assistant_channel_insights($1,$2,$3,null,null,$4,null,0) r",[owner,"2026-12-01","2026-12-29",foreign]);assert.equal(filtered.items.length,0);
await assert.rejects(db.query("insert into assistant_entries(owner_id,channel_id,kind,title,scheduled_on) values ($1,$2,'calendar','foreign',current_date)",[owner,foreign]));
await db.query("insert into assistant_entries(owner_id,channel_id,kind,title,scheduled_on) values ($1,$2,'calendar','Plan',current_date)",[owner,channel]);
await db.query("insert into assistant_entries(owner_id,kind,title,created_at) values ($1,'report','Old',now()-interval '31 days'),($1,'report','New',now())",[owner]);
// prune later after quality checks; keep historical test fixture independent of CI date.


// SEO intelligence: count entire catalog, source snapshots, true zeros and no foreign data.
await db.exec(`insert into contents(channel_id,external_id,title) values ('${channel}','undated','Missing date');
insert into metrics(channel_id,entity,entity_id,date,metric,value,kind,source,unit) values
 ('${channel}','channel','yt','2026-12-29','content_count',4,'snapshot','youtube.data','count'),
 ('${channel}','content','1','2026-12-29','views',0,'snapshot','youtube.data','count'),
 ('${channel}','content','2','2026-12-29','views',5,'snapshot','youtube.data','count');`);
const qual=await call("select assistant_quality($1,$2,$3,$4) r",[owner,channel,"2026-12-01","2026-12-29"]);
assert.equal(qual.catalog.stored_count,301);assert.equal(qual.catalog.undated_count,1);assert.equal(qual.catalog.period_count,300);
assert.equal(qual.counts[0].value,4);assert.equal(qual.video_views[0].observed,2);assert.equal(qual.video_views[0].zero_count,1);
assert.ok(qual.coverage.some(x=>x.metric==="views"&&x.entity==="channel"&&x.kind==="daily"&&x.days===29));
assert.equal(await call("select assistant_quality($1,$2,$3,$4) r",[owner,foreign,"2026-12-01","2026-12-29"]),null);
await assert.rejects(db.query("insert into assistant_entries(owner_id,kind,title) values ($1,'keyword','missing channel')",[owner]));
await db.query("insert into assistant_entries(owner_id,channel_id,kind,title) values ($1,$2,'keyword','Topic')",[owner,channel]);
await db.query("insert into assistant_entries(owner_id,channel_id,kind,title,note,entity_id,metric,metric_kind,metric_source,before_on,after_on) values ($1,$2,'experiment','Title test','A vs B','1','views','daily','youtube.analytics','2026-12-21','2026-12-27')",[owner,channel]);
await db.query("select prune_expired()");
assert.equal((await db.query("select count(*)::int n from assistant_entries where owner_id=$1",[owner])).rows[0].n,4);
await db.exec("set role authenticated");
await assert.rejects(db.query("select * from mcp_oauth_grants"));
await assert.rejects(db.query("select * from consume_mcp_oauth_token($1,$2)",[access,mcpResource]));

await assert.rejects(db.query("select report_overview($1,$2,$3,'views',$4,$5,$6)",args));await assert.rejects(db.query("select report_overview_m01($1,$2,$3,$4,$5,$6,0)",args));await assert.rejects(db.query("select * from research_items"));
await assert.rejects(db.query("select * from assistant_entries"));
await assert.rejects(db.query("select assistant_channel_insights($1,$2,$3,null,null,null,null,0)",[owner,"2026-12-01","2026-12-29"]));
await assert.rejects(db.query("select assistant_quality($1,$2,$3,$4)",[owner,channel,"2026-12-01","2026-12-29"]));
console.log("SQL regression: paging, count, snapshot zero, owner isolation, resume cursor and RPC grants passed");
await db.exec("reset role");
// Content Pipeline: DB-level ownership, exact revision, runner-only scope and immutable approval.
const sourceId=await call("insert into content_sources(owner_id,channel_id,repository,branch,mode) values($1,$2,'huybq002/yt-len-story','main','public') returning id r",[owner,channel]);
await assert.rejects(db.query("insert into content_sources(owner_id,channel_id,repository,branch,mode) values($1,$2,'other/repo','main','runner')",[owner,foreign]));
const taskId=await call("insert into production_tasks(owner_id,source_id,title) values($1,$2,'Video') returning id r",[owner,sourceId]);
await assert.rejects(db.query("insert into production_tasks(owner_id,source_id,title) values($1,$2,'Foreign')",[other,sourceId]));
const trans=(who,revision,action,actor,sid,pkg=null,feedback="")=>call("select production_transition($1,$2,$3,$4,$5,$6,$7,$8) r",[who,taskId,revision,action,actor,sid,pkg,feedback]);
const productionPackage={video_sha256:"f".repeat(64),title:"Video"};
assert.equal(await trans(other,1,"submit","runner",sourceId,productionPackage),null);
assert.equal(await trans(owner,1,"submit","runner",foreign,productionPackage),null);
assert.equal((await trans(owner,1,"start","runner",sourceId)).status,"producing");
assert.equal(await trans(owner,1,"submit","runner",sourceId,productionPackage),null);
assert.equal((await trans(owner,2,"submit","runner",sourceId,productionPackage)).status,"review");
assert.equal(await trans(owner,3,"approve","runner",sourceId),null);
const approved=await trans(owner,3,"approve","human",null);
assert.equal(approved.status,"approved");assert.equal(approved.revision,4);
assert.equal(await trans(owner,4,"submit","runner",sourceId,productionPackage),null);
assert.deepEqual(await call("select snapshot r from production_events where task_id=$1 and action='approve'",[taskId]),productionPackage);
assert.equal((await trans(owner,4,"changes","human",null,null,"Fix caption")).status,"changes_requested");
assert.equal((await trans(owner,5,"submit","runner",sourceId,productionPackage)).status,"review");
const pkey="1".repeat(64);
assert.equal((await db.query("select * from issue_production_key($1,$2,$3,'runner')",[other,sourceId,pkey])).rows.length,0);
assert.equal((await db.query("select * from issue_production_key($1,$2,$3,'runner')",[owner,sourceId,pkey])).rows.length,1);
assert.equal((await db.query("select * from consume_production_key($1)",[pkey])).rows[0].source_id,sourceId);
await db.query("delete from mcp_keys where token_hash=$1",[pkey]);
assert.equal((await db.query("select * from consume_production_key($1)",[pkey])).rows.length,0);
await db.exec("set role authenticated");
await assert.rejects(db.query("select * from production_tasks"));
await assert.rejects(db.query("select * from production_key_sources"));
await db.exec("reset role");
console.log("Production pipeline SQL regression passed");
// GitHub ownership/one-time state, disabled links preserve task data.
await db.query("insert into github_connect_states values ('state',$1,now()+interval '5 minutes')",[owner]);
assert.equal(await call("select consume_github_connect($1,'state') r",[other]),false);
assert.equal(await call("select consume_github_connect($1,'state') r",[owner]),true);
assert.equal(await call("select consume_github_connect($1,'state') r",[owner]),false);
const accountId=(await db.query("insert into github_installations(owner_id,installation_id,account_login,account_type) values ($1,'123','test','User') returning id",[owner])).rows[0].id;
await assert.rejects(db.query("insert into content_sources(owner_id,channel_id,repository,branch,mode,github_installation_id) values ($1,$2,'test/x','main','github',$3)",[other,foreign,accountId]));
const githubSource=(await db.query("insert into content_sources(owner_id,channel_id,repository,branch,mode,github_installation_id) values ($1,$2,'test/x','main','github',$3) returning id",[owner,channel,accountId])).rows[0].id;
await db.query("insert into production_tasks(owner_id,source_id,title) values ($1,$2,'Preserve')",[owner,githubSource]);
await db.query("update github_installations set disabled_at=now() where id=$1",[accountId]);
assert.equal((await db.query("select count(*)::int n from production_tasks where source_id=$1",[githubSource])).rows[0].n,1);
await db.exec("set role authenticated");
await assert.rejects(db.query("select * from github_installations"));
await db.exec("reset role");
console.log("GitHub migration ownership/state/retention smoke passed");

// Scheduler continuation and expired leases must remain bounded; service role only.
await db.query("update channels set next_sync_at=now()-interval '1 minute' where id=$1",[channel]);
await db.query("insert into sync_jobs(channel_id,status,cursor,created_at,finished_at) values($1,'partial','next-page',now()+interval '1 second',now())",[channel]);
const scheduled=(await db.query("select * from schedule_due(15)")).rows;
const continued=scheduled.find(j=>j.channel_id===channel);
assert.equal(continued.cursor,"next-page");
await db.query("update sync_jobs set status='running',started_at=now()-interval '21 minutes',failure_count=2,attempts=1 where id=$1",[continued.id]);
assert.equal(await call("select commit_sync_step($1,1,$2,'reconnected','token',$3) r",[continued.id,channel,JSON.stringify({token_cipher:"stale"})]),false);
await db.query("select * from schedule_due(15)");
assert.equal(await call("select status r from sync_jobs where id=$1",[continued.id]),"failed");
assert.equal(await call("select next_sync_at>now() r from channels where id=$1",[channel]),true);
assert.equal(await call("select count(*)::integer r from sync_jobs where channel_id=$1 and status in ('queued','running')",[channel]),0);
assert.equal(await call("select has_function_privilege('authenticated','public.commit_sync_step(uuid,integer,uuid,text,text,jsonb)','EXECUTE') r",[]),false);
assert.equal(await call("select has_function_privilege('service_role','public.commit_sync_step(uuid,integer,uuid,text,text,jsonb)','EXECUTE') r",[]),true);
console.log("Sync fencing, automatic cursor continuation, expired lease backoff and grants passed");

await db.close();
