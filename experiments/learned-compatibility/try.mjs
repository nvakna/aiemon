// Run the smaller follow-up directly on the current release's live worker.
// The CPU keyword mode needs neither a worker nor any added embedding table.
import assert from 'node:assert/strict';
import {app,json,items,ids,probes} from './common.mjs';
import {extractor} from './features.mjs';
import {protectedChoice} from './cautious.mjs';
const [lang,...args]=process.argv.slice(2);
assert(['en','ja'].includes(lang),'Use node try.mjs ja "wish" or node try.mjs en "wish"');
const models=json(lang+'-models.json'),extract=extractor(lang);
const worker=args.includes('--low')?null:await import('../wish-frames/worker.mjs');
const text=args.filter(x=>x!=='--low');
const label=id=>lang==='ja'?items[ids.get(id)].ja:items[ids.get(id)].en.name;
for(const wish of text.length?text:probes(lang).slice(0,4).map(q=>q.wish)){
 assert.equal(app.englishWish(wish),lang==='en','Use the language matching your wish');
 for(const mode of worker?['low','medium']:['low']){
   const signals=mode==='low'?null:{dense:await worker.encode(wish)};
   const base=extract({wish},signals,mode,false);
   const answer=protectedChoice(wish,base,mode,models[mode].coverage);
   console.log(mode,wish,label(base.shown),'→',label(answer.shown),answer.action);
 }
}
