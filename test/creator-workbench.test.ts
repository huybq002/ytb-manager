import {test} from 'node:test';
import assert from 'node:assert/strict';
import {phrasePresent,keywordList,inspectDraft,titleReview,tagLength,validateChapters} from '../src/core/creator-workbench.ts';
import {compareVideoMetrics} from '../app/dashboard/video-compare-model.ts';
import type {Metric} from '../app/dashboard/model.ts';
test('editorial phrases match full Unicode words and deduplicate',()=>{
 assert.equal(phrasePresent('TRUYỆN MA Tây Bắc'.normalize('NFD'),'truyện ma'),true);
 assert.equal(phrasePresent('machine','ma'),false);
 assert.equal(phrasePresent('truyện khác ma','truyện ma'),false);
 assert.deepEqual(keywordList(' Ma, ma, Truyện\ntruyện'),['ma','truyện']);
 const result=inspectDraft('Truyện ma','Truyện ma Tây Bắc','truyện ma, tây bắc','truyện ma','tây bắc','youtube');
 assert.equal(result.checks.every(c=>c.ok),true);
 assert.deepEqual(result.keywords[1],{keyword:'tây bắc',title:false,description:true,tags:true});
});
test('metadata limits include UTF-8 bytes and quoted multiword tags',()=>{
 assert.equal(tagLength('ab, a b'),8);
 const r=inspectDraft('a'.repeat(101),'ế'.repeat(2000),'a'.repeat(501),'a','','youtube');
 assert.equal(r.checks.filter(c=>!c.ok).length,5);
 assert.equal(titleReview('a'.repeat(101),'a','youtube').fits,false);
 assert.equal(titleReview('','a','youtube').fits,false);
 assert.equal(titleReview('a'.repeat(70),'a','youtube').preview.length,66);
});
test('chapters require actual start, duration, ordering and minimum length',()=>{
 assert.deepEqual(validateChapters('0:00 Mở đầu\n0:30 Diễn biến\n1:00 Kết',70).output,'00:00 Mở đầu\n00:30 Diễn biến\n01:00 Kết');
 for(const [input,duration] of [['00:01 A\n00:20 B\n00:40 C',60],['00:00 A\n00:05 B\n00:40 C',60],['00:00 A\n00:40 B\n00:20 C',60],['00:00 A\n00:80 B\n01:40 C',120],['00:00 A\n00:20 B\n00:40 C',45],['00:00 A\n00:20 B\n00:40 C',null]] as const){assert.equal(validateChapters(input,duration).output,'');}
});
const m=(entity_id:string,value:number,overrides:Partial<Metric>={}):Metric=>({channel_id:'c',entity:'content',entity_id,date:'2026-12-31',metric:'views',value,kind:'snapshot',source:'youtube.data',unit:'count',dimension:'',currency:'',...overrides});
test('compare preserves zero and isolates date, scope, owner, source, units and dimension',()=>{
 const result=compareVideoMetrics([m('a',0),m('a',100,{date:'2026-12-30'}),m('a',200,{kind:'daily'}),m('a',300,{channel_id:'other'}),m('a',400,{dimension:'x'}),m('a',5,{metric:'likes'})],[m('b',42),m('b',9,{source:'manual.csv'}),m('b',7,{unit:'percent'})],'c',['a','b'],'2026-12-31','snapshot');
 assert.equal(result.length,4);
 const match=result.find(r=>r.metric==='views'&&r.source==='youtube.data'&&r.unit==='count')!;
 assert.equal(match.values[0]?.value,0);assert.equal(match.values[1]?.value,42);
 assert.equal(result.find(r=>r.metric==='likes')?.values[1],null);
 assert.equal(compareVideoMetrics([m('a',0)],[m('a',0)],'c',['a','a'],'2026-12-31','snapshot').length,0);
});
test('conflicting duplicate observations are never substituted or summed',()=>{
 const result=compareVideoMetrics([m('a',1),m('a',2),m('a',1)],[m('b',5),m('b',5)],'c',['a','b'],'2026-12-31','snapshot');
 assert.deepEqual(result[0].conflicts,[true,false]);assert.equal(result[0].values[0],null);assert.equal(result[0].values[1]?.value,5);
});
