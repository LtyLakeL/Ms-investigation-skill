const assert = require("node:assert/strict");

require("./engine.js");
require("./stages.js");
require("./boards-early.js");
require("./boards-late.js");

const { RouteEngine, RouteStages, RouteBoardsEarly, RouteBoardsLate } = globalThis;
const bounds = { left: 12, right: 348, top: 50, bottom: 420 };
const phase = { goal: "adds", requiredMines: 2, minTargetHits: 1 };
const entities = [
  { id: "mob", type: "mob", x: 100, y: 190, r: 10 },
  { id: "book", type: "book", x: 185, y: 180, r: 23 },
  { id: "core", type: "weakpoint", parentId: "book", internal: true, x: 185, y: 180, r: 5 },
];
const state = { mode: "pierce", initialMines: 3, bounds, entities, shotDistance: 290 };
const trace = (settings, goal = phase, angle = 0) => RouteEngine.trace({ ...state, ...settings }, goal, angle);

const graze = trace({ ball: { x: 30, y: 199 } });
assert.equal(graze.goalMet, false);
assert.equal(graze.events.find((event) => event.type === "book_contact").mines, 2);
assert(!graze.events.some((event) => event.type === "weakpoint_contact"));
assert(graze.distance > graze.events.at(-1).at);

const center = trace({ ball: { x: 30, y: 180 } });
assert.equal(center.goalEvent.type, "weakpoint_contact");
assert.equal(center.goalEvent.parentId, "book");
const core = center.events.find((event) => event.type === "weakpoint_contact");
assert.equal(core.bodyMines, 2);
assert.equal(core.mines, 1);
assert.deepEqual([core.minesAfterAtLeast, core.minesAfterAtMost], [0, 1]);

// Changing initial stock or a single floor mine must change the same trace.
const pickupSettings = { ball: { x: 30, y: 180 }, initialMines: 2,
  entities: [...entities, {id:"mine-1", type:"mine", x:62, y:180, r:8}] };
assert(!trace({...pickupSettings,entities}).goalMet);
const supplied = trace(pickupSettings);
assert(supplied.goalMet);
const supply = supplied.events[0], bookHit = supplied.events[supplied.bookIndex];
assert.equal(supply.type,"mine_pickup");
assert.deepEqual([supply.minesBeforeAtLeast,supply.minesBeforeAtMost,supply.mines],[2,2,3]);
assert.deepEqual([bookHit.mines,bookHit.minesAfterAtLeast,bookHit.minesAfterAtMost],[2,1,1]);
const uncertain = trace({...pickupSettings,initialMines:null});
assert(!uncertain.goalMet);
const item = uncertain.events[0];
assert.deepEqual([item.minesBeforeAtLeast,item.minesBeforeAtMost,item.minesAtLeast,item.minesAtMost],[0,4,1,4]);
assert.equal(trace({...pickupSettings,initialMines:4}).events[0].mines,4);

const noWeak = trace({ ball: { x: 30, y: 180 }, entities: entities.slice(0, 2) });
assert(!noWeak.goalMet);
const noSweep = trace({ ball: { x: 30, y: 180 }, canCollectMines: false });
assert(!noSweep.goalMet && noSweep.events.find((event) => event.id === "book").mines === 0);

const stageOne = RouteStages.get("1-remaining");
const oneTargetAndBook = { ball: { x: 30, y: 180 }, entities: entities.slice(0, 2) };
const leftOne = trace({ ...oneTargetAndBook, initialMines: 2 }, stageOne);
assert(!leftOne.goalMet);
assert.equal(leftOne.events.find((event) => event.type === "book_contact").mines, 1);
const leftTwo = trace({ ...oneTargetAndBook, initialMines: 3 }, stageOne);
assert.equal(leftTwo.goalEvent.type, "book_contact");
assert.equal(leftTwo.events.find((event) => event.type === "book_contact").mines, 2);
assert(!trace({ ...oneTargetAndBook, initialMines: null }, stageOne).goalMet);
const bookFirst = trace({ ...oneTargetAndBook, initialMines: 4,
  entities: [{ ...entities[0], x: 185 }, { ...entities[1], x: 100 }] }, stageOne);
assert(!bookFirst.goalMet && bookFirst.events[0].type === "book_contact");
assert(!trace({ ball: { x: 30, y: 199 } }, stageOne).goalMet);

