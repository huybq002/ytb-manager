import type { Channel,Content,Cost,Metric,Project,Job,Asset,Usage } from "./model";
const ago=(n:number)=>new Date(Date.now()-n*86400000).toISOString();
export function previewData(){
 const projects:Project[]=[{id:"p1",name:"Giải trí & kể chuyện"},{id:"p2",name:"Giáo dục quốc tế"}];
 const channels:Channel[]=[
  {id:"c1",title:"Chuyện Đêm Khuya",platform:"youtube",external_id:"DEMO-YT-01",project_id:"p1",status:"connected",last_synced_at:ago(.06)},
  {id:"c2",title:"Anime Motion",platform:"tiktok",external_id:"DEMO-TT-01",project_id:"p1",status:"connected",last_synced_at:ago(.12)},
  {id:"c3",title:"Le Petit Savoir",platform:"facebook",external_id:"DEMO-FB-01",project_id:"p2",status:"connected",last_synced_at:ago(.18)},
  {id:"c4",title:"English Everyday",platform:"youtube",external_id:"DEMO-YT-02",project_id:"p2",status:"reauth_required",last_synced_at:ago(3),last_error:"Cần cấp lại quyền OAuth"},
 ];
 const metrics:Metric[]=[];
 const sources=["youtube.analytics","manual.csv","manual.csv","youtube.analytics"];
 function add(c:Channel,metric:string,value:number,kind:string,day:number,source:string,unit="count",currency=""){metrics.push({channel_id:c.id,entity:"channel",entity_id:c.external_id,date:ago(day).slice(0,10),metric,value,kind,source,unit,dimension:"",currency});}
 channels.forEach((c,i)=>{
  const snapshot=[986420,752130,418600,236840][i];
  add(c,"views",snapshot,"snapshot",0,"preview.snapshot");add(c,"followers",[48200,36100,18400,12500][i],"snapshot",0,"preview.snapshot");
  for(let d=0;d<90;d++){const x=89-d;const value=Math.max(1000,Math.round((4000+(i===0?7500:0)+x*(i===3?40:85)+Math.sin(x*.69+i*1.8)*1900+Math.cos(x*1.37+i)*800)/(1+i*.35)));add(c,"views",value,"daily",d,sources[i]);if(i===0){add(c,"watch_minutes",Math.round(value*3.6),"daily",d,sources[i],"minutes");add(c,"estimated_revenue",Math.round(value*.0016*100)/100,"daily",d,sources[i],"currency","USD");}}
 });
 // Demonstration-only window values; never mixed with live accounts.
 const demoWindow=ago(1).slice(0,10),demoStart=ago(30).slice(0,10);
 for(const [metric,dimension,value,unit] of [
  ["views","deviceType:MOBILE",850,"count"],["views","deviceType:TV",720,"count"],["views","deviceType:DESKTOP",450,"count"],
  ["views","insightTrafficSourceType:RELATED_VIDEO",1200,"count"],["views","insightTrafficSourceType:YT_SEARCH",650,"count"],["views","insightTrafficSourceType:EXT_URL",170,"count"],
  ["views","country:VN",1750,"count"],["views","country:US",270,"count"],
  ["viewer_percent","ageGroup:age25-34|gender:female",34,"percent"],["viewer_percent","ageGroup:age25-34|gender:male",41,"percent"],["viewer_percent","ageGroup:age35-44|gender:male",25,"percent"],
 ] as const)metrics.push({channel_id:channels[0].id,entity:"channel",entity_id:channels[0].external_id,date:demoWindow,metric,value,kind:"window",source:"youtube.analytics",unit,dimension:dimension+"|window_start:"+demoStart,currency:""});
 const contents:Content[]=[
  {id:"v1",channel_id:"c1",external_id:"DEMO-001",title:"Bí ẩn căn nhà bên bờ sông",published_at:ago(1),duration_seconds:720},
  {id:"v2",channel_id:"c2",external_id:"DEMO-002",title:"Thử nghiệm chuyển động nhân vật",published_at:ago(2),duration_seconds:45},
  {id:"v3",channel_id:"c3",external_id:"DEMO-003",title:"Pourquoi les étoiles brillent ?",published_at:ago(3),duration_seconds:60},
  {id:"v4",channel_id:"c4",external_id:"DEMO-004",title:"Learn 10 everyday phrases",published_at:ago(4),duration_seconds:120},
  {id:"v5",channel_id:"c1",external_id:"DEMO-005",title:"Chuyện kể lúc nửa đêm",published_at:ago(5),duration_seconds:960},
  {id:"v6",channel_id:"c2",external_id:"DEMO-006",title:"Animation challenge",published_at:ago(6),duration_seconds:30},
 ];
 // Video comparison fixture only; never sent to a live account.
 for(const [video,views,likes] of [[contents[0],12000,420],[contents[4],8500,0]] as const){for(const [metric,value] of [["views",views],["likes",likes]] as const)metrics.push({channel_id:video.channel_id,entity:"content",entity_id:video.external_id,date:ago(0).slice(0,10),metric,value,kind:"snapshot",source:"preview.snapshot",unit:"count",dimension:"",currency:""});}
 const jobs:Job[]=[{id:"j1",channel_id:"c1",status:"done",created_at:ago(.06)},{id:"j2",channel_id:"c2",status:"running",created_at:ago(.08)},{id:"j3",channel_id:"c3",status:"queued",created_at:ago(.1)},{id:"j4",channel_id:"c4",status:"failed",error:"Cần kết nối lại OAuth",created_at:ago(1)}];
 const media:Asset[]=[{id:"a1",name:"thumbnail-horror.webp",provider:"imagekit",size_bytes:214000,status:"ready",mime_type:"image/webp"},{id:"a2",name:"channel-banner.png",provider:"imagekit",size_bytes:450000,status:"ready",mime_type:"image/png"},{id:"a3",name:"report.csv",provider:"supabase",size_bytes:120000,status:"ready",mime_type:"text/csv"}];
 const costs:Cost[]=[{id:"cost1",date:ago(2).slice(0,10),amount:150000,currency:"VND",note:"Chi phí sản xuất mẫu",channel_id:"c1"}];
 const usage:Usage={database_bytes:125000000,media:{imagekit:664000000,r2:0,supabase:125000000},operations:{queue:420,youtube_data:276},r2_enabled:false};
 return {projects,channels,metrics,contents,jobs,media,costs,usage};
}
