// A regularized logistic model over candidate evidence. No IDs, text,
// benchmark groups, or family labels are available as model features.
import {names} from './features.mjs';
export const variants=mode=>mode==='low'?['rank','coverage','swaps']:['rank','coverage','description','full','swaps'];
const dot=(w,x)=>w.reduce((s,v,i)=>s+v*x[i],0);
export function fit(rows,mode,variant,augmented){
 const fields=names(mode);
 const n=({rank:fields.indexOf('length'),coverage:mode==='low'?fields.length:fields.indexOf('cap'),description:fields.indexOf('actionMean'),full:fields.length,swaps:fields.length})[variant];
 const examples=[];
 let mined=0;
 for(const {q,[mode]:r} of rows){
   for(const [k,{id,x}] of r.pool.entries()){
     // Weight the actual winner most, and include closely competing non-answers.
     const extra=k>=r.eligible;
     if(extra)mined++;
     examples.push({x:x.slice(0,n),y:+q.accept.includes(id),w:k===0?1:extra?.5:.35});
   }
 }
 // Query edits can be nonsensical or leave a valid use. Give these noisy
 // labels half the weight of an observed winner and audit them separately.
 if(variant==='swaps')for(const {x} of augmented)examples.push({x:x.slice(),y:0,w:.5});
 const mean=Array(n).fill(0),sd=mean.slice();
 for(const {x} of examples)for(let i=0;i<n;i++)mean[i]+=x[i]/examples.length;
 for(const {x} of examples)for(let i=0;i<n;i++)sd[i]+=(x[i]-mean[i])**2/examples.length;
 for(let i=0;i<n;i++)sd[i]=Math.max(.05,Math.sqrt(sd[i]));
 for(const {x} of examples){
   for(let i=0;i<n;i++)x[i]=(x[i]-mean[i])/sd[i];
   x.push(1);
 }
 // Iteratively reweighted least squares. Ridge also stabilizes constant columns.
 const w=Array(n+1).fill(0);
 for(let iter=0;iter<18;iter++){
   const g=w.map((v,i)=>i===n?0:-12*v),h=w.map(()=>new Float64Array(n+1));
   for(const e of examples){
     const {x,y}=e,p=1/(1+Math.exp(-dot(w,x))),v=e.w*p*(1-p);
     for(let i=0;i<=n;i++){
       g[i]+=e.w*(y-p)*x[i];
       const row=h[i],s=v*x[i];
       for(let j=0;j<=i;j++)row[j]+=s*x[j];
     }
   }
   for(let i=0;i<=n;i++){
     if(i<n)h[i][i]+=12;
     for(let j=0;j<i;j++)h[j][i]=h[i][j];
   }
   for(let i=0;i<=n;i++){
     const pivot=h[i][i];
     for(let k=i;k<=n;k++)h[i][k]/=pivot;
     g[i]/=pivot;
     for(let j=0;j<=n;j++)if(i!==j){
       const s=h[j][i];
       for(let k=i;k<=n;k++)h[j][k]-=s*h[i][k];
       g[j]-=s*g[i];
     }
   }
   for(let i=0;i<=n;i++)w[i]+=g[i];
   if(Math.max(...g.map(Math.abs))<1e-7)break;
 }
 const weights=w.slice(0,n).map((v,i)=>v/sd[i]);
 return {fields:fields.slice(0,n),weights,bias:w[n]-dot(weights,mean),examples:examples.length,mined};
}
export function scores(r,model){
 if(!r.pool.length)return null;
 const pool=r.pool.slice(0,r.eligible).map(({x,id})=>({id,p:1/(1+Math.exp(-model.bias-dot(model.weights,x)))}));
 const first=pool[0],sorted=pool.slice().sort((a,b)=>b.p-a.p),best=sorted[0];
 return {first,best,gap:best.p-(sorted[1]?.p||0)};
}
export function decide(r,s,policy){
 const baseline={answer:r.answer,partial:r.partial,shown:r.shown,action:'keep'};
 if(!s||!policy)return baseline;
 const {best,first,gap}=s;
 if(best.p>=Math.max(policy.floor,policy.cutoff)&&gap>=policy.gap&&best.id!==r.answer)
   return {answer:best.id,shown:best.id,partial:null,action:r.answer?'swap':'rescue'};
 if(r.answer&&first.p<policy.cutoff)
   return {answer:null,shown:r.fallback,partial:null,action:'defer'};
 return baseline;
}
export function calibrate(rows,mode,model){
 const cases=rows.map(({q,[mode]:r})=>({q,r,s:scores(r,model)}));
 function stats(policy){
   let wins=0,losses=0,deferredErrors=0,changes=0;
   for(const {q,r,s} of cases){
     const next=decide(r,s,policy);
     const ok=q.accept.includes(r.answer),now=q.accept.includes(next.answer);
     wins+=!ok&&now;losses+=ok&&!now;changes+=next.answer!==r.answer;
     deferredErrors+=!ok&&next.action==='defer';
   }
   return {wins,losses,changes,deferredErrors,net:wins-losses};
 }
 // Tune only on the calibration families. Break ties in favor of fewer changes.
 let chosen={floor:2,gap:2,cutoff:0},performance=stats(chosen);
 for(const floor of [.8,.65,.5,.4,.3,.2,.1,0])for(const gap of [.3,.2,.1,.05,0]){
   const policy={floor,gap,cutoff:0},m=stats(policy);
   if(m.net>performance.net||m.net===performance.net&&m.changes<performance.changes){
     chosen=policy;performance=m;
   }
 }
 // Separate selective arm. Trade at most 0.5% of correct calibration
 // decisions for fewer wrong offers. Bound applies only to extra deferrals.
 const correct=cases.filter(({q,r})=>q.accept.includes(r.answer)).length;
 let selective=chosen,selectiveStats=performance;
 for(let k=1;k<=99;k++){
   const p={...chosen,cutoff:k/100},m=stats(p);
   if(m.losses-performance.losses<=Math.floor(.005*correct)&&m.deferredErrors>selectiveStats.deferredErrors){
     selective=p;selectiveStats=m;
   }
 }
 return {chosen,performance,selective,selectiveStats,correct};
}