const travelState = { ball: { x: 180, y: 310 }, entities: [], shotDistance: 300, activeWalls: ["top"] };
const outside = trace({ ...travelState, chargeSpans: { top: [30, 100] } }, { goal: "targets" }, 90).events[0];
const inside = trace({ ...travelState, chargeSpans: { top: [150, 200] } }, { goal: "targets" }, 90).events[0];
assert.deepEqual([outside.type, outside.charged, outside.chargeModel], ["bounce", false, "configured_span"]);
assert.deepEqual([inside.type, inside.charged, inside.chargeModel], ["bounce", true, "configured_span"]);
assert.equal(trace(travelState, { goal: "targets" }, 90).events[0].chargeModel, "full_face_assumption");

const metric = trace({ ...travelState, ball: { x: 80, y: 150 }, sourceAspect: 448 / 360 * 1.25, activeWalls: [] }, { goal: "targets" }, 45);
assert.equal(metric.events[0].side, "top");
assert.equal(metric.events[0].x, 205);

const stageTwo = RouteStages.get("2-zombies");
const realLayout = RouteBoardsEarly[2];
const demo = {
  ball: { x: 90, y: 78 }, mode: "pierce", strength: 77, initialMines: 4,
  bounds: { left: 12, right: 348, top: 65, bottom: 430 },
  entities: realLayout.entities.map((entity) => ({ ...entity, target: entity.type === "mob" ?
    stageTwo.targetGroups.includes(entity.targetGroup) : undefined })),
};
assert(!RouteEngine.trace(demo, stageTwo, 51).goalMet);
assert(RouteEngine.recommend(demo, stageTwo).candidates.some((route) => route.goalMet));
const sourceScaled = RouteEngine.recommend({ ...demo, sourceAspect: realLayout.imageHeight / realLayout.imageWidth }, stageTwo);
assert(sourceScaled.candidates.some((route) => route.goalMet));
const oneLeft2 = {...demo,entities:demo.entities.filter(e=>e.id!=="zombie-bottom")};
const single2 = RouteEngine.recommend(oneLeft2, stageTwo);
assert.equal(single2.status,"ready");
assert(single2.candidates.some(r=>r.goalMet && r.targetHits===1 && r.goalEvent.type==="weakpoint_contact"));
assert.equal(RouteEngine.recommend({...oneLeft2,entities:oneLeft2.entities.filter(e=>e.id!=="zombie-top")},stageTwo).status,"incomplete");

const bookStages = RouteStages.phases.filter((stage) => stage.goal === "adds" || stage.goal === "bossBook");
assert.equal(bookStages.length, 14);
assert.equal(bookStages.filter((stage) => stage.requiresBookWeakpoint).length, 5);
for (const stage of RouteStages.phases) {
  const result = RouteEngine.recommend(RouteStages.makeExample(stage.id), stage);
  assert.equal(result.status, "ready", stage.id);
  if (bookStages.includes(stage)) {
    assert.equal(stage.requiredMines, 2, stage.id);
    assert(result.candidates.some((route) => route.goalMet), stage.id);
    for (const route of result.candidates.filter((candidate) => candidate.goalMet)) {
      const finish = route.goalEvent;
      const book = route.events.findLast((event) => event.type === "book_contact" &&
        event.id === (finish.parentId ?? finish.id) && event.at <= finish.at);
      assert(book.minesAtLeast >= 2, stage.id);
    }
  }
}
assert.equal(Object.keys({ ...RouteBoardsEarly, ...RouteBoardsLate }).length, 13);
console.log(`Collision checks passed; all ${bookStages.length} book phases require 2 mines; ${RouteStages.phases.length} phases ready.`);

// On the second shot, only enemies already linked at the book share that hit.
const opening = RouteStages.get("1-zombies");
// Preserve these legacy angle fixtures. Current calibration is exercised below
// with the actual board data and in verify-replay.cjs.
const currentB1 = RouteBoardsEarly[1];
const b1 = {...currentB1,entities:currentB1.entities.map(e=>({...e,r:
  e.type==="mine" ? e.r : e.id.startsWith("gotham-") ? (/top|bottom/.test(e.id)?27:26) : 25}))};
