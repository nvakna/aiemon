// Follow-up after examining the first regression run. Preserve all prior
// declines. A weak, two-word match missing the likely object is inconclusive.
import {names} from './features.mjs';
import {decide,scores} from './model.mjs';
export function cautious(r,mode,modelSpec){
 if(!r.answer||!r.pool.length)return decide(r);
 const next=modelSpec?decide(r,scores(r,modelSpec.model),modelSpec.chosen):decide(r);
 const x=r.pool.find(c=>c.id===next.answer)?.x,order=names(mode);
 if(x&&x[order.indexOf('score')]<1&&x[order.indexOf('missOnlyHead')]&&x[order.indexOf('oneMatch')])
   return {answer:null,partial:null,shown:r.fallback,action:'guard'};
 return next;
}

import {app} from './common.mjs';
const examples=new Set(app.items.flatMap(x=>x.examples.map(app.fold)));
// Second follow-up. A request already handled by the app's context rules
// stays with that path, including in keyword mode. No encoder is needed.
export function hasContext(text){
 const en=app.englishWish(text);
 if(!en&&examples.has(app.fold(text)))return true;
 const c=app.mediumContext(text,en,en?null:app.wishContext(text));
 return !!(c.prefer.size||c.avoid.size);
}
export function protectedChoice(text,r,mode,modelSpec){
 return hasContext(text)?decide(r):cautious(r,mode,modelSpec);
}
