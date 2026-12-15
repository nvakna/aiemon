import {cautious,hasContext} from './cautious.mjs';
import {load,source} from './data.mjs';
import {variants,scores,decide} from './model.mjs';
import {hash,html,read,json,save} from './common.mjs';
import {names} from './features.mjs';
import {outcome} from '../bilingual-1000/score.mjs';
import assert from 'node:assert/strict';

const stats={},audit=[],probes=[],paired={},families={};
function evaluate(q,r,mode,arm,result,score){
 const {lang,wish,group,split,id}=q;
 const base=outcome(q,r),status=outcome(q,result),before=+base.startsWith('correct'),ok=+status.startsWith('correct');
 const batch=group==='compound'?'compound':'regression';
 for(const key of new Set([batch,batch+'-'+lang,...(batch==='regression'?[group,split,split+'-'+lang,!q.accept.length?'unsupported':'answerable']:[])])){
   const bucket=(stats[mode]??={})[arm]??={};
   const c=bucket[key]??={n:0,before:0,after:0,fix:0,loss:0,changed:0,wrong:0,falseOffer:0,missed:0,declines:0};
   c.n++;c.before+=before;c.after+=ok;c.fix+=ok>before;c.loss+=ok<before;
   c.changed+=r.shown!==result.shown;c.wrong+=status==='wrong_gadget';c.falseOffer+=status==='false_offer';
   c.missed+=status==='missed';c.declines+=!result.answer;
 }
 if((split==='holdout'||split==='confirm')&&batch==='regression'){
   const map=families[mode+'-'+arm]??={};
   map[q.family]=(map[q.family]||0)+ok-before;
 }
 if(result.answer!==r.answer||result.shown!==r.shown)
   audit.push([mode,arm,lang,split,group,id,group==='reference'?'':wish,q.accept.join(','),r.shown,result.shown,base,status,result.action,score?.first.p,score?.best.p]);
}
for(const lang of ['ja','en']){
 const models=json(lang+'-models.json');
 assert.equal(models.version,hash(source+read('model.mjs')));
 const test=load(lang).filter(r=>r.q.split!=='dev');
 const ref=json('../catalog-capabilities/candidate-'+lang+'.cases');
 assert.deepEqual(test.filter(x=>!['probe','compound'].includes(x.q.group)).map(({q})=>q.wish),ref.map(x=>x.wish));
 for(const mode of ['low','medium']){
   const order=names(mode);
   for(const {q,[mode]:r} of test){
     const base=decide(r),answers={release:base},signals={};
     for(const variant of variants(mode)){
       const {model,chosen,selective}=models[mode][variant],s=scores(r,model);
       answers[variant]=decide(r,s,chosen);
       answers[variant+'Selective']=decide(r,s,selective);
       signals[variant]=signals[variant+'Selective']=s;
     }
     // Diagnostic: require support for a missing object when there is only
     // one other content word. No gadget-specific conditions or query list.
     for(const arm of ['release',mode==='low'?'coverage':'full','swaps']){
       const a=answers[arm],x=r.pool.find(c=>c.id===a.answer)?.x;
       const reject=x&&x[order.indexOf('missOnlyHead')]&&x[order.indexOf('oneMatch')];
       answers[arm+'Guard']=reject?{answer:null,partial:null,shown:r.fallback,action:'guard'}:a;
       signals[arm+'Guard']=signals[arm];
     }
     const protect=hasContext(q.wish);
     for(const arm of ['release',...variants(mode)]){
       answers[arm+'Cautious']=cautious(r,mode,models[mode][arm]);
       signals[arm+'Cautious']=signals[arm];
       answers[arm+'Protected']=protect?base:answers[arm+'Cautious'];
       signals[arm+'Protected']=signals[arm];
     }
     for(const [arm,a] of Object.entries(answers)){
       if(q.group!=='probe'){evaluate(q,r,mode,arm,a,signals[arm]);continue}
       const s=signals[arm],ok=q.kind==='positive'?a.shown===q.target:a.shown!==q.target;
       probes.push([mode,arm,lang,q.id,q.wish,q.target,q.kind,r.shown,a.shown,+ok,a.action,s?.first.p,s?.best.p]);
       const row=(paired[mode]??={})[arm]??={};
       const key=lang+'-'+q.id.split('-')[1];
       (row[key]??={})[q.kind]=ok;
     }
   }
 }
}
for(const [key,map] of Object.entries(families)){
 const deltas=Object.values(map);
 assert.equal(deltas.length,300);
 let seed=137;
 function sample(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*deltas.length)}
 const sums=Array.from({length:10000},()=>deltas.reduce(n=>n+deltas[sample()],0)).sort((a,b)=>a-b);
 families[key]={families:deltas.length,net:deltas.reduce((a,b)=>a+b),better:deltas.filter(x=>x>0).length,worse:deltas.filter(x=>x<0).length,interval:[sums[249],sums[9749]]};
}
for(const mode of ['low','medium']){
 const out=[];
 for(const [arm,s] of Object.entries(stats[mode])){
   const c=s.regression;
   assert.equal(c.n,7318);assert.equal(s.unsupported.n,204);
   const p=Object.values(paired[mode][arm]);
   assert.equal(p.length,24);
   s.probes={positive:p.filter(x=>x.positive).length,negative:p.filter(x=>x.negative).length,both:p.filter(x=>x.positive&&x.negative).length};
   out.push({arm,correct:c.after,fix:c.fix,loss:c.loss,wrong:c.wrong,miss:c.missed,false:c.falseOffer,compound:s.compound.after,...s.probes});
 }
 console.log(mode);console.table(out);
}
function tsv(rows){return rows.map(row=>row.map(x=>String(x??'').replace(/[\t\n]/g,' ')).join('\t')).join('\n')+'\n'}
save('results.json',{release:hash(html),stats,families});
save('changes.tsv',tsv([['mode','arm','lang','split','group','id','wish','accept','oldShown','newShown','before','after','action','initialScore','bestScore'],...audit]));
save('probe-results.tsv',tsv([['mode','arm','lang','id','wish','target','kind','oldShown','newShown','ok','action','initialScore','bestScore'],...probes]));
