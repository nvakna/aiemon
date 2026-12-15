import assert from 'node:assert/strict';
import {app,items,read,json,hash,table,save,probes} from './common.mjs';
import {examples} from '../../scripts/preference-data.mjs';
import {load} from './data.mjs';
import {inputs} from './inputs.mjs';
import {extractor} from './features.mjs';
import {decide} from './model.mjs';
import {cautious,protectedChoice} from './cautious.mjs';
import {width} from '../implied-wishes/common.mjs';
const arms=mode=>{
 const variants=['guard','coverage',...(mode==='medium'?['full']:[]),'swaps'];
 return ['release',...variants,...variants.map(v=>v+'Protected')];
};
export function checks(lang){
 const pairs=read('challenge.tsv').trimEnd().split('\n').flatMap((s,i)=>{
   const [target,...words]=s.split('\t');
   assert.equal(words.length,4);assert(items.some(x=>x.id===target));
   return ['positive','negative'].map((kind,k)=>({wish:words[(lang==='en'?2:0)+k],target,lang,kind,pair:i,split:'challenge'}));
 });
 return [...pairs,...examples(lang,items).map(r=>({...r,source:r.split,split:'preferences',lang}))];
}
export function run(){
 const results={},audit=[];
 for(const lang of ['ja','en']){
   const seen=new Set(load(lang).map(r=>r.q.wish)),models=json(lang+'-models.json'),rows=checks(lang);
   const dim=width(lang),vectors=table(lang+'-checks',rows.map(r=>r.wish),dim);
   const {score}=inputs(lang),extract=extractor(lang);
   const pref=rows.filter(x=>x.split==='preferences');
   assert.deepEqual(pref.map(x=>x.wish),json('../preferences/'+lang+'.json').rows);
   for(const [i,q] of rows.entries()){
     if(q.split==='challenge')assert(!seen.has(q.wish));
     const s=score(vectors.subarray(i*dim,(i+1)*dim));
     for(const mode of ['low','medium']){
       const r=extract(q,s,mode,false);
       for(const arm of arms(mode)){
         const a=arm==='release'?decide(r):arm.endsWith('Protected')?
           protectedChoice(q.wish,r,mode,models[mode][arm.replace('Protected','')]):cautious(r,mode,models[mode][arm]);
         const ok=q.split==='challenge'?(q.kind==='positive'?a.shown===q.target:a.shown!==q.target):!!a.answer&&q.accept.includes(a.shown);
         const keys=q.split==='challenge'?[q.kind]:['preferences',q.source];
         for(const key of keys){
           const m=(results[mode]??={})[arm]??={};
           const c=m[key]??={n:0,correct:0,incompatible:0,declines:0};
           c.n++;c.correct+=ok;c.incompatible+=+!!q.reject?.includes(a.shown);c.declines+=!a.answer;
         }
         audit.push([mode,arm,lang,q.split,q.source||q.kind,q.wish,r.shown,a.shown,+ok,a.action]);
       }
     }
   }
 }
 save('validation.json',results);
 save('validation.tsv',[['mode','arm','lang','set','type','wish','before','after','ok','action'],...audit].map(r=>r.join('\t')).join('\n')+'\n');
 for(const [mode,v] of Object.entries(results))for(const [arm,r] of Object.entries(v))
   console.log(mode,arm,r.preferences,r.test,r.positive.correct,r.negative.correct);
}
if(process.argv[1]?.endsWith('/validate.mjs'))run();
