import {app,items,ids,profiles,goalProfiles} from './common.mjs';

const wordsJA=new Intl.Segmenter('ja',{granularity:'word'});
function terms(text,en){
 if(en){
   const words=[...app.englishTerms(text).keys()];
   return {words,head:words.at(-1)};
 }
 // Approximate the requested object or destination by the last content
 // word immediately before a case particle. Never discard unknown words.
 const segments=[...wordsJA.segment(text)].filter(s=>s.isWordLike);
 const words=[];let head;
 for(const [i,{segment:s}] of segments.entries()){
   if(!/[一-龯々ァ-ヺa-zA-Z]/u.test(s))continue;
   const word=app.fold(s);
   words.push(word);
   if(/^(を|に|へ)$/.test(segments[i+1]?.segment))head=word;
 }
 return {words:[...new Set(words)],head};
}
function lexicon(en){
 return items.map((item,i)=>{
   const [,a,b,c,d]=goalProfiles[i],goal=en?a:c;
   const effect=en?item.en.answer:item.answer;
   const rest=en?[b,...item.en.keywords,...item.expressions.en]:[d,...item.examples,...item.keywords,...item.expressions.ja];
   const contains=s=>en?Set.prototype.has.bind(new Set(app.englishTerms(s).keys())):String.prototype.includes.bind(app.fold(s));
   return [contains(goal),contains(effect),contains(rest.join('\n'))];
 });
}
function standardize(arr){
 const mean=arr.reduce((a,x)=>a+x,0)/arr.length;
 const sd=Math.max(.01,Math.sqrt(arr.reduce((a,x)=>a+(x-mean)**2,0)/arr.length));
 const max=Math.max(...arr);
 return i=>[arr[i],(arr[i]-mean)/sd,(arr[i]-max)/sd];
}
function relatives(list,z){
 if(!list.length)return [0,0];
 const values=list.map(i=>z(i)[1]);
 return [values.reduce((a,b)=>a+b,0)/list.length,Math.max(...values)];
}
const fieldNames=['score','scoreGap','first','expression','firstUncertain','firstConfidence','goalBoost'];
const semanticNames=['dense','denseZ','denseGap'];
const coverageNames=['length','goalCoverage','answerCoverage','otherCoverage','coverage','oneMatch','headPresent','headHit','coreHeadHit','missOnlyHead'];
const capabilityNames=['cap','capZ','capGap','actionMean','actionMax','environmentMean','environmentMax','capVsAction','capVsEnvironment'];
export const names=mode=>[...fieldNames,...(mode==='low'?[]:semanticNames),...coverageNames,...(mode==='low'?[]:capabilityNames)];
export function extractor(lang){
 const en=lang==='en',dictionary=lexicon(en);
 return function extract(q,signals,mode,train){
   const {wish}=q,medium=mode==='medium',dense=medium?signals.dense:null;
   const rows=app.index.rank(wish,null,dense),first=rows[0];
   const fallback=app.recommendation([{...first,uncertain:true,reason:'context'},...rows.slice(1)]).item.id;
   const summary={top:first.item.id,answer:first.uncertain?null:first.item.id,partial:first.partial||null,
     reason:first.reason||null,shown:app.recommendation(rows).item.id,fallback};
   const ctx=en?null:app.wishContext(wish);
   // Restrict intervention to ordinary open searches. Preserve prior refusals,
   // limitations, exact names, explicit operations and direct requests.
   if(first.exact||first.direct||first.partial||first.capability||first.score>=9||
      first.uncertain&&!['weak','confidence'].includes(first.reason)||
      (en?app.englishRequest(wish):ctx.target||app.specificRequest(wish,ctx)||app.requestedCapability(ctx)))
     return {...summary,pool:[]};
   const interpreted=medium?app.mediumContext(wish,en,ctx):null;
   const allowed=({item})=>item.id!=='angel'&&!interpreted?.avoid.has(item.id)&&
     (en?!app.exceedsEnglishLimits(app.englishWords(wish),item.id):
       !app.exceedsJapaneseLimits(ctx,item.id)&&!app.unsupportedGoal(ctx,item));
   const pool=rows.slice(0,8).filter((r,i)=>!i||allowed(r));
   const eligible=pool.length;
   // Mine one extra negative from the ranked list during fitting only.
   // Never expose the label or this candidate's origin to the model.
   if(train){
     const p=profiles[q.family];
     const rival=rows.find(r=>{
       const id=r.item.id,b=profiles[id];
       return !q.accept.includes(id)&&p.actions.some(x=>b.actions.includes(x))&&
         !p.environments.some(x=>b.environments.includes(x))&&allowed(r);
     });
     if(rival&&!pool.includes(rival))pool.push(rival);
   }
   const {words,head}=terms(en?wish:ctx.focus,en),n=words.length||1;
   const denseZ=medium&&standardize(dense),capZ=medium&&signals.short&&standardize(signals.short);
   const entries=pool.map((r,k)=>{
     const id=r.item.id,i=ids.get(id),fields=dictionary[i],hits=words.map(w=>fields.map(has=>+has(w)));
     const count=hits.filter(v=>v.some(Boolean)).length,headHits=fields.map(has=>head&&has(head));
     const headHit=headHits.some(Boolean);
     const values=[Math.min(3,r.score),Math.min(3,r.score-first.score),+(k===0),+!!r.expression,
       +!!first.uncertain,k===0?(first.confidence??.5):.5,+!!r.goalScore];
     if(medium)values.push(...denseZ(i));
     values.push(Math.log1p(words.length),...fields.map((_,j)=>hits.reduce((a,x)=>a+x[j],0)/n),count/n,
       +(count===1),+!!head,+headHit,+headHits.slice(0,2).some(Boolean),+(!!head&&!headHit&&count===n-1));
     if(capZ){
       const a=relatives(signals.action[i],capZ),e=relatives(signals.env[i],capZ),c=capZ(i);
       values.push(...c,...a,...e,c[1]-a[1],c[1]-e[1]);
     }
     return {id,x:values.map(v=>Math.round(v*1e6)/1e6)};
   });
   return {...summary,eligible,pool:entries};
 };
}
