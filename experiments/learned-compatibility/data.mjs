import {gunzipSync} from 'node:zlib';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash,html,read,path} from './common.mjs';
export const source=hash(html+read('features.mjs')+read('inputs.mjs')+read('common.mjs')+read('probes.tsv'));
export function load(lang){
 const data=[];
 for(let p=0;p<4;p++){
   const [meta,...rows]=gunzipSync(readFileSync(path(lang+'-'+p+'.gz'))).toString().trimEnd().split('\n').map(s=>JSON.parse(s));
   assert.deepEqual(meta,{source,lang,part:String(p),total:'4',dev:4900});
   rows.forEach((r,i)=>data[i*4+p]=r);
 }
 assert.equal(data.filter(x=>x.q.split==='dev').length,4900);
 assert.equal(data.filter(x=>x.q.split!=='dev'&&!['compound','probe'].includes(x.q.group)).length,lang==='en'?3150:4168);
 return data;
}
