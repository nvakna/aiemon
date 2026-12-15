import {test} from 'node:test';
import assert from 'node:assert/strict';
import {json,app,items,profiles,hash,html} from './common.mjs';
import {load} from './data.mjs';
import {protectedChoice,hasContext} from './cautious.mjs';
import {extractor} from './features.mjs';
import {inputs} from './inputs.mjs';
const results=json('results.json');
test('The replay uses the release and preserves indexed Japanese requests',()=>{
 assert.equal(results.release,hash(html));
 for(const x of items)for(const wish of x.examples)assert(hasContext(wish),wish);
});
for(const lang of ['ja','en']){
 const rows=load(lang),models=json(lang+'-models.json');
 test(lang+' held out families, extra negatives, policy and metric totals',()=>{
   const train=new Set(rows.filter(r=>r.train).map(r=>r.q.family));
   assert.equal(train.size,558);
   for(const {q,train:fit,low,medium} of rows){
     if(!fit&&q.family)assert(!train.has(q.family));
     for(const r of [low,medium])if(r.pool.length>r.eligible){
       assert(fit);const rival=r.pool.at(-1).id;
       assert(!q.accept.includes(rival));
       const a=profiles[q.family],b=profiles[rival];
       assert(a.actions.some(x=>b.actions.includes(x))&&!a.environments.some(x=>b.environments.includes(x)));
     }
   }
   for(const mode of ['low','medium']){
     let correct=0;
     for(const {q,[mode]:r} of rows){
       if(q.split==='dev'||['compound','probe'].includes(q.group))continue;
       const a=protectedChoice(q.wish,r,mode,models[mode].coverage);
       if(!r.answer)assert.equal(a.answer,null);
       if(a.answer!==r.answer&&a.answer)assert(r.pool.slice(0,r.eligible).some(c=>c.id===a.answer));
       correct+=q.accept.length?+(q.accept.includes(a.answer)&&q.limit===a.partial):+!a.answer;
     }
     assert.equal(correct,results.stats[mode].coverageProtected['regression-'+lang].after);
   }
 });
 test(lang+' the short model needs no capability index at inference',()=>{
   const extract=extractor(lang);
   for(const {q,signals} of inputs(lang).split('probe')){
     const {dense}=signals();
     for(const mode of ['low','medium']){
       const r=extract(q,mode==='low'?null:{dense},mode,false);
       const a=protectedChoice(q.wish,r,mode,models[mode].coverage);
       const stored=rows.find(x=>x.q.id===q.id&&x.q.group==='probe')[mode];
       assert.deepEqual(a,protectedChoice(q.wish,stored,mode,models[mode].coverage));
       if(lang==='ja'&&/^pair-[12]-/.test(q.id)){
         if(q.kind==='positive')assert.equal(a.shown,q.target);
         else assert.equal(a.answer,null);
       }
     }
   }
 });
}
