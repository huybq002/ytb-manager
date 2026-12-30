import type { Metric } from "./model";
export type Paged<T>={items:T[];hasMore:boolean};
export type Overview={series:Metric[];snapshots:Metric[];seriesTotal:number;seriesShown:number;snapshotsTruncated:boolean;contentCount:number};
export const emptyOverview:Overview={series:[],snapshots:[],seriesTotal:0,seriesShown:0,snapshotsTruncated:false,contentCount:0};
export const csvCell=(value:unknown)=>{
 let text=String(value??"");
 // Treat user-supplied text as literal even when opened in spreadsheet software.
 if(typeof value==="string"&&/^\s*[=+@-]|^[\t\r\n]/.test(text))text="'"+text;
 return '"'+text.replace(/"/g,'""')+'"';
};
export function reportQuery(filters:Record<string,string|number|undefined>){
 return new URLSearchParams(Object.entries(filters).filter(([,v])=>v!==undefined&&v!==""&&v!=="all").map(([k,v])=>[k,String(v)])).toString();
}
export function daysFrom(to:string,n:number){return new Date(Date.parse(to)-(n-1)*86400000).toISOString().slice(0,10);}
export function researchSearch(platform:string,q:string){
 const term=encodeURIComponent(q.trim());
 return platform==="youtube"?"https://www.youtube.com/results?search_query="+term:platform==="tiktok"?"https://www.tiktok.com/search?q="+term:"https://www.facebook.com/search/top?q="+term;
}
