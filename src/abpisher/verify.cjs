// Run with Node. The replay windows start at cannon launch, after the player has moved.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {phases}=require('./site.json'),model=require('./engine.js');
const get=id=>phases.find(p=>p.id===id);
function init(p,x=p.start[0],y=p.start[1]){
  return {ball:{x,y},bounds:[...p.bounds],entry:'any',sector:'any',shown:p.entities.map(o=>o.id),
    values:{distance:'standard',plan:'full',shot:'reflect',focus:'any'}}
}
const summary={examples:0,comparisons:0,partialOnly:0,sectors:Array(8).fill(0),replay:[]};
const allAngles=new Set();
for(const p of phases){
  const s=init(p);
  const angles=new Set();
  for(const [x,y] of [p.start,[141,184],[304,339],[50,366],[194,215]]){
    const state=init(p,x,y),a=model.recommend(p,state);
    if(x===p.start[0]&&y===p.start[1]){assert(a.routes.length>=2,p.id);summary.examples++}
    if(!a.routes.some(r=>r.ok))summary.partialOnly++;
    summary.comparisons++;
    if(a.routes.length){angles.add(a.routes[0].angle);summary.sectors[Math.round(a.routes[0].angle/45)%8]++}
    for(const r of a.routes){
      allAngles.add(r.angle);
      assert(r.angle>=0&&r.angle<360);
      const raw=model.simulate(p,state,r.angle);
      assert.equal(r.ok,raw.ok);
      for(const layer of r.layers){
        assert.deepEqual(layer.points[0],state.ball);
        for(const t of layer.points){
          assert(Number.isFinite(t.x)&&Number.isFinite(t.y));
          assert(t.x>=state.bounds[0]-.02&&t.y>=state.bounds[1]-.02&&t.x<=state.bounds[2]+.02&&t.y<=state.bounds[3]+.02)
        }
      }
      assert(raw.gun.walls.length<=7);
      if(r.ok){
        assert(raw.dmg&&raw.location&&!raw.unopened.length&&raw.count>=4);
        if(['seal','zombies'].includes(p.kind))assert.equal(raw.gun.hit.id,'bit');
        if(p.kind==='clown')assert(!raw.reverse);
      }
    }
  }
  assert(angles.size>1,p.id+' static result');
  for(const entry of ['direct','bank','left']){
    for(const r of model.recommend(p,{...s,entry}).routes){
      const event=r.layers[0].events[0].type;
      assert(entry==='direct'?event.startsWith('touch:'):entry==='bank'?event.startsWith('wall:'):event==='wall:left')
    }
  }
}
assert(summary.sectors.every(n=>n>0));assert(allAngles.size>30);
const b5=get('B5'),s=init(b5);
const remove=(s,cb)=>({...s,shown:s.shown.filter(cb)});
assert.equal(model.recommend(b5,remove(s,k=>k!=='bit')).routes.length,0);
assert(model.recommend(b5,remove(s,k=>!k.startsWith('hard'))).routes.every(r=>!r.ok));
assert(model.recommend(b5,{...s,values:{...s.values,shot:'pierce'}}).routes.every(r=>!r.ok));
for(let n=0;n<8;n++){
  const v=model.recommend(b5,{...s,sector:String(n)});
  assert(v.routes.length>0);assert(v.routes.every(r=>Math.round(r.angle/45)%8===n))
}
const through=model.trace(b5,s,0,[],true);
assert.equal(through.walls.length,7);assert.equal(through.drop,true);assert.equal(through.events.at(-1).type,'exit');
const obstacle={id:'dummy',r:15,x:s.ball.x+45,y:s.ball.y,role:'obstacle',name:'測試障礙'};
const blocked=model.trace(b5,s,0,[obstacle],true);
assert.equal(blocked.hit.id,'dummy');assert.equal(blocked.walls.length,0);
const left=model.objects(get('B1'),{side:'left'}).find(e=>e.id==='boss');
assert.equal(left.x,34);assert.equal(left.weak[0],35);
const b8=get('B8a'),short=init(b8,270,240);
assert(model.recommend(b8,short).routes.every(r=>!r.ok),'Cannot mark incomplete sealed pair as solved');
const obsFile=process.argv[2]||path.join(__dirname,'../abpisher-research/shots.jsonl');
const rows=fs.existsSync(obsFile)?fs.readFileSync(obsFile,'utf8').trim().split(/\r?\n/).map(JSON.parse):[];
// Manual center estimates in the original videos. Origin at muzzle, second sample before first bounce.
// Registration uses the board width and the midpoint between the two circular floor markers.
for(const [id,first,last,x,y,x2,y2,cx,cy,width,expected] of [
 ['t5a',14,23,307,449,483,395,295,549,590,['right','top','left','right']],
 ['j5a',16,19,205,507,45,462,360,531,710,['left','right','top','left','right']]
]){
  const angle=-Math.atan2(y2-y,x2-x)*180/Math.PI,ball={x:180+(x-cx)*360/width,y:261+(y-cy)*360/width};
  const afterClear=b5.entities.filter(e=>e.role!=='hard');
  function replay(a){
    const ray=model.trace(b5,{...s,ball},a,afterClear,true);
    return {walls:ray.walls,firstObject:ray.hit?.id||null}
  }
  const observed=rows.find(r=>r.id===id),out=replay(angle);
  const tokens=[...expected.map(k=>'wall:'+k),'blast:center'];
  if(rows.length)assert.deepEqual(observed.events,tokens);
  assert.deepEqual(out.walls,expected);assert.equal(out.firstObject,'bit');
  summary.replay.push({id,first,last,ball,angle,expected:tokens,simulated:out,
    deltaMinusHalf:replay(angle-.5),deltaPlusHalf:replay(angle+.5)})
}
console.log(JSON.stringify(summary,null,2));
