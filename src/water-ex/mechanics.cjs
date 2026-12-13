'use strict';
// Deterministic counterexamples. No live game, input service or video access.
const assert=require('node:assert/strict'),{state,data,M}=require('./test.cjs');
const board=id=>data.phases.find(p=>p.id===id);
const checks=[];
function check(label,fn){fn();checks.push(label)}
function run(id,xy,angle,overrides={},remove=()=>false){
 const p=board(id),s=state(p,xy||p.start);
 Object.assign(s.values,overrides);s.shown=s.shown.filter(x=>!remove(x));
 return M.replay(p,s,angle)
}
for(const p of data.phases)check(p.id+' • 機制、持雷與未知值',()=>{
 const s=state(p);
 assert.equal(s.values.mines,'unknown');
 assert(p.entities.filter(e=>e.kind==='mine').length>=4);
 const res=M.recommend(p,s);
 assert(res.routes.length);
 for(const r of res.routes){
  assert.deepEqual(r.inventory.initial,[0,4]);
  assert.equal(r.assessment.damage,null);assert.equal(r.assessment.kill,null);
  if(r.ok)assert.equal(r.assessment.mechanics,true);
  let inv=[0,4],picked=new Set(),last=null;
  for(const [i,e] of r.layers[0].events.entries()){
   const f=e.facts,t=r.sequence[i];
   if(!f)continue;
   assert.deepEqual(f.before,inv);
   if(t.startsWith('mine:')){
    assert(!picked.has(t));picked.add(t);
    inv=[Math.min(4,inv[0]+Number(!f.marginal)),Math.min(4,inv[1]+1)]
   }else{
    assert(t.startsWith('enemy:'));inv=inv.map(n=>Math.max(0,n-1));
    if(r.inventory.target===f.id)last=f.before
   }
   assert.deepEqual(f.after,inv)
  }
  assert.deepEqual(r.inventory.remaining,inv);
  if(p.mode!=='tune')assert.deepEqual(r.inventory.atTarget,last)
 }
});
for(const [id,pt,a] of [['n3',[96,334],39.2],['b1c',null,71.6]]){
 check(id+' • 首碰耗雷後檢查回撞庫存',()=>{
  for(const n of ['unknown','0','1','2','3','4']){
   const r=run(id,pt,a,{ground:'off',mines:n}),b=r.best;
   assert(b.ready);assert.equal(b.hit.charge,3);assert(b.hit.down);
   assert.equal(b.ok,Number(n)>=2);
   const count=Math.max(0,Number(n)-1);
   assert.deepEqual(b.before,n==='unknown'?[0,3]:[count,count]);
   assert.equal(b.kill,null);assert.equal(b.damage,null)
  }
 });
 check(id+' • 未知庫存、地面無雷不得通過保守門檻',()=>{
  const p=board(id),s=state(p,pt||p.start);s.values.ground='off';
  assert(!M.recommend(p,s).routes.some(r=>r.ok))
 })
}
check('同一外牆的兩段力量壁分開充能，重複牆不扣倒數',()=>{
 const r=run('n3',[96,334],39.2,{mines:'2',ground:'off'});
 assert.equal(r.best.faces,4);assert.equal(r.best.hit.charge,3);
 const bottom=r.events.filter((e,i)=>r.tokens[i]==='wall:bottom');
 assert(bottom[1].text.includes('重複牆面')&&bottom[1].text.includes('×3'));
 assert.equal(r.best.counters.boss.value,3);assert(r.best.counters.boss.locked)
});
check('補在首撞後才夠雷，補在打點後無效',()=>{
 const base=board('n3');
 function added(x,y){
  const p={...base,entities:[...base.entities.filter(e=>e.kind!=='mine'),{name:'合成雷',id:'m0',kind:'mine',x,y,r:12}]};
  const s=state(p,[96,334]);s.values.mines='1';s.values.distance='long';
  return M.replay(p,s,39.2);
 }
 assert(added(77,201).best.ok);
 const late=added(265,374);
 assert(late.tokens.indexOf('mine:m0')>=late.best.count);
 assert(!late.best.ok)
});
check('同一角度少一段力量壁不能過',()=>{
 const p={...board('n3'),puw:board('n3').puw.slice(1)},s=state(p,[96,334]);
 s.values.ground='off';s.values.mines='4';
 const r=M.replay(p,s,39.2);assert(!r.best.ok);assert(r.best.hit.charge<3)
});
check('T3 內雷未確定，不能增加持雷下限',()=>{
 const r=run('n3',[267,213],305.5,{mines:'0'});
 assert.deepEqual(r.tokens.slice(0,4),['wall:right','mine:m5','mine:m4','wall:bottom']);
 assert.deepEqual(r.events[1].facts.after,[1,1]);assert.deepEqual(r.events[2].facts.after,[1,2]);
 const full=run('n3',[267,213],305.5,{mines:'4'});assert.deepEqual(full.events[1].facts.after,[4,4])
});
check('力量壁命中消耗，不能跨次累計',()=>{
 const r=run('b1c',null,116.7,{mines:'4',ground:'off'});
 assert.deepEqual(r.events.filter(e=>e.facts?.id==='boss').map(e=>e.facts.charge),[2,2]);assert(!r.best.ok)
});
check('上下組不得混配，同時升降以升防為準',()=>{
 assert(!run('n2',[286,422],314.7,{'n-wl':'2','n-wr':'2'}).best?.ok);
 let p=board('n2'),s=state(p);s.shown=s.shown.filter(id=>!['hu','zd'].includes(id));assert.equal(M.recommend(p,s).routes.length,0)
});
check('雙翠龍同手處理，王二保守路線另查劍板',()=>{
 for(const [id,a] of [['n4',207.5],['b2',48.5]]){
  assert(run(id,null,a).best.ok);
  const p=board(id),s=state(p);
  s.shown=s.shown.filter(k=>k!==p.entities.find(e=>e.kind==='dragon').id);
  assert.equal(M.recommend(p,s).routes.length,0)
 }
 assert(!run('b2',null,48.5,{},id=>id.startsWith('sword')).best.ok)
});
check('限制怪可分手處理，選同手全中才要求清完',()=>{
 assert(run('n1',null,203).best.ok);
 assert(!run('n1',null,203,{goal:'all'}).best.ok);
 assert(run('b1',null,188.5).best.ok)
});
check('氣球保留給未降防水晶，補血與輸出分開',()=>{
 assert(run('n4c',null,138.4,{balloons:'1',style:'heal'}).best.ok);
 assert(!run('n4c',null,138.4,{balloons:'0',style:'heal'}).best.ok);
 assert(run('b2c',null,127.2).best.ok);
 assert(!run('b2c',null,127.2,{balloons:'4'}).best.ok)
});
check('王三暗後水，3 與 4 錯開。提早降防會被蓋掉',()=>{
 assert(run('b3g',null,218.2).best.ok);assert(!run('b3g',null,218.2,{'n-wl':'1','n-wr':'1'}).best?.ok);
 const tune=run('b3p',null,51.6);assert(tune.best.ok&&tune.best.counters.wr.value===3)
});
check('反射卡牆及轉換板貫通分別判定',()=>{
 assert(run('n5',null,217.1).best.ok);
 const twice=run('b3',null,300.7),once=run('b3',null,300.7,{},id=>id==='swap1');
 assert(twice.best.ok&&!twice.best.hit.pierced);
 assert(once.best.ok&&once.best.hit.pierced)
});
console.log(JSON.stringify({passed:checks.length,checks},null,2));
