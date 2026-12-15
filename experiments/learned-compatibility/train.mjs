import {load,source} from './data.mjs';
import {variants,fit,calibrate} from './model.mjs';
import {save,hash,read,json} from './common.mjs';
import assert from 'node:assert/strict';
const version=hash(source+read('model.mjs'));
for(const lang of ['ja','en']){
 const aug=json(lang+'-swaps.json');
 assert.equal(aug.source,hash(source+read('swap.mjs')+read('augment.mjs')));
 const rows=load(lang).filter(x=>x.q.split==='dev');
 const training=rows.filter(x=>x.train),calibration=rows.filter(x=>!x.train);
 const family=r=>new Set(r.map(x=>x.q.family));
 assert.equal(family(training).intersection(family(calibration)).size,0);
 const models={version,lang,training:training.length,calibration:calibration.length};
 for(const mode of ['low','medium']){
   models[mode]={};
   for(const variant of variants(mode)){
     const model=fit(training,mode,variant,aug[mode]),policy=calibrate(calibration,mode,model);
     assert(model.weights.every(Number.isFinite)&&Number.isFinite(model.bias));
     models[mode][variant]={model,...policy};
     const {performance:m,selectiveStats:s}=policy;
     console.log(lang,mode,variant,'gain',m.net,'wins',m.wins,'losses',m.losses,'extra deferred errors',s.deferredErrors,'policy',policy.selective);
   }
 }
 save(lang+'-models.json',models);
}
