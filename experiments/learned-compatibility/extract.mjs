import assert from 'node:assert/strict';
import {createGzip} from 'node:zlib';
import {createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {app,path,hash,html,read} from './common.mjs';
import {inputs} from './inputs.mjs';
import {extractor,names} from './features.mjs';
const [lang,part,total]=process.argv.slice(2);
const {split}=inputs(lang),extract=extractor(lang);
const held=split('holdout'),test=[...held,...split('confirm'),...split('archive'),...split('probe')];
const reserved=new Set(test.map(({q})=>q.wish.normalize('NFKC').replace(/[\p{P}\s]/gu,'').toLowerCase()));
const families=new Set(held.map(({q})=>q.family));
const dev=split('dev').filter(({q})=>q.group!=='compound'&&!reserved.has(q.wish.normalize('NFKC').replace(/[\p{P}\s]/gu,'').toLowerCase()));
assert(!dev.some(({q})=>families.has(q.family)));
const source=hash(html+read('features.mjs')+read('inputs.mjs')+read('common.mjs')+read('probes.tsv'));
async function* generate(){
 yield JSON.stringify({source,lang,part,total,dev:dev.length})+'\n';
 let n=0;
 for(const [j,{q,signals}] of [...dev,...test].entries()){
   if(j%total!==+part)continue;
   assert.equal(app.englishWish(q.wish),lang==='en',q.wish);
   const s=signals(),train=q.split==='dev'&&parseInt(hash(q.family).slice(0,8),16)%5!==0;
   const row={q,train};
   for(const mode of ['low','medium']){
     const r=extract(q,s,mode,train);
     assert(r.pool.every(c=>c.x.length===names(mode).length&&c.x.every(Number.isFinite)));
     row[mode]=r;
   }
   yield JSON.stringify(row)+'\n';
   if(++n%500===0)console.log(lang,part,n);
 }
 console.log(lang,part,'done',n);
}
await pipeline(generate(),createGzip({level:2}),createWriteStream(path(lang+'-'+part+'.gz')));
