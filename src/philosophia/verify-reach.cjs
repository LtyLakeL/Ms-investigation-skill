// Fixed counterfactual board samples. These are not measurements of in-game outcomes.
const assert = require("node:assert/strict");
require("./engine.js");
require("./stages.js");
require("./boards-early.js");
require("./boards-late.js");
require("./stage-calibration.js");
const boards = RouteCalibration.apply({...RouteBoardsEarly, ...RouteBoardsLate});
const phases = RouteStages.phases.filter(p => ["adds","bossBook"].includes(p.goal));
const omit = {"6-eyes":"zombie","1-remaining":"zombie","2-dolls":"zombie"};
const key = {"8-eyes":"8-link"};
const diff = (a,b) => Math.min(Math.abs(a-b),360-Math.abs(a-b));

function states(phase) {
  const b=boards[key[phase.id] ?? phase.id] ?? boards[phase.board];
  const entities=b.entities.filter(e=>!omit[phase.id] || e.targetGroup!==omit[phase.id])
    .map(e=>e.type==="mob" ? {...e,target:phase.targetGroups?.includes(e.targetGroup)===true} : e);
  if (phase.id==="6-eyes") entities.push(boards["6-link"].entities.find(e=>e.type==="boss"));
  const bounds=b.bounds ?? {left:12,right:348,top:65,bottom:430};
  const sourceAspect=b.imageHeight/b.imageWidth;
  const points=[];
  // Use a deterministic spread of starts. Skip occupied centers.
  for (let n=0; points.length<10 && n<100; n++) {
    const ball={x:32+(n*113+41)%296,y:83+(n*71+12)%328};
    if (entities.some(e=>Math.hypot((e.x-ball.x)/((e.rx??e.r)+7),
        (e.y-ball.y)/(e.ry!=null?e.ry+7:(e.r+7)*448/(sourceAspect*360)))<1)) continue;
    points.push(ball);
  }
  assert.equal(points.length,10);
  return points.flatMap(ball=>[0,2,4].map(initialMines=>({initialMines,ball,bounds,sourceAspect,entities,
    chargeMarks:b.chargeMarks,ballRadius:7,mode:"pierce",canCollectMines:true})));
}

function run(profile,legacy=false) {
  const totals={cases:0,topTouch:0,allTouch:0,valid:0,firstLinked:0,diverse:0,both:0,bank:0,upperRight:0,slower:0};
  const byPhase={};
  for (const phase of phases) {
    let pass=0;
    for (const state of states(phase)) {
      const plan=phase.opening && legacy ? "second" : "auto";
      const pace=profile.pace==="ui" ? RouteCalibration.defaultPace(phase) : profile.pace;
      const result=RouteEngine.recommend({...state,plan,...profile,pace},phase);
      const list=result.candidates;
      assert.equal(result.status,"ready",phase.id);
      const winner=list[0];
      const touches=c=>c.events.some(e=>e.type==="book_contact");
      const first=winner.events.find(e=>e.type==="book_contact" || e.type==="enemy_contact");
      const targets=state.entities.filter(e=>phase.goal==="bossBook"?e.type==="boss":e.type==="mob" && e.target);
      const book=winner.events[winner.bookIndex] ?? winner.events.find(e=>e.type==="book_contact");
      totals.cases++;
      if (touches(winner)) totals.topTouch++;
      if (list.every(touches)) totals.allTouch++;
      if (winner.goalMet) { pass++; totals.valid++; }
      if (book && targets.some(t=>book.linkedIds.includes(t.id)) && (phase.goal!=="bossBook" || first.targetType==="boss")) totals.firstLinked++;
      if (list.some(c=>c!==winner && c.goalMet && diff(c.angle,winner.angle)>=20)) totals.diverse++;
      const approach=c=>c.events.find(e=>e.type!=="mine_pickup")?.type;
      const banks=list.some(c=>c.goalMet && approach(c)==="bounce");
      if (banks) totals.bank++;
      if (banks && list.some(c=>c.goalMet && approach(c)==="enemy_contact")) totals.both++;
      if (winner.angle>0 && winner.angle<90) totals.upperRight++;
      if (winner.goalMet && winner.travel?.shorterReaches) totals.slower++;
      if (!legacy) {
        assert(list.every(touches),phase.id);
        if (winner.goalMet) assert(list.every(c=>c.goalMet),phase.id);
        for (const c of list) {
          assert.equal(c.events[c.bookIndex].type,"book_contact");
          if (c.launchSpeed!=null) {
            const hasBoss=state.entities.some(e=>e.type==="boss");
            assert.equal(c.sensitivity.length,hasBoss?(phase.board===4?8:3):1);
            if(hasBoss && phase.board===4)for(const kind of ["narrowUpper","wideUpper","wideLower"])assert(c.sensitivity.some(z=>z.kind===kind));
            assert(c.sensitivity.every(z=>typeof z.reaches==="boolean"&&typeof z.preserves==="boolean"&&(!z.preserves||z.sameOrder&&z.reaches)));
          }
          if (c.goalMet) {
            assert(c.events[c.bookIndex].minesAtLeast>=2);
            for (const z of state.entities.filter(e=>e.targetGroup==="zombie")) {
              assert(c.events[c.bookIndex].linkedIds.includes(z.id),phase.id);
            }
          }
        }
      }
    }
    byPhase[phase.id]=pass;
  }
  console.log(JSON.stringify({profile,totals,byPhase}));
}
assert.equal(phases.length,14);
for (const pace of (process.argv.length>2 ? process.argv.slice(2) : ["standard"])) {
  assert(pace==="ui" || Object.hasOwn(RouteEngine.distances,pace));
  run({pace});
}
