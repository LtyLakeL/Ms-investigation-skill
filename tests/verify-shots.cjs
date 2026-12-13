// Counterfactuals on fixed boards. Passing is not evidence of real damage or kills.
'use strict';
const assert = require('node:assert/strict');
for (const file of ['engine', 'stages', 'boards-early', 'boards-late', 'stage-calibration'])
  require('../src/philosophia/' + file + '.js');
const {RouteEngine: light, RouteStages, RouteCalibration, RouteBoardsEarly, RouteBoardsLate} = globalThis;
const boards = RouteCalibration.apply({...RouteBoardsEarly, ...RouteBoardsLate});
const fire = require('../src/abpisher/engine.js');
const fireData = require('../src/abpisher/site.json');
const {M: water, state: waterState, data: waterData} = require('../src/water-ex/test.cjs');
const modes = ['reflect', 'pierce'];
const counts = {};
function check(name, mode, list, passed) {
  const stats = counts[name + '/' + mode] ??= {cases:0, withRoutes:0, withMatch:0};
  stats.cases++;
  assert(list.length, name + '/' + mode + ' needs a comparison route');
  assert(list.every(r => Number.isFinite(r.angle)));
  stats.withRoutes++;
  if (list.some(passed)) stats.withMatch++;
}
for (const p of RouteStages.phases) {
  const b = boards[p.id === '8-eyes' ? '8-link' : p.id] ?? boards[p.board];
  const omit = ['6-eyes', '1-remaining', '2-dolls'].includes(p.id);
  const entities = b.entities.filter(e => !omit || e.targetGroup !== 'zombie').map(e =>
    e.targetGroup && ['mob','fenrir'].includes(e.type) ? {...e,target:!!p.targetGroups?.includes(e.targetGroup)} : e);
  if (p.id === '6-eyes') entities.push(boards['6-link'].entities.find(e => e.type === 'boss'));
  const ball = p.opening ? {x:144,y:390} : b.defaultBall ?? (p.board === 2 ? {x:90,y:78} : {x:145,y:92});
  for (const mode of modes) {
    const state = {mode, ball, entities, bounds:b.bounds ?? {left:12,right:348,top:65,bottom:430},
      initialMines:2, chargeMarks:b.chargeMarks, pace:'standard', sourceAspect:b.imageHeight / b.imageWidth};
    const {candidates} = light.recommend(state,p);
    check('light',mode,candidates,c => c.goalMet);
    for (const c of candidates) {
      assert.equal(c.hitRetention,mode === 'reflect' ? .94 : .85);
      if (mode === 'reflect') {
        assert(!c.events.some(e => e.type === 'weakpoint_contact' && e.internal));
        if (['adds','bossBook'].includes(p.goal)) assert(!c.goalMet,p.id);
      }
    }
  }
}
// Same shot, one target between the ball and the book.
const line = {ball:{x:30,y:180},bounds:{left:12,right:348,top:50,bottom:420},initialMines:3,
  shotDistance:215,entities:[{id:'mob',type:'mob',x:100,y:180,r:10},
    {id:'book',type:'book',x:185,y:180,r:23},{id:'core',type:'weakpoint',parentId:'book',internal:true,x:185,y:180,r:5}]};
const [bank,through] = modes.map(mode => light.trace({...line,mode},{goal:'adds',requiredMines:2,minTargetHits:1},0));
assert.equal(bank.events[1].type,'bounce');
assert.equal(through.events[1].type,'book_contact');
assert(through.goalMet && !bank.goalMet);

function init(p, data, shot) {
  const values = Object.fromEntries([...data.controls,...p.controls].map(c=>[c.key,c.options[0][0]]));
  values.shot = shot;
  return {ball:{x:p.start[0],y:p.start[1]},values,entry:'any',sector:'any',
    shown:p.entities.filter(e=>e.on!==false).map(e=>e.id),bounds:p.bounds.slice()};
}
for (const p of fireData.phases) for (const shot of modes) {
  const s=init(p,fireData,shot);
  const {routes}=fire.recommend(p,s);
  check('fire',shot,routes,r=>r.ok);
  for (const r of routes) {
    assert.equal(r.layers.length,2);
    const first=fire.simulate(p,s,r.angle);
    const hard=p.entities.filter(e=>e.role==='hard');
    if (shot==='pierce') for (const e of hard) assert(!first.body.removed.has(e.id));
    // Body removal may differ. With an identical post-body board, the cannon must not.
    const alt={...s,values:{...s.values,shot:shot==='reflect'?'pierce':'reflect'}};
    const obs=fire.objects(p,s.values).filter(e=>s.shown.includes(e.id));
    assert.deepEqual(fire.trace(p,alt,r.angle,obs,true,first.body.removed).events,first.gun.events);
  }
}
const b5=fireData.phases.find(p=>p.id==='B5');
const obstacle={id:'dummy',r:15,x:b5.start[0]+45,y:b5.start[1],role:'hard',name:'測試硬梆梆'};
const [bounced,slowed]=modes.map(m=>fire.trace(b5,init(b5,fireData,m),0,[obstacle],false));
assert(bounced.removed.has('dummy') && !slowed.removed.has('dummy'));
assert(slowed.travelled < bounced.travelled);
assert(bounced.points[2].x < bounced.points[1].x && slowed.points[2].x > slowed.points[1].x);

for (const p of waterData.phases) for (const shot of modes) {
  const s=waterState(p);
  s.values.shot=shot;
  const {routes}=water.recommend(p,s);
  check('water',shot,routes,r=>r.ok);
  if (shot==='pierce' && ['n1','n1g','n2'].includes(p.id)) assert(routes.every(r=>!r.ok));
  for (const r of routes) {
    let pierced=shot==='pierce';
    for (const [i,token] of r.sequence.entries()) {
      if (token.startsWith('swap:')) pierced=!pierced;
      if (token.startsWith('enemy:')) {
        const f=r.layers[0].events[i].facts;
        assert.equal(f.pierced,pierced,p.id);
        assert.deepEqual(f.after,f.before.map(n=>Math.max(0,n-1)));
      }
    }
  }
}
assert.equal(Object.values(counts).reduce((n,c)=>n+c.cases,0),92);
console.log(counts);
