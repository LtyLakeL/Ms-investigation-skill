'use strict';
const assert=require('node:assert/strict');
global.window={};require('./engine.js');
const M=window.QuestModel,data=require('./site.json');
function state(p,xy=p.start){return {ball:{x:xy[0],y:xy[1]},values:Object.fromEntries([...data.controls,...p.controls].map(c=>[c.key,c.options[0][0]])),shown:p.entities.filter(e=>e.on!==false).map(e=>e.id),bounds:p.bounds.slice(),entry:'any',sector:'any'}}
function check(){
const report={},directions=new Set();let total=0,has=0,robust=0;
for(const p of data.phases){
 let n=0,ok=0;const paths=new Set();
 for(let pt of [p.start,[44,123],[166,365],[285,125],[322,405]]){
  const s=state(p,pt),copy=JSON.stringify(s),r=M.recommend(p,s);
  assert.equal(JSON.stringify(s),copy);total++;
  assert(r.routes.length||r.notice);
  if(pt===p.start)assert(r.routes.length>0,p.id+' sample');
  if(r.routes.length){n++;has++}
  if(r.routes.some(e=>e.ok)){ok++;robust++}
  for(const e of r.routes){
   const pts=e.layers[0].points;
   assert.deepEqual(pts[0],s.ball);assert(pts.length>1);
   assert(e.angle>=0&&e.angle<360);
   for(const pt of pts){assert(Number.isFinite(pt.x)&&pt.x>=s.bounds[0]-.01&&pt.x<=s.bounds[2]+.01);assert(Number.isFinite(pt.y)&&pt.y>=s.bounds[1]-.01&&pt.y<=s.bounds[3]+.01)}
   directions.add(Math.round(e.angle/45)%8);paths.add(e.angle);
   const trace=M.replay(p,s,e.angle);
   assert.deepEqual(e.sequence,trace.tokens.slice(0,e.sequence.length));
   if(e.ok){assert(trace.best.ok);if(p.mode==='charge')assert(e.title.endsWith('3'));if(p.mode==='dragon')assert(e.title.includes('2 / 2'))}
  }
 }
 assert(paths.size>2);report[p.id]={starts:5,any:n,stable:ok};
 for(const [entry,sector,distance,shot] of [['bank','any','long','reflect'],['any','3','short','pierce'],['direct','any','regular','reflect'],['left','any','regular','reflect']]){
  const s=state(p);Object.assign(s,{entry,sector});Object.assign(s.values,{distance,shot});
  for(const r of M.recommend(p,s).routes){
   const b=M.replay(p,s,r.angle).best;
   if(entry==='bank')assert(['left','right','bottom','top'].includes(b.first));
   else if(entry!=='any')assert.equal(b.first,entry);
   if(sector!=='any')assert.equal(Math.round(r.angle/45)%8,+sector)
  }
 }
 let s=state(p);s.shown=[];assert.equal(M.recommend(p,s).routes.length,0,p.id)
}
assert.equal(directions.size,8);
const get=id=>data.phases.find(p=>p.id===id);
const n2=get('n2'),s=state(n2,[286,422]);
s.values['n-wl']=s.values['n-wr']='2';
const simultaneous=M.replay(n2,s,314.7);
assert(simultaneous.events.some(e=>e.text.includes('同時以升防為準')));
assert(!simultaneous.best?.ok);
let dragon=state(get('b2'));dragon.shown=dragon.shown.filter(v=>v!=='du');assert.equal(M.recommend(get('b2'),dragon).routes.length,0);
let last=state(get('b3g'));last.values['n-wl']=last.values['n-wr']='1';assert(!M.recommend(get('b3g'),last).routes.some(r=>r.ok));
let heal=state(get('n4c'));heal.values.style='heal';assert.equal(M.recommend(get('n4c'),heal).routes.length,0);
let charge=state(get('n3'));charge.values.mines='0';charge.values.ground='off';
assert(M.recommend(get('n3'),charge).routes.every(r=>!r.layers[0].events.some(e=>/用 1 雷|持雷/.test(e.text))));
const test=get('n1'),run=state(test,[206,379]);run.shown=['wl','wr'];const seq=M.replay(test,run,0).events;
assert(seq.length>2&&seq[2].text.includes('重複牆面'));assert(!seq.some(e=>e.text.includes('透明')));
return {total,has,robust,sectors:directions.size,report}
}
if(require.main===module)console.log(JSON.stringify(check(),null,2));
module.exports={state,M,data};
