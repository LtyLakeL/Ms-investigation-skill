// Offline, manual geometry. Coordinates include the moving ball's radius.
(()=>{
'use strict';
const walls=['left','top','right','bottom'], zh={left:'左',right:'右',top:'上',bottom:'下'};
const tileKinds=new Set(['swap','sword','heal','mine']);
// Inventory is an interval. A marginal pickup cannot raise the guaranteed minimum.
const held=(lo,hi)=>lo===hi?String(lo):lo+'–'+hi;
function initial(v){
 const n=Number(v);
 return v!==''&&v!=null&&Number.isInteger(n)&&n>=0&&n<=4?[n,n]:[0,4];
}
function objects(p,v){
 return p.entities.map(e=>{
   let r={...e};
   if(e.count)r.count=Number(v['n-'+e.id]||e.count);
   if(e.kind==='box')r.color=v['box-'+e.id]||e.color;
   if(p.id==='b3g'&&e.id==='boss'&&v.weak==='right')r.weak=[228,84,24];
   return r;
 })
}
function shotHint(p,v,shown){
 const swap=p.entities.some(e=>e.kind==='swap'&&shown.has(e.id));
 if(swap)return '踩轉換板會換擊種，依碰敵當下判定。';
 if(v.shot==='pierce'){
  if(p.mode==='clear')return '可看貫通路線，穿過硬梆梆不計清怪。';
  if(['pair','gap'].includes(p.mode))return '可看貫通接觸順序，夾擊需反射。';
  return '穿敵後減速，留意沿途耗雷。';
 }
 return '碰敵後反彈，留意牆縫與沿途耗雷。';
}
function setup(p,s){
 const v=s.values, items=objects(p,v).filter(e=>s.shown.includes(e.id)&&!(e.kind==='mine'&&v.ground==='off'));
 const targets=items.filter(e=>p.mode==='clear'?e.kind==='hard':p.mode==='limit'?['hard','soft'].includes(e.kind):p.mode==='dragon'?e.kind==='dragon':false);
 const ids=new Set(items.map(e=>e.id)), aim=v.aim||'any';
 const has=k=>items.some(e=>e.kind===k);
 let issue='';
 if(p.mode==='pair'&&!['u','d'].some(t=>(aim==='any'||aim===t)&&ids.has('h'+t)&&ids.has('z'+t)))issue='所選組缺少殭屍或硬梆梆，請確認復活狀態或換組。';
 if(['gap','tune'].includes(p.mode)&&!(ids.has('wl')&&ids.has('wr')&&ids.has('boss')))issue='調整與卡點需要兩側水天使和目標都在場。';
 if(p.mode==='charge'&&(!ids.has('boss')||!has('water')))issue='需要可碰的中央目標及水天使。';
 if(['clear','limit'].includes(p.mode)&&!targets.length)issue='限制怪均已退場，請切換階段。';
 if(p.mode==='clear'&&!has('water'))issue='沒有水天使可觸發降防。';
 if(p.mode==='dragon'&&targets.length!==2)issue='同手處理要有兩隻翠龍，請確認復活狀態或切換階段。';
 if(['snake','crystal'].includes(p.mode)&&!items.some(e=>e.kind===p.mode&&(aim==='any'||aim===e.id)))issue='找不到所選目標，請核對在場物件。';
 if(v.style==='heal'&&!Number(v.balloons)&&!has('heal'))issue='請先勾選場上的氣球或填入已持有的氣球數。';
 const inside=items.some(e=>{
  if(e.rect){
   const [a,b,c,d]=e.rect;
   return (e.kind==='block'||e.color!==(v.shot==='pierce'?'r':'b'))&&s.ball.x>a&&s.ball.x<c&&s.ball.y>b&&s.ball.y<d;
  }
  return !tileKinds.has(e.kind)&&Math.hypot(e.x-s.ball.x,e.y-s.ball.y)<e.r-3;
 });
 return {p,s,v,items,aim,need:targets.length,issue,inside};
}
function trace(env,angle,log=false,offset=0,scale=1,mineRadius=null){
 const {p,s,v,aim,items,need}=env,mode=p.mode;
 const [L,T,R,B]=s.bounds;
 const theta=angle*Math.PI/180;
 let dx=Math.cos(theta),dy=-Math.sin(theta),x=s.ball.x,y=s.ball.y;
 let budget=({short:1260,regular:1850,long:2400}[v.distance]||1850)*scale;
 let pierced=v.shot==='pierce', balloons=+v.balloons||0;
 const start=initial(v.mines);
 let [lo,hi]=start, hits=0, pickups=0, marginal=0;

 let lastHit=null, nextMineDistance=Infinity;

 let flipped=0, seen=0, faces=0, puw=0, charge=0, swords=0, turns=0, distance=0;
 let first='',score=-1,best=null,last=null,weakRisk=false;
 const count=items.map(o=>o.count||0),locked=new Set(),inactive=new Set(),def=items.map(()=>0);
 const good=new Set(),events=[],points=[{x,y}],tokens=[];

 let crystalRisk=false;
 function record(id,text,key=false,facts=null){
  if(log){tokens.push(id);const point={x,y};points.push(point);events.push({text,point,key,facts})}
 }
 function offer(value,ok,title,why,id,extra='',target=lastHit){
  const aimHit=mode==='tune'?null:target;
  const signed=aimHit?(aimHit.lo>0?1:aimHit.hi>0?0:-1):0;
  const weight=v.style==='heal'?-25:mode==='charge'?95:32;
  value+=signed*weight;
  if(mode==='charge'&&aimHit?.down&&aimHit.charge===3)value+=500;
  if(!first)return;
  const rank=(ok?10000:0)+value-2.7*turns-distance*.023-(weakRisk?35:0)-(crystalRisk?470:0);
  if(rank>score){
   score=rank;
   best={angle,score,ok,title,why,id,first,turns,faces,distance:Math.round(distance),count:events.length,extra,
     before:aimHit?[aimHit.lo,aimHit.hi]:null,after:[lo,hi],start,hit:aimHit,
     pickups,marginal,hits,damage:null,kill:null,contact:true,mechanics:!!ok,
     ready:!!(mode==='charge'&&aimHit?.charge===3&&aimHit.down),
     counters:log?Object.fromEntries(items.flatMap((o,i)=>o.count?[[o.id,{value:count[i],locked:locked.has(i)}]]:[])):null,
     risk:weakRisk||crystalRisk,crystalRisk, flipped,signature:id+'-'+first, stamp:log?tokens.join('|'):''};
  }
 }
 for(let hop=0;hop<32&&budget>1;hop++){
  let tx=Math.abs(dx)<1e-8?Infinity:((dx>0?R:L)-x)/dx, ty=Math.abs(dy)<1e-8?Infinity:((dy>0?B:T)-y)/dy;
  let t=Math.max(0,Math.min(tx,ty)),side=tx<ty?(dx>0?2:0):(dy>0?3:1),idx=-1,nx=0,ny=0;
  const corner=Math.abs(tx-ty)<.01;
  for(let i=0;i<items.length;i++){
   if(inactive.has(i))continue;
   const e=items[i],k=e.kind;
   if(e.rect){
    const [a,b,c,d]=e.rect;
    const open=k==='box'&&(pierced?e.color==='r':e.color==='b');
    if(open&&(flipped&(1<<i)))continue;
    let sx=(dx>=0?a:c)-x,sy=(dy>=0?b:d)-y;
    let u=Math.abs(dx)<1e-9?-Infinity:sx/dx,w=Math.abs(dy)<1e-9?-Infinity:sy/dy;
    const z=Math.max(u,w);
    if(z<.001||z>=t)continue;
    const px=x+z*dx,py=y+z*dy;
    if(px<a-.001||px>c+.001||py<b-.001||py>d+.001)continue;
    idx=i;t=z;nx=Number(u>w);ny=1-nx;
   }else{
    const px=e.x-x,py=e.y-y,r=k==='mine'&&mineRadius!==null?mineRadius:e.r+(tileKinds.has(k)?0:offset),proj=px*dx+py*dy;
    if(proj<=0||proj-r>t)continue;
    const det=r*r-(px*dy-py*dx)**2;
    if(det<0)continue;
    let z=proj-Math.sqrt(det);
    if(z<-.05){
     // Ignore a starting overlap until the ball exits. Never teleport to a preset.
     if(hop||!tileKinds.has(k)||k==='swap')continue;
     z=.002;
    }
    if(z<.001||z>=t)continue;
    if(k==='mine')nextMineDistance=hop===0&&z===.002?Infinity:Math.abs(px*dy-py*dx);
    idx=i;t=z;nx=(dx*z-px)/r;ny=(dy*z-py)/r;
   }
  }
  if(t>budget)break;
  x+=dx*t;y+=dy*t;budget-=t;distance+=t;
  if(idx===-1){
   if(!first)first=walls[side];
   if(corner){dx=-dx;dy=-dy;weakRisk=true}
   else if(side%2)dy=-dy;else dx=-dx;
   for(const j of corner?[dx>0?0:2,dy>0?1:3]:[side]){
    const face=walls[j],bit=1<<j;
    let note='';
    turns++;
    if(!(seen&bit)){
     seen|=bit;faces++;if(log)note=' · 第 '+faces+' 面';
     let up=false,down=false,localUp=[],localDown=[];
     for(let i=0;i<items.length;i++){
      if(!count[i]||locked.has(i)||--count[i]!==0)continue;
      const e=items[i];
      if(e.kind==='dark'||e.kind==='water'){
       if(e.kind==='dark')up=true;else down=true;
       inactive.add(i);
      }else if(e.kind==='boss')localUp.push(i);
      else localDown.push(i);
      if(log)note+=' · '+e.name+(e.kind==='dark'||e.kind==='boss'?'升防':'降防')+(inactive.has(i)?'並透明':'');
     }
     if(down)def.fill(-1);
     for(const i of localDown)def[i]=-1;
     if(up)def.fill(1);
     for(const i of localUp)def[i]=1;
     if(log&&((up&&(down||localDown.length))||(down&&localUp.length)))note+='（同時以升防為準）';
    }else if(log)note=' · 重複牆面';
    if(mode==='charge'){
     const region=p.puw?p.puw.findIndex(r=>r[0]===face&&x>=r[1]&&x<=r[2]):(face===v.missing?-1:j);
     if(region>=0&&!(puw&(1<<region))){
      puw|=1<<region;charge=Math.min(3,charge+1);if(log)note+=' · 力量壁 ×'+charge;
     }
    }
    record('wall:'+face,log&&('碰'+zh[face]+'牆'+note),!!note&&note!==' · 重複牆面');
    if(mode==='tune'){
     for(let i=0;i<items.length;i++){
      let o=items[i];if(o.kind!=='water'||!locked.has(i))continue;
      const other=o.id==='wl'?'wr':'wl',op=items.findIndex(o=>o.id===other);
      if(op<0||(aim!=='any'&&aim!==other))continue;
      if((p.stage===8?count[i]===3:count[i]<=2)&&inactive.has(op)){
       offer(640,true,'下手卡'+(other==='wl'?'左':'右'),'已鎖'+o.name+'在 '+count[i]+'，另一側已觸發。下回合確認數字再卡。',other)
      }
     }
    }
    if(mode==='snake'&&last?.kind==='snake'&&last.qualified&&last.side===face&&distance-last.dist<56&&!pierced){
     offer(820,true,last.name+'卡牆','降防後碰外側弱點，再切入同側牆縫。',last.id)
    }
    last={kind:'wall',side:face,dist:distance};
   }
   budget*=.966;
  }else{
   const e=items[idx],k=e.kind;
   if(e.rect){
    const pass=k==='box'&&(pierced?e.color==='r':e.color==='b');
    flipped|=1<<idx;
    if(!pass){if(nx)dx=-dx;else dy=-dy;turns++;budget*=.96;if(!first)first='block'}
    record((pass?'pass:':'block:')+e.id,log&&((pass?'穿過':'彈離')+e.name+(k==='box'?'，下手換色':'')));
   }else if(tileKinds.has(k)){
    let label='';
    if(k==='swap'){pierced=!pierced;label=pierced?'改貫通':'改反射'}
    if(k==='sword'){swords++;label='劍板 ×'+swords}
    if(k==='mine'){
     // A visible overlap is not a confirmed pickup. The inner band is a conservative search assumption.
     const pre=[lo,hi],edge=nextMineDistance>8;
     if(edge)marginal++;else{lo=Math.min(4,lo+1);pickups++}
     hi=Math.min(4,hi+1);
     inactive.add(idx);
     record('mine:'+e.id,log&&('雷 '+(Number(e.id.slice(1))+1)+(edge?' 擦邊待核':' 拾取估計')+' · '+held(...pre)+' → '+held(lo,hi)+' 雷'),true,
       log?{before:pre,after:[lo,hi],marginal:edge,offset:Number.isFinite(nextMineDistance)?Math.round(nextMineDistance*10)/10:null}:null);
     continue;
    }
    if(k==='heal'){balloons=Math.min(4,balloons+1);label='持有氣球 '+balloons}
    inactive.add(idx);record(k+':'+e.id,log&&label,true);
   }else{
    if(!first)first='direct';
    if(k==='crystal'&&mode==='dragon'&&def[idx]===-1)crystalRisk=true;
    const down=def[idx]===-1,freeze=count[idx]>0&&!locked.has(idx);
    if(freeze)locked.add(idx);
    const onWeak=e.weak&&Math.hypot(x-e.weak[0],y-e.weak[1])<=e.weak[2]+12;
    const selected=aim==='any'||aim===e.id;
    const gap=last?distance-last.dist:999;
    const hit={id:e.id,lo,hi,down,charge,swords,balloons,weak:!!onWeak,defense:down?'降防':def[idx]===1?'升防':'通常',pierced};
    lastHit=hit;hits++;
    lo=Math.max(0,lo-1);hi=Math.max(0,hi-1);
    let note=log?e.name+(pierced?' · 貫通':' · 反射'):'';
    if(log){
     if(freeze)note+=' · 鎖 '+count[idx];
     if(down)note+=' · 已降防';else if(def[idx]===1)note+=' · 升防中';
     if(onWeak)note+=' · 弱點附近';
     if(charge)note+=' · 消耗 '+charge+' 層';
     note+=' · '+held(hit.lo,hit.hi)+' → '+held(lo,hi)+' 雷';
     if(balloons)note+=' · 回復 1 球';
     if(swords)note+=' · '+swords+' 劍';
    }
    record('enemy:'+e.id,note,true,log?{...hit,before:[hit.lo,hit.hi],after:[lo,hi]}:null);
    if((mode==='clear'&&k==='hard')||(mode==='limit'&&['hard','soft'].includes(k))){
     const valid=(mode==='limit'||down)&&pierced===(k==='soft');
     if(valid){good.add(e.id);inactive.add(idx)}
     const hardLeft=mode==='limit'&&items.some((o,j)=>o.kind==='hard'&&!inactive.has(j));
     const progress=v.goal==='step'&&good.size>0&&(mode==='clear'||!hardLeft||[...good].some(id=>id.startsWith('h')));
     const why=mode==='clear'&&pierced?'貫通碰硬梆梆會減速，這一碰不計清怪。':!down&&mode==='clear'?'這一碰尚未降防。':'擊種不合，需先換型。';
     if(valid||!good.size)offer(100+good.size*240+(mode==='limit'&&!hardLeft?95:0),good.size===need||progress,good.size+' / '+need+' 隻',valid?'可碰到 '+good.size+' / '+need+' 隻符合條件的限制怪。'+(good.size<need?'先處理這一批，再更新剩餘敵人。':'確認實際退場後再換階段。'):why,'hits'+[...good].sort().join(''));
    }
    if(mode==='pair'&&(k==='hard'||k==='zombie')){
     const group=e.id[1], name=group==='u'?'上組':'下組';
     if(aim==='any'||aim===group){
      const ok=down&&!pierced&&last?.group===group&&last.valid&&last.id!==e.id&&gap<75;
      offer(ok?710:down?350:100,!!ok,name+(ok?'夾擊':'接觸'),ok?'降防後連續碰到同組兩隻。':pierced?'貫通接觸不能當作反射夾擊。':down?'尚未連續夾到同一組。':'降防尚未生效，先核對天使倒數。',group);
     }
    }
    if(mode==='charge'&&k==='boss'){
     // Three active zones, defense down and a mine at this attack, not at launch.
     const ready=down&&charge===3,ok=ready&&hit.lo>0;
     const why=!down?'命中時未降防，檢查哪一方最後觸發。':charge<3?'還缺 '+(3-charge)+' 層力量壁。':ok?'降防、三層力量壁齊備，帶雷命中。':hit.hi===0?'三層已齊，但命中前無雷。先補雷或減少途中撞敵。':'三層已齊，命中前持雷未確定。確認起手數量與拾雷點。';
     offer(100+charge*145+(down?220:0),ok,'力量壁 ×'+charge,why,'boss');
    }
    if(mode==='dragon'&&k==='dragon'){
     const swordOK=p.stage!==7||swords>0;
     if(down&&onWeak&&swordOK&&!balloons){good.add(e.id);inactive.add(idx)}
     const ok=good.size===2;
     offer(good.size*320+swords*25+(down?30:0),ok,'翠龍 '+good.size+' / 2',ok?'同手降防後碰到雙弱點，仍要確認兩隻都退場。':!swordOK?'先踩劍板，再碰兩隻已降防翠龍的弱點。':balloons?'帶氣球會替翠龍補血，這一擊未計入。':'尚未同手打到兩個已降防的弱點。',good.size===2?'both':e.id)
    }
    if(mode==='crystal'&&k==='crystal'&&selected){
     const heal=v.style==='heal',ok=heal?balloons>0&&!down:down&&swords>0&&!balloons;
     offer(100+(heal?balloons*140+(!down?70:0)-swords*40:swords*74+(down?250:0)),ok,e.name+(heal?'補血':' ×'+swords+' 劍'),heal?(ok?'已帶氣球碰到未降防水晶，留意隊友消耗。':'需保留氣球並避免先降防。'):(ok?'踩劍板後命中降防水晶，注意水晶剩餘血量。':!down?'水晶還沒降防。':balloons?'持有氣球會替水晶補血。':'還沒踩劍板。'),e.id)
    }
    if(mode==='snake'&&k==='snake'&&selected){
     const qualified=down&&onWeak;
     const ok=qualified&&(pierced||(last?.kind==='wall'&&last.side===e.side&&gap<56));
     offer((down?260:40)+(onWeak?140:0),!!ok,e.name+(pierced?'貫通':'弱點'),ok?'已降防，從外側碰到弱點。':!down?'銀河龍未降防，檢查鎖定與升防先後。':!onWeak?'已降防，但還沒打中外側弱點。':'已接觸弱點，尚未形成卡牆。',e.id)
    }
    if(mode==='tune'&&k==='water'&&freeze&&(aim==='any'||aim!==e.id)){
     const ready=p.stage===8?count[idx]===3:count[idx]<=2;
     offer(ready?400:30,false,'鎖定 '+count[idx],ready?'已鎖住一側，另一側尚未歸零。':'鎖定的數字未達調整目標。',e.id)
    }
    if(mode==='gap'&&(k==='boss'||k==='water')){
     const id=k==='water'?e.id:last?.id;
     const side=id==='wl'?'左':'右', bossIdx=items.findIndex(i=>i.kind==='boss');
     const pair=(k==='boss'&&last?.kind==='water'||k==='water'&&last?.kind==='boss')&&gap<63;
     if(pair&&(aim==='any'||id===aim)){
      const reflected=!pierced&&!last.hit.pierced;
      const ok=reflected&&def[bossIdx]===-1;
      offer(740+(v.weak===(id==='wl'?'left':'right')?170:0),ok,side+(reflected?'側夾擊':'側接觸'),ok?'一側天使已透明，從另一側以反射連碰兩個目標。':!reflected?'需要以反射連碰兩個目標。':'夾到位置，但目標還沒降防。',id,'',k==='boss'?hit:last.hit);
     }else if(k==='boss')offer(down?300:45,false,'碰到本體',down?'有降防，但尚未夾住實體天使。':'還沒降防，建議先調天使倒數。',e.id)
    }
    last={hit,id:e.id,name:e.name,group:e.id[1],kind:k,side:e.side,dist:distance,valid:down&&!pierced,qualified:selected&&down&&onWeak};
    balloons=Math.max(0,balloons-1);charge=0;puw=0;
    if(!pierced){let dot=dx*nx+dy*ny;if(Math.abs(dot)<.085)weakRisk=true;dx-=2*dot*nx;dy-=2*dot*ny;turns++}
    budget*=((k==='hard'&&pierced)||(k==='soft'&&!pierced)) ? .12 : pierced ? .69 : .865;
    if(best?.ok&&(['pair','gap','dragon'].includes(mode)||(['limit','clear'].includes(mode)&&good.size===need)))break;
   }
  }
  if(best?.ok&&['snake','charge','tune'].includes(mode))break;
  x+=dx*.003;y+=dy*.003;
 }
 if(log)return {best,points,events,tokens};
 return best;
}
function recommend(p,s){
 const env=setup(p,s);
 if(env.issue)return {routes:[],notice:env.issue};
 const accepts=a=>s.sector==='any'||Number(s.sector)===Math.round(a/45)%8;
 const entry=f=>s.entry==='any'||s.entry===f||(s.entry==='bank'&&walls.includes(f));
 const pool=[],visited=new Set();
 function test(t){
  t=(t+3600)%3600;
  if(!accepts(t/10)||visited.has(t))return;
  visited.add(t);
  const b=trace(env,t/10);
  if(b&&entry(b.first))pool.push(b);
 }
 for(let t=0;t<3600;t+=5)test(t);
 const sort=(a,b)=>b.score-a.score;
 pool.sort(sort);
 const seeds=new Set();
 for(const b of pool.slice()){
  const bin=Math.floor(b.angle/12);if(seeds.has(bin))continue;
  seeds.add(bin);for(let i=-6;i<=6;i++)test(Math.round(b.angle*10)+i);
 }
 if(!pool.some(b=>b.ok)&&['gap','dragon','charge','pair','snake','clear','limit'].includes(p.mode)){
  for(let t=0;t<3600;t+=(p.mode==='clear'?1:2))test(t)
 }
 pool.sort(sort);
 const shortlist=[],bins={};
 for(const r of pool){
  const bin=Math.floor(r.angle/9);
  if((bins[bin]||0)>=3)continue;
  bins[bin]=(bins[bin]||0)+1;
  const trial=trace(env,r.angle,true),result=trial.best;
  const tight=p.mode==='charge'&&r.ok&&result.pickups?trace(env,r.angle,true,0,1,8).best:null;
  const sameHits=b=>b?.stamp.split('|').filter(e=>!e.startsWith('mine:')).join('|');
  const dependsOnPickup=!!(p.mode==='charge'&&r.ok&&result.pickups&&(!tight?.ok||sameHits(tight)!==sameHits(result)));
  const stable=!!r.ok&&!dependsOnPickup&&[[-.2,0],[.2,0],[0,-1],[0,1],[0,0,.95],[0,0,1,1,0],[0,0,1,-1,0],[0,0,1,0,1],[0,0,1,0,-1]].every(([delta,o,scale,x,y])=>{
   let trialEnv=env;
   if(x||y){
    const ball={x:s.ball.x+x,y:s.ball.y+y},[l,t,rt,bt]=s.bounds;
    if(ball.x<l||ball.x>rt||ball.y<t||ball.y>bt)return false;
    trialEnv={...env,s:{...s,ball}};
   }
   const b=trace(trialEnv,r.angle+delta,true,o,scale).best;
   return b?.ok&&!b.risk&&b.id===r.id&&b.stamp===result.stamp
  });
  shortlist.push({...r,stable,trial,dependsOnPickup,score:r.score+(stable&&!r.risk?1900:0)});
 }
 shortlist.sort(sort);
 const routes=[],used=[];
 for(let pass=0;pass<2&&routes.length<4;pass++)for(const r of shortlist){
  if(routes.length===4)break;
  if(used.some(z=>Math.min(Math.abs(z.angle-r.angle),360-Math.abs(z.angle-r.angle))<(pass?12:27)||(!pass&&z.first===r.first&&z.id===r.id)))continue;
  used.push(r);
  const {best:b,points,events,tokens}=r.trial;
  const first=walls.includes(b.first)?'先撞'+zh[b.first]+'牆':b.first==='direct'?'先碰敵':'先碰方塊';
  const ok=b.ok&&r.stable&&!env.inside&&!b.risk;
  const noMine=b.ready&&!b.ok;
  const status=r.dependsOnPickup?'拾雷先後待核':noMine?(b.before[1]===0?'回撞無雷':'持雷待確認'):ok?'路線條件符合':b.crystalRisk?'水晶風險':b.ok?'邊界敏感':'部分路線';
  const why=b.crystalRisk?'途中會打到降防水晶，有提前破壞的風險。':env.inside?'起點與估計判定重疊，請確認球心或取消已退場的物件。':b.ok&&!ok?'起點、角度、碰撞或腳程的小變化可能改變結果。':'';
  const trimmed=events.slice(0,b.count);
  const changed=env.items.filter((e,i)=>e.kind==='box'&&(b.flipped&(1<<i))).map(e=>e.name[0]);
  const doubtful=r.dependsOnPickup||b.risk||env.inside||b.ok&&!r.stable;
  routes.push({angle:b.angle,ok,status,title:b.title,detail:first+' · '+status,action:first+'，'+(r.dependsOnPickup?'拾雷與撞敵先後對判定範圍敏感。':b.why),
   summary:(why||((b.ok?'已達這手的路線條件':'僅達部分條件')+'。'+(changed.length?changed.join('、')+'方塊下一手換色。':'')+'請按實際結果更新盤面。')),
   risk:(b.marginal?'擦邊雷只計入可能上限。':'')+'僅推算至標示終點，火力與實際擊殺待證。',
   inventory:{initial:b.start,atTarget:b.before,remaining:b.after,pickups:b.pickups,marginal:b.marginal,target:b.hit?.id},
   assessment:{contact:env.inside?null:b.contact,mechanics:doubtful||b.ready&&b.before[0]===0&&b.before[1]>0?null:b.mechanics,damage:null,kill:null},
   sequence:tokens.slice(0,b.count),
   layers:[{name:'接觸順序',caption:(s.values.shot==='pierce'?'貫通':'反射')+'起手 · '+b.faces+' 面外牆 · 約 '+b.distance+' 格',color:'#ffdf54',points:points.slice(0,b.count+1),events:trimmed}]});
 }
 return {routes,notice:routes.length?'':'目前條件下找不到接觸目標的角度。請放寬方向、核對物件或調整腳程。'};
}
window.QuestModel={objects,recommend,shotHint,replay:(p,s,a)=>trace(setup(p,s),a,true)};
})();