const second = {
  ...demo, plan: "auto", ball: {x:144,y:390}, sourceAspect:b1.imageHeight/b1.imageWidth,
  entities: b1.entities.map(e => ({...e, target:e.targetGroup === "zombie" || e.type !== "mob"}))
};
const openingRun = RouteEngine.recommend(second, opening);
const main = openingRun.candidates[0];
assert(main.goalMet && main.objectiveMet && !main.fallback);
assert.equal(main.opening.zombies,2);
assert.deepEqual(main.opening.covered.slice().sort(),["zombie-left","zombie-right"]);
assert.equal(main.shareCount,3);
assert.equal(main.opening.sweepCandidate,false);
assert(openingRun.candidates.every(c=>!c.cornerAim && c.goalMet && c.bookIndex!=null));
const justZombies = {...second, entities:second.entities.filter(e => e.targetGroup !== "gotham")};
const finishAll = RouteEngine.recommend(justZombies,opening).candidates[0];
assert(finishAll.opening.sweepCandidate && finishAll.objectiveMet);
assert.equal(finishAll.opening.live,2);
assert.equal(finishAll.observedClear,null);
// Controlled comparison: same 2P input, only two Gothams removed after 1P.
const longSecond = {...second, strength:125};
const partial2P = RouteEngine.trace(longSecond, opening, 136.25);
assert.deepEqual(partial2P.opening.missed.slice().sort(), ["gotham-left","gotham-right"]);
assert.equal(partial2P.opening.covered.length,4);
assert(partial2P.goalMet && !partial2P.opening.sweepCandidate && partial2P.objectiveMet);
const fourLive = {...longSecond, entities:second.entities.filter(e=>!["gotham-left","gotham-right"].includes(e.id))};
const sweep2P = RouteEngine.trace(fourLive, opening, 136.25);
assert.equal(sweep2P.opening.live,4);
assert.deepEqual(sweep2P.opening.covered,partial2P.opening.covered);
assert(sweep2P.opening.sweepCandidate && sweep2P.objectiveMet && !sweep2P.fallback);
assert.equal(sweep2P.shareCount,5);
assert.equal(sweep2P.finishMinesMin,3);
assert.equal(sweep2P.observedClear,null);
const repeat = RouteEngine.trace({...second,strength:125},opening,61.25);
assert(!repeat.goalMet && repeat.opening.covered.length === 4);
assert.equal(repeat.events.find(e=>e.type === "book_contact").minesAtLeast,1);
assert(repeat.events.some(e => e.repeat));
assert(repeat.events.filter(e=>e.shareCount).every(e=>new Set(e.linkedIds).size === e.shareCount));
// No fixed opener or forced upper-right comparison, even on old exported settings.
for(const plan of ["setup","second"]) {
  const legacy = RouteEngine.recommend({...second,plan},opening);
  assert.deepEqual(legacy.candidates.map(c=>c.angle),openingRun.candidates.map(c=>c.angle));
}
const standard = {...second,pace:"standard"};
const comparison = RouteEngine.recommend(standard,opening);
assert.equal(comparison.shotDistance,2300);
assert(new Set(comparison.candidates.map(c=>c.approach)).size>=2);
assert(new Set(comparison.candidates.map(c=>c.sector)).size>=2);
assert(comparison.candidates.every(c=>c.goalMet && c.bookIndex!=null));
assert(comparison.candidates.some(c=>c.approach==="direct"));
assert(comparison.candidates.some(c=>c.approach==="bottom" && c.strategy==="zombies"));
assert.equal(RouteEngine.trace(second,opening,136.25).bookIndex,null);
assert(RouteEngine.trace(standard,opening,136.25).goalMet);
for (const c of comparison.candidates) {
  const short=RouteEngine.trace({...standard,shotDistance:c.travel.budget*.8},opening,c.angle);
  assert.equal(short.events.some(e=>e.type==="book_contact" && e.at===c.events[c.bookIndex].at),c.travel.shorterReaches);
}
for (const entry of ["top","bottom","left","right","direct","bank"]) {
  const result=RouteEngine.recommend({...standard,entry},opening);
  assert(result.candidates.length>0);
  assert(result.candidates.every(c=>entry==="bank" ? ["top","bottom","left","right"].includes(c.approach) : c.approach===entry));
}
for (let sector=0;sector<8;sector++) {
  const result=RouteEngine.recommend({...standard,sector:String(sector)},opening);
  assert(result.candidates.length>0);
  assert(result.candidates.every(c=>c.sector===sector && c.bookIndex!=null));
}
const blocked=RouteEngine.recommend({...standard,sector:2,entry:"bottom"},opening);
const userStart={...standard,ball:{x:290,y:399},initialMines:null};
const conditional=RouteEngine.recommend(userStart,opening);
assert(conditional.candidates.every(c=>!c.goalMet && c.bookIndex!=null));
assert(conditional.candidates.some(c=>c.approach==="bottom" && c.validStartingMines.includes(3)));
for (const c of conditional.candidates) {
  const allowed = [0,1,2,3,4].filter(initialMines=>{
    const fixed=RouteEngine.trace({...userStart,initialMines},opening,c.angle);
    return fixed.goalMet && fixed.events[fixed.bookIndex].at===c.events[c.bookIndex].at;
  });
  assert.deepEqual(c.validStartingMines,allowed);
}
const threeMines=RouteEngine.recommend({...userStart,initialMines:3},opening).candidates[0];
assert(threeMines.goalMet && threeMines.approach==="bottom" && threeMines.finishMinesMin===2);
assert.equal(blocked.status,"unreachable");
assert.equal(blocked.candidates.length,0);
assert.equal(RouteEngine.recommend({...oneTargetAndBook,shotDistance:90},stageOne).status,"unreachable");
for (const settings of [{mode:"reflect"},{canCollectMines:false}]) {
  const partial=RouteEngine.recommend({...standard,...settings},opening);
  assert(partial.candidates.length>0 && partial.candidates.every(c=>!c.goalMet && c.bookIndex!=null && c.displayIndex===c.bookIndex));
}
const higher = RouteEngine.trace({...longSecond,ball:{x:144,y:365}}, opening, 60.5);
assert(higher.goalMet && !higher.opening.sweepCandidate && higher.finishMinesMin===2);
assert.deepEqual(higher.opening.missed.slice().sort(),["gotham-right","gotham-top"]);
assert(higher.events.some(e=>e.id==="gotham-right" && e.at>higher.opening.bookAt));
const focused = RouteEngine.trace({...oneTargetAndBook, initialMines:4, focusId:"other",
  entities:[...entities.slice(0,2),{id:"other",type:"mob",x:240,y:180,r:10}]},stageOne,0);
