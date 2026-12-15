// Generate weak negatives for one specific candidate. No assertion is made
// that a swapped request is unanswerable by the rest of the catalog.
import {app,profiles,hash,ids,goalProfiles,items} from './common.mjs';
import {load} from './data.mjs';
const segmenter=new Intl.Segmenter('ja',{granularity:'word'});
function head(text,en){
 if(en){
   const last=text.match(/[a-zA-Z]{3,}(?=[.?!]*$)/);
   return last&&app.englishTerms(last[0]).size?{word:last[0],pos:last.index}:null;
 }
 const seg=[...segmenter.segment(text)];
 for(let k=seg.length-2;k>=0;k--){
   if(/^(を|に|へ)$/.test(seg[k+1].segment)&&/^[一-龯々ァ-ヺ]{2,}$/.test(seg[k].segment))
     return {word:seg[k].segment,pos:seg[k].index};
 }
}
export function swaps(lang){
 const en=lang==='en',data=load(lang);
 const reserved=new Set(data.map(({q})=>q.wish));
 const choices=new Map();
 for(const {q,train} of data){
   if(!train||q.group!=='direct'||!q.accept.includes(q.family))continue;
   const h=head(q.wish,en);
   if(!h||choices.get(q.family)?.wish.length<=q.wish.length)continue;
   choices.set(q.family,{...h,wish:q.wish,id:q.family});
 }
 const out=[],all=[...choices.values()].sort((a,b)=>hash(a.id).localeCompare(hash(b.id)));
 for(const [i,a] of all.entries()){
   const profile=profiles[a.id],at=ids.get(a.id),item=items[at];
   const text=JSON.stringify([goalProfiles[at],item.answer,item.examples,item.keywords,item.en,item.expressions]).toLowerCase();
   let n=0;
   for(let j=1;j<all.length&&n<3;j++){
     const b=all[(i+j)%all.length];
     if(profile.environments.some(x=>profiles[b.id].environments.includes(x))||text.includes(b.word.toLowerCase()))continue;
     const wish=a.wish.slice(0,a.pos)+b.word+a.wish.slice(a.pos+a.word.length);
     if(reserved.has(wish))continue;
     reserved.add(wish);n++;
     out.push({wish,lang,family:a.id,original:a.wish,replaced:a.word,inserted:b.word});
   }
 }
 return out;
}
