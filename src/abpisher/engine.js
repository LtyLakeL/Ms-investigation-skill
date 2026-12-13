/* Abpisher. Normalized screenshot coordinates. Effective radii include the ball.
   Board positions, movement and blast reach are estimates for a normal shot. */
(function(root){
'use strict';
const wallName={left:'左',right:'右',top:'上',bottom:'下'};
const clampAngle=a=>Math.round((a%360+360)%360*10)/10;
const delta=(a,b)=>Math.abs((a-b+540)%360-180);
const sector=a=>Math.round(a/45)%8;
const travel={short:1080,standard:1830,long:2420,boost:3020};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function objects(p,v){
  return p.entities.map(o=>p.kind==='clown'&&o.id==='boss'&&v.side==='left'?
    {...o,x:p.width-o.x,weak:[p.width-o.weak[0],o.weak[1],o.weak[2]]}:o)
}
function circle(x,y,u,v,e){
  const a=e.x-x,b=e.y-y,d=a*u+b*v,g=e.r*e.r-(a*v-b*u)**2;
  if(d<0||g<0)return Infinity;
  const t=d-Math.sqrt(g);
  // A starting overlap is not evidence of a new contact. Only count a subsequent re-entry.
  return t<-.001?Infinity:Math.max(t,0)
}
function trace(p,s,angle,obs,cannon,removed=new Set()){
  const rad=angle*Math.PI/180;let u=Math.cos(rad),v=-Math.sin(rad),x=s.ball.x,y=s.ball.y;
  const [l,t,r,b]=s.bounds,points=[{x,y}],events=[],walls=[],seals=new Set(),reflect=s.values.shot!=='pierce';
  let budget=travel[s.values.distance]||travel.standard,hit=null,weak=false,corner=false,travelled=0,drop=false;
  function event(type,text,entity=null,key=false){
    const point={x,y};points.push(point);events.push({type,text,point,key,id:entity?.id,travelled})
  }
  for(let k=0;k<52;k++){
    const tx=Math.abs(u)<1e-9?Infinity:Math.max(0,((u>0?r:l)-x)/u);
    const ty=Math.abs(v)<1e-9?Infinity:Math.max(0,((v>0?b:t)-y)/v);
    let len=Math.min(tx,ty),obj=null;
    for(const o of obs){
      if(removed.has(o.id))continue;
      const n=circle(x,y,u,v,o);
      if(n<len){len=n;obj=o}
    }
    if(!cannon&&len>budget){points.push({x:x+u*budget,y:y+v*budget});travelled+=budget;budget=0;break}
    x+=u*len;y+=v*len;travelled+=len;budget-=len;
    if(!obj){
      const same=Math.abs(tx-ty)<1e-6;
      if(Math.abs(tx-ty)<2)corner=true;
      const sides=same?[u>0?'right':'left',v>0?'bottom':'top']:[tx<ty?(u>0?'right':'left'):(v>0?'bottom':'top')];
      for(const side of sides){
        if(cannon&&walls.length===7){drop=true;event('exit','第八次碰牆，砲彈穿出');break}
        walls.push(side);event('wall:'+side,'反彈 · '+wallName[side]+'牆'+(same?'（角落先後未定）':''));
        if(side==='left'||side==='right')u=-u;else v=-v
      }
      if(drop)break;
      if(!cannon)budget*=.988;
    }else{
      const o=obj,kind=o.role;
      // Assess aim against the near half of the target, allowing penetration only for pierce.
      let aimed=false;
      if(o.weak){
        const [wx,wy,wr]=o.weak;
        const depth=Math.max(0,(o.x-x)*u+(o.y-y)*v);
        const m=Math.min((!cannon&&!reflect)?Math.min(depth*2,budget):depth,Math.max(0,(wx-x)*u+(wy-y)*v));
        aimed=Math.hypot(x+m*u-wx,y+m*v-wy)<=wr;
      }
      if(cannon){
        hit=o;weak=aimed;event('hit:'+o.id,'首碰 '+o.name+(weak?' · 朝弱點':'')+'，在此引爆',o,true);break
      }
      const open=aimed&&(kind==='sealed'||p.kind==='clown'&&kind==='target');
      if(open)seals.add(o.id);
      const clear=(kind==='hard'&&reflect)||kind==='giant'||kind==='shield';
      const suffix=open?' · 預估解封':clear?(kind==='shield'?' · 假設破盾':' · 假設擊倒降防'):kind==='hard'?' · 貫通受阻':'';
      event('touch:'+o.id,'碰 '+o.name+suffix,o,true);
      if(clear)removed.add(o.id);
      if(reflect){
        const nx=(x-o.x)/o.r,ny=(y-o.y)/o.r,dot=u*nx+v*ny;
        u-=2*dot*nx;v-=2*dot*ny;
        const norm=Math.hypot(u,v);u/=norm;v/=norm
      }
      budget*=kind==='hard'&&!reflect ? .18 : reflect ? .87 : .68
    }
    if(!cannon&&budget<.02)break;
    x+=u*.012;y+=v*.012;
  }
  return {points,events,hit,walls,seals,removed,weak,corner,travelled,drop}
}
function prepare(p,s){
  const obs=objects(p,s.values).filter(e=>s.shown.includes(e.id));
  const targets=obs.filter(e=>e.role==='target'&&(!s.values.focus||s.values.focus==='any'||e.id===s.values.focus));
  const group=obs.filter(e=>['sealed','group'].includes(e.role)),multi=['zombies','seal'].includes(p.kind);
  const needDown=p.kind!=='seal';
  const down=obs.filter(o=>o.role==='hard'||o.role==='giant');
  const locks=obs.filter(e=>e.role==='sealed'||p.kind==='clown'&&e.role==='target');
  const overlap=obs.filter(e=>dist(s.ball,e)<e.r-.01);
  return {obs,targets,group,multi,needDown,down,locks,overlap}
}
function simulate(p,s,angle,ctx=prepare(p,s)){
  const {obs,targets,group,multi,needDown,down,locks}=ctx;
  const body=trace(p,s,angle,obs,false);
  const first=body.events[0]?.type||'none',wall=first.startsWith('wall:');
  if(s.entry!=='any'&&!(s.entry==='direct'&&first.startsWith('touch:')||s.entry==='bank'&&wall||first==='wall:'+s.entry))return null;
  const gun=trace(p,s,angle,obs,true,body.removed),h=gun.hit;if(!h)return null;
  const count=gun.walls.length,max=count>=4;
  const debuff=down.some(e=>body.removed.has(e.id)),unopened=locks.filter(o=>!body.seals.has(o.id));
  const dmg=debuff||!needDown,center=h.role==='bit',direct=targets.includes(h)||p.kind==='link'&&h.role==='clone';
  const reach=[56,87,121,161,242][Math.min(4,count)],end=gun.events.at(-1).point;
  const close=e=>Math.hypot(end.x-(e.weak?.[0]??e.x),end.y-(e.weak?.[1]??e.y))<=reach+(e.weak?0:e.r*.35);
  const affected=(multi?group:targets).filter(close);
  const splash=!multi&&!direct&&affected.length>0;
  const scoreLink=p.kind==='link'&&center&&max&&affected.length>0;
  const isGroupHit=multi&&center&&max&&affected.length===group.length;
  const location=multi?isGroupHit:direct||splash;
  const focus=targets.find(o=>o===h)||affected[0]||targets[0];
  const needsWeak=direct&&h.weak&&!gun.weak;
  const enough=multi?max:max||s.values.plan==='finish'&&direct;
  const reverse=p.kind==='clown'&&debuff&&!unopened.length&&
    body.events.findIndex(a=>a.text.includes('預估解封'))<body.events.findIndex(a=>a.id?.startsWith('hard'));
  const ok=Boolean(location&&dmg&&!unopened.length&&enough&&!needsWeak&&!reverse&&!gun.corner&&!body.corner&&!ctx.overlap.length);
  let score=ok?500:0;
  score+=multi?(center?180:0)+(isGroupHit?180:0)+affected.length*14:
    (direct?162:scoreLink?151:splash?92:0)+(gun.weak?70:0)+(focus===targets[0]?14:0);
  score+=(dmg?110:0)+body.seals.size*95+(max?68:count*9)-count*2;
  if(s.values.plan==='finish'&&direct&&!multi)score+=Math.max(0,4-count)*21;
  score-=gun.corner?28:0;score-=body.corner?17:0;
  score-=body.events.length*.5;
  const partial=multi?center||affected.length||body.seals.size||debuff:location||debuff||body.seals.size;
  if(!ok&&!partial)return null;
  const tag=gun.walls.join(',')+'|'+h.id+'|'+[...body.seals].join(',')+'|'+Number(debuff)+'|'+Number(gun.weak);
  return {angle,ok,score,body,gun,tag,count,center,direct,splash,location,focus,unopened,dmg,affected,needsWeak,enough,first,reverse}
}
function shotHint(p,v,shown){
  if(v.shot!=='pierce')return '本體碰敵反彈。加農砲另計反彈。';
  return p.entities.some(e=>e.role==='hard'&&shown.has(e.id))?
    '碰硬梆梆會大幅減速，不預設擊倒降防。':'本體穿敵減速。加農砲仍在首碰引爆。';
}
function describe(r,p,s,ctx){
  const {body,gun,count}=r,h=gun.hit;
  const asks=[];
  if(ctx.needDown&&!r.dmg)asks.push(s.values.shot==='pierce'&&ctx.down.some(e=>e.role==='hard')?'貫通不假設能清硬梆梆':'未觸發降防');
  if(r.unopened.length)asks.push('未解封'+r.unopened.map(e=>e.name).join('、'));
  if(ctx.multi&&!r.center)asks.push('未到中央比特盾');
  if(ctx.multi&&r.affected.length<ctx.group.length)asks.push('爆風未覆蓋全組');
  if(!ctx.multi&&!r.location)asks.push('砲彈被其他物件擋下');
  if(r.needsWeak)asks.push('未對準弱點');
  if(r.reverse)asks.push('先解封再降防，與建議順序不同');
  if(!r.enough)asks.push('未達四反');
  if(ctx.overlap.length)asks.push('起點落在估計碰撞區內，請確認物件仍在場');
  if(gun.corner||body.corner)asks.push('近牆角，反彈先後不穩');
  const first=body.events[0];
  const prep=!first?'未碰敵':first.type.startsWith('wall:')?'先撞'+wallName[first.type.slice(5)]+'牆':'先'+first.text.split(' · ')[0].replace('碰 ','碰');
  const next=r.splash?'借'+h.name+'爆風波及'+r.focus.name:'瞄準'+h.name+(gun.weak?'弱點':'');
  const order=gun.walls.map(side=>wallName[side]).join(' → ')||'直接命中';
  const summary=asks.length?asks.join('、'):ctx.multi?'估計覆蓋整組 '+ctx.group.length+' 體，仍需確認同手擊殺。':count<4?'低反彈收尾候選，請確認殘血及火力。':'符合估計的出手條件，尚未計算實際傷害。';
  const actions=body.events.filter(e=>e.text.includes('解封')||e.text.includes('假設')).map(e=>e.text.replace('碰 ','').replace(' · 假設擊倒降防','降防').replace(' · 預估解封','解封').replace(' · 假設破盾','破壞'));
  return {angle:r.angle,ok:r.ok,title:(r.first.startsWith('wall:')?'先撞'+wallName[r.first.slice(5)]+'牆':'先碰敵'),
    status:r.ok?(count<4?'收尾候選':'條件符合 · 估算'):'部分路線',
    detail:count+' 反 · '+h.name+(r.ok?'':'（部分）'),action:(s.values.shot==='pierce'?'貫通':'反射')+'本體'+prep+'，砲彈'+next+'。',summary,
    risk:(r.stability<2?'角度敏感。':'')+(r.splash||ctx.multi?'爆風範圍尚未校準。':'')+'假設能處理碰到的遺言怪和盾牌。未模擬 SS、友情、傳送與實際傷害。',
    layers:[
      {name:'本體',color:'#59f5f2',dashed:true,caption:actions.join(' → ')||'移動順序估算',points:body.points,events:body.events},
      {name:'加農砲',color:'#ffe17a',caption:order+' · '+count+' 反'+(count>=4?'，已達最大範圍':''),points:gun.points,events:gun.events}
    ]}
}
function recommend(p,s){
  const ctx=prepare(p,s);
  const none=notice=>({routes:[],notice});
  if(ctx.multi&&!ctx.group.length||!ctx.multi&&!ctx.targets.length)return none('指定目標已不在場。請改選其他目標或下一階段。');
  if(ctx.multi&&!ctx.obs.some(e=>e.role==='bit'))return none('中央比特盾不在場，請核對盤面或切換階段。');
  const pool=[],visited=new Set();
  const test=a=>{
    const angle=clampAngle(a);
    if(visited.has(angle)||s.sector!=='any'&&sector(angle)!==+s.sector)return;
    visited.add(angle);const item=simulate(p,s,angle,ctx);if(item)pool.push(item)
  };
  for(let i=0;i<1440;i++)test(i/4);
  pool.sort((a,b)=>b.score-a.score);
  for(const r of pool.slice(0,40))for(const a of [-.2,-.1,.1,.2])test(r.angle+a);
  pool.sort((a,b)=>b.score-a.score);
  if(!pool.length)return none('目前條件找不到可用路線，請檢查剩餘物件或清除篩選。');
  const shortlist=[],sectors=new Map();
  for(const r of pool){
    const key=sector(r.angle);
    if((sectors.get(key)||0)>=35)continue;
    sectors.set(key,(sectors.get(key)||0)+1);
    r.stability=0;
    for(const offset of [-.4,.4,-.9,.9]){
      const alt=simulate(p,s,clampAngle(r.angle+offset),ctx);
      if(alt&&alt.ok===r.ok&&alt.tag===r.tag)r.stability++
    }
    r.score+=r.stability*10;shortlist.push(r);
  }
  shortlist.sort((a,b)=>b.score-a.score);
  const picks=[];
  for(const diverse of [true,false]){
    for(const r of shortlist){
      if(picks.length>=4)break;
      if(picks.some(v=>delta(r.angle,v.angle)<3||diverse&&sector(r.angle)===sector(v.angle)||v.tag===r.tag&&delta(r.angle,v.angle)<14))continue;
      if(diverse&&!r.ok&&shortlist.some(v=>v.ok))continue;
      picks.push(r)
    }
  }
  return {routes:picks.map(r=>describe(r,p,s,ctx))}
}
const api={recommend,objects,simulate,trace,shotHint};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.QuestModel=api
})(globalThis);
