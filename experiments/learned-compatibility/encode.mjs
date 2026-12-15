// Capture embeddings from the shipped worker with local, hash-checked assets.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {app as archive,width} from '../implied-wishes/common.mjs';
import {path,app,hash,html,save,probes,descriptions} from './common.mjs';
const lang=process.argv[2],en=lang==='en',dim=width(lang);
assert(['en','ja'].includes(lang));
const ja=process.env.RURI_ASSETS||'/private/tmp/dora-intent.2cHO05VI/assets';
const bge=process.env.BGE_ASSETS||fileURLToPath(path('../bge-english-check/assets/'));
const files={};
for(const {key,url,sha256} of archive.retrievalFiles){
 if(en?['weights','tokenizerConfig','tokenizerJson'].includes(key):key.startsWith('bge'))continue;
 files[key]=readFileSync(resolve(key.startsWith('bge')?bge:ja,url.split('/').at(-1)));
 assert.equal(hash(files[key]),sha256);
}
const worker=app.semanticWorker.toString()
 .replace(/async function importBytes\(bytes\)\{[\s\S]*?\n  \}/,
 "async function importBytes(bytes){return import('data:text/javascript;base64,'+bytes.toString('base64'))}")
 .replace('const docs=await prepare(passages,version,english,encode);','$& self.docs=docs;')
 .replace('const [v]=await encode([queryPrefix+text]);','$& self.vector=v; return [];');
let last;
const self={};
new Function('self','postMessage','caches','('+worker+')()')(self,x=>last=x,{open:async()=>({match:async()=>null,put:async()=>{}})});
async function ask(data){
 last=null;await self.onmessage({data});assert(!last.failed,last.reason);return last;
}
function put(name,inputs,vectors){
 const buf=new Float32Array(inputs.length*dim);
 vectors.forEach((v,i)=>{assert.equal(v.length,dim);assert(Math.abs(Math.hypot(...v)-1)<1e-5);buf.set(v,i*dim)});
 assert.equal(inputs.length,vectors.length);
 const b=Buffer.from(buf.buffer);
 save(lang+'-'+name+'.f32',b);save(lang+'-'+name+'.meta',{release:hash(html),source:hash(JSON.stringify(inputs)),hash:hash(b)});
 console.log(lang,name,inputs.length,b.length);
}
const docs=descriptions(lang);
assert.deepEqual((await ask({files,passages:en?[]:docs,englishPassages:en?docs:[],version:archive.ruriVersion,bgeVersion:archive.bgeVersion})).languages,[lang]);
put('cap',docs,self.docs);
const wishes=probes(lang).map(q=>q.wish),vectors=[];
for(const text of wishes){
 await ask({text:en?text:app.japaneseSearchText(text),english:en,serial:1});vectors.push(self.vector);
}
put('probe',wishes,vectors);
if(process.argv.includes('--swaps')){
 const {swaps}=await import('./swap.mjs');
 const texts=swaps(lang).map(q=>q.wish),vectors=[];
 for(const text of texts){
   await ask({text:en?text:app.japaneseSearchText(text),english:en,serial:1});vectors.push(self.vector);
 }
 put('swaps',texts,vectors);
}
if(process.argv.includes('--checks')){
 const {checks}=await import('./validate.mjs');
 const texts=checks(lang).map(q=>q.wish),vectors=[];
 for(const text of texts){
   await ask({text:en?text:app.japaneseSearchText(text),english:en,serial:1});vectors.push(self.vector);
 }
 put('checks',texts,vectors);
}
if(process.argv.includes('--frames')){
 const texts=(await import('./common.mjs')).read('../wish-frames/probes.psv').trimEnd().split('\n')
   .filter(s=>s&&!s.startsWith('#')).map(s=>s.split('|')[en?2:3]),vectors=[];
 for(const text of texts){
   await ask({text:en?text:app.japaneseSearchText(text),english:en,serial:1});vectors.push(self.vector);
 }
 put('frames',texts,vectors);
}