assert(!focused.goalMet);
const afterBook = RouteEngine.trace({...oneTargetAndBook, initialMines:4,
  entities:[...entities.slice(0,2),{id:"other",type:"mob",x:240,y:180,r:10}]},stageOne,0);
assert(afterBook.goalMet && afterBook.events.some(e=>e.id==="other"));
assert.deepEqual(afterBook.linkedAtFinish,["mob","book"]);
assert.equal(afterBook.targetHits,1);

// A single zombie plus any number of Gothams fails. Late linkage and
// repeated hits on the same member cannot complete the pair at the book.
const groupState = {
  ball:{x:19,y:190},bounds,initialMines:4,mode:"pierce",shotDistance:440,
  entities:[["zombie-a",44],["gotham-a",80],["gotham-b",116],["mine-1",147],
    ["mine-2",178],["book",225],["zombie-b",286]].map(([id,x])=>({
    id,x,y:190,r:8,type:id.startsWith("mine")?"mine":id==="book"?"book":"mob",
    targetGroup:id.split("-")[0]
  })).concat({id:"core",parentId:"book",type:"weakpoint",internal:true,x:225,y:190,r:4})
};
for (const stage of [opening,stageTwo,RouteStages.get("6-adds")]) {
  const late=RouteEngine.trace({...groupState,focusId:"zombie-a"},stage,0);
  assert(!late.goalMet && !late.objectiveMet && !late.fallback);
  assert.match(late.risk,/互相復活/);
  assert.deepEqual(late.zombieGroup.missed,["zombie-b"]);
  assert(late.events[late.bookIndex].mines>=2);
  assert(late.events.slice(late.bookIndex+1).some(e=>e.id==="zombie-b"));
  const both=RouteEngine.trace({...groupState,entities:groupState.entities.map(e=>
    e.id==="gotham-b"?{...e,x:286}:e.id==="zombie-b"?{...e,x:116}:e)},stage,0);
  assert(both.goalMet && both.zombieGroup.missed.length===0);
  assert.equal(both.zombieGroup.clearedAfterResponse,null);
}
const replayState={...userStart,pace:"video",bounds:currentB1.bounds,entities:currentB1.entities};
const replay3=RouteEngine.recommend({...replayState,initialMines:3},opening);
assert(replay3.candidates.some(c=>c.approach==="bottom" && c.goalMet));
assert(RouteEngine.recommend({...replayState,initialMines:4},opening).candidates.some(c=>c.approach==="direct" && c.goalMet));
assert(RouteEngine.recommend(replayState,opening).candidates.every(c=>!c.goalMet));
assert.equal(RouteEngine.trace({...replayState,mode:"reflect"},opening,0).launchSpeed,null);
assert.equal(RouteEngine.trace({...demo,pace:"video"},stageTwo,0).launchSpeed,36);
assert.equal(RouteEngine.trace({...demo,pace:"videoFast"},stageTwo,0).launchSpeed,45);
assert.equal(RouteEngine.trace({...demo,pace:"videoFast"},RouteStages.get("8-awakened"),0).launchSpeed,null);

