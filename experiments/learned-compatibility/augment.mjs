import {swaps} from './swap.mjs';
import {extractor} from './features.mjs';
import {inputs} from './inputs.mjs';
import {save,table,hash,read} from './common.mjs';
import {source} from './data.mjs';
import {width} from '../implied-wishes/common.mjs';
const lang=process.argv[2],dim=width(lang),rows=swaps(lang);
const vectors=table(lang+'-swaps',rows.map(q=>q.wish),dim),{score}=inputs(lang),extract=extractor(lang);
const data={low:[],medium:[],source:hash(source+read('swap.mjs')+read('augment.mjs')),count:rows.length};
for(const [i,q] of rows.entries()){
 const signals=score(vectors.subarray(i*dim,(i+1)*dim));
 for(const mode of ['low','medium']){
   const r=extract(q,signals,mode,false),c=r.pool.find(c=>c.id===q.family);
   if(c)data[mode].push({...q,x:c.x,first:c.id===r.top});
 }
}
console.log(lang,rows.length,data.low.length,data.medium.length);
save(lang+'-swaps.json',data);
