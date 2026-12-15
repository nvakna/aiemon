// Use the same split order, saved query vectors and adaptive blend as catalog-capabilities.
import assert from 'node:assert/strict';
import {questions,get,width,documents,json as archived} from '../implied-wishes/common.mjs';
import {apply} from '../implied-wishes/mix.mjs';
import {category} from '../implied-wishes/reporting.mjs';
import {app,items,probes,json,table,descriptions,profiles} from './common.mjs';
export function inputs(lang){
 const en=lang==='en',dim=width(lang),choice=app.impliedSettings[lang],extra=json('../../data/extra-indexes.json');
 assert.deepEqual(choice,archived('build.txt').settings[lang]);
 const cap=table(lang+'-cap',descriptions(lang),dim);
 function docs(key){
   const head=get(lang+'-'+key,documents(lang,key));
   const tail=Buffer.from(extra[lang+'-'+key].data,'base64');
   const out=new Float32Array(head.length+tail.length/4);
   out.set(head);out.set(new Float32Array(tail.buffer,tail.byteOffset,tail.length/4),head.length);
   assert.equal(out.length,dim*items.length*(key==='nearest'?3:1));
   return out;
 }
 const main=docs('main'),wishes=en&&docs('wishes'),examples=docs(choice.method);
 // Translate action and environment labels into vectors using their members'
 // localized goal descriptions. No query labels or bilingual dictionaries.
 function peers(key){
   const map=new Map();
   for(const [i,{id}] of items.entries())for(const k of profiles[id][key]){
     if(!map.has(k))map.set(k,[]);
     map.get(k).push(i);
   }
   return items.map(({id},i)=>[...new Set(profiles[id][key].flatMap(k=>map.get(k)))].filter(j=>j!==i));
 }
 const action=peers('actions'),env=peers('environments');
 function score(v){
   function cosine(matrix,j){
     let s=0;
     for(let d=0,offset=j*dim;d<dim;d++)s+=matrix[offset+d]*v[d];
     return s;
   }
   const base=[],scenario=[],short=[];
   for(let i=0;i<items.length;i++){
     const x=cosine(main,i);
     base.push(en?.65*x+.35*cosine(wishes,i):x);
     scenario.push(en?cosine(examples,i):Math.max(cosine(examples,3*i),cosine(examples,3*i+1),cosine(examples,3*i+2)));
     short.push(cosine(cap,i));
   }
   const dense=apply({base,[choice.method]:scenario},choice);
   return {dense,short,action,env};
 }
 function split(name){
   const rows=name==='probe'?probes(lang):name==='archive'?Array.from({length:en?4:6},(_,i)=>
     json('../final-ranking/results/archive-'+lang+'-'+i+'.cases').out).flat().sort((a,b)=>a.i-b.i):questions(name,lang);
   const wishes=rows.map(x=>x.wish);
   const vectors=name==='probe'?table(lang+'-probe',wishes,dim):get(lang+'-'+name,wishes);
   assert.equal(vectors.length,rows.length*dim);
   return rows.map((r,i)=>{
     const {wish,id,accept,family,limit=null,kind,target}=r;
     const group=name==='archive'?r.group:name==='confirm'?'confirmation':name==='probe'?'probe':category(r);
     return {q:{lang,id,wish,accept,family,limit,group,kind,target,split:name},signals:()=>score(vectors.subarray(i*dim,(i+1)*dim))};
   });
 }
 return {split,action,env,score};
}
