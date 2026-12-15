import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
export const path=p=>new URL(p,import.meta.url), read=p=>readFileSync(path(p),'utf8');
export const json=p=>JSON.parse(read(p)),save=(p,x)=>writeFileSync(path(p),typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x,null,2)+'\n');
export const hash=x=>createHash('sha256').update(x).digest('hex');
export const html=read('../../index.html'),code=html.split('<script>')[1].split('const $=id=>')[0];
export const app=new Function(code+`;return {items,goalProfiles,capabilityProfiles,englishWish,japaneseSearchText,englishWords,englishTerms,
  fold,wishContext,requestedCapability,specificRequest,englishRequest,mediumContext,unsupportedGoal,exceedsJapaneseLimits,exceedsEnglishLimits,
  goalWords,semanticWorker,impliedSettings,index:createIndex(items),recommendation}`)();
export const {items,goalProfiles,capabilityProfiles:profiles}=app, ids=new Map(items.map((x,i)=>[x.id,i]));
assert.deepEqual(profiles,json('../../data/capabilities.json'));
export function probes(lang){
 return read('probes.tsv').trim().split('\n').flatMap((line,i)=>{
   const [id,...pairs]=line.split('\t');
   assert(ids.has(id)&&pairs.length===4);
   return ['positive','negative'].map((kind,k)=>({wish:pairs[(lang==='en'?2:0)+k],lang,kind,target:id,id:'pair-'+(i+1)+'-'+kind}));
 });
}
export function descriptions(lang){
 return goalProfiles.map(([id,en,,ja],i)=>{
   assert.equal(id,items[i].id);
   return lang==='en'?en:ja;
 });
}
export function table(name,inputs,dim){
 const meta=json(name+'.meta'),b=readFileSync(path(name+'.f32'));
 assert.equal(meta.source,hash(JSON.stringify(inputs)));
 assert.equal(meta.release,hash(html));assert.equal(meta.hash,hash(b));assert.equal(b.length,inputs.length*dim*4);
 return new Float32Array(b.buffer,b.byteOffset,b.length/4);
}
