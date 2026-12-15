// Run 80 additional prompts directly through the original worker and
// compare the reconstructed score vector used by the experiment.
import {lang,encode} from '../wish-frames/worker.mjs';
import {app,read,save,table,json,probes} from './common.mjs';
import {inputs} from './inputs.mjs';
import {width} from '../implied-wishes/common.mjs';
import {extractor} from './features.mjs';
import {protectedChoice} from './cautious.mjs';
import assert from 'node:assert/strict';
const {score,split}=inputs(lang),models=json(lang+'-models.json'),dim=width(lang);
export const prompts=read('../wish-frames/probes.psv').trimEnd().split('\n').filter(s=>s&&!s.startsWith('#')).map(s=>{
 const [group,ids,en,ja]=s.split('|');
 return {group,accept:ids.split(' '),wish:lang==='en'?en:ja,lang};
});
assert.equal(prompts.length,40);
const vectors=table(lang+'-frames',prompts.map(q=>q.wish),dim),extract=extractor(lang);
let maxError=0;
const audit=[];
for(const {q,signals} of [...split('probe'),...prompts.map((q,i)=>({q,signals:()=>score(vectors.subarray(i*dim,(i+1)*dim))}))]){
 const s=signals(),live=await encode(q.wish);
 for(let j=0;j<live.length;j++)maxError=Math.max(maxError,Math.abs(live[j]-s.dense[j]));
 const actual=app.index.rank(q.wish,null,live);
 const medium=extract(q,s,'medium',false);
 assert.equal(app.recommendation(actual).item.id,medium.shown,q.wish);
 if(!q.accept)continue;
 for(const mode of ['low','medium']){
   const r=mode==='medium'?medium:extract(q,s,mode,false);
   const row={mode,...q,release:r.answer};
   for(const a of Object.keys(models[mode]))row[a]=protectedChoice(q.wish,r,mode,models[mode][a]).answer;
   audit.push(row);
 }
}
console.log(lang,maxError);
assert(maxError<1e-5);
save(lang+'-frames.json',{maxError,audit});