// The two revival groups use different damage opportunities. Three body touches never certify kills.
const f = [80,145,220].map((x,i)=>({x,y:185,type:"fenrir",id:"f"+i,r:14}));
const path3 = {ball:{x:30,y:185},bounds,shotDistance:340,mode:"pierce",initialMines:4,entities:f};
const f3=RouteStages.get("3-fenrir"), f8=RouteStages.get("8-fenrir");
const graze3=RouteEngine.trace(path3,f3,0);
assert.equal(graze3.targetHits,3);
assert(!graze3.goalMet);
const fCore = {...path3,entities:[...f,{x:80,y:185,type:"weakpoint",id:"wc",parentId:"f0",r:5,internal:true}]};
const triple=RouteEngine.trace(fCore,f3,0);
assert(triple.goalMet && triple.qualifiedMineHits===1 && triple.observedClear===null);
assert(RouteEngine.trace({...fCore,plan:"balance",focusId:"f0"},f3,0).goalMet);
assert(!RouteEngine.trace({...fCore,plan:"balance",focusId:"f2"},f3,0).goalMet);
const late = (key,m=2)=>{const b=RouteBoardsLate[key];return {...demo,initialMines:m,ball:b.defaultBall,
  bounds:b.bounds,sourceAspect:b.imageHeight/b.imageWidth,entities:b.entities}};
const b8path = {...late("8",4),plan:"balance"};
const bodyAngle = Array.from({length:720},(_,i)=>i/2).find(a=>RouteEngine.trace(b8path,f8,a).chargedFenrirHits>0);
assert.notEqual(bodyAngle,undefined);
assert(RouteEngine.trace(b8path,f8,bodyAngle).goalMet);
assert.equal(RouteEngine.trace(b8path,f3,bodyAngle).chargedFenrirHits,0);
assert.equal(RouteEngine.trace({...b8path,activeWalls:[]},f8,bodyAngle).chargedFenrirHits,0);
for (const key of ["6-awakened","8-awakened"]) {
  const stage=RouteStages.get(key);
  const result=RouteEngine.recommend(late(key),stage);
  const winner=result.candidates[0];
  assert(winner.goalMet && winner.finishingCharge===4 && winner.finishMinesMin>=1);
  assert.equal(winner.goalEvent.type,"weakpoint_contact");
  assert(winner.events[winner.finishingIndex].atBody);
  assert.equal(winner.shareCount,1);
  assert(!RouteEngine.trace({...late(key),canCollectMines:false},stage,winner.angle).goalMet);
}
const noWall=RouteEngine.recommend(late("7-link"),RouteStages.get("7-link")).candidates[0];
assert(noWall.goalMet && noWall.finishingCharge===0 && noWall.goalEvent.type==="weakpoint_contact");
const charged = RouteEngine.recommend(late("8-link"),RouteStages.get("8-link")).candidates[0];
assert(charged.goalMet && charged.finishingCharge===4 && charged.shareCount===2);
const eyeDetour = {...late("8-link"),entities:[...late("8-link").entities,
  {type:"mob",id:"extra-eye",x:charged.events.find(e=>e.charged).x,y:charged.events.find(e=>e.charged).y,r:10}]};
assert(!RouteEngine.trace(eyeDetour,RouteStages.get("8-link"),charged.angle).goalMet);
console.log("Second shot, link timing, focus, revival, wall and boss checks passed.");
