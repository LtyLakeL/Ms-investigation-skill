// 360 x 448 display coordinates. Radii below exclude the default 7-unit ball.
// Rounded red-line transitions are isolated observations, never wall endpoints.
(() => {
  "use strict";
  const profiles = {
    2:{limits:[16,341,69,428], book:38, zombie:34, doll:44},
    3:{limits:[17,344,66,428], fenrir:44},
    // Video registration against charge rails and warps. Midpoint is a proxy
    // for the boss. Three ball-turn profiles, not the painted wall positions.
    // Preserve effective radii 73/44/41. See verify-centers.cjs.
    4:{limits:[17.01244,345.72184,64.3238,429.03832], boss:66, book:34, byId:{"book-upper":37},
       centers:{"boss-center":[180.81090,249.15448],"book-upper":[124.08216,199.41291],"book-lower":[237.53963,298.89605]},
       marks:{left:[98,240,250,305,365],right:[122,137],top:[268],bottom:[259]}},
    5:{limits:[14,343,66,428], book:38, doll:44},
    "6-link":{limits:[17,346,61,431], boss:72, book:36,
       marks:{left:[235,275,338,422],right:[145,164,214],top:[224],bottom:[28,251]}},
    7:{limits:[19,347,60,429], book:35, doll:41},
    "7-link":{limits:[18,347,60,428], boss:80, book:35, tentative:true},
    8:{limits:[16,342,64,425],fenrir:52,marks:{right:[419]}},
    "8-link":{limits:[17,342,59,427], boss:58, book:38,
       marks:{left:[87,137,152,343,358],right:[297,343,403],top:[94,183]}},
  };
  // Only the archived comparison pages use the old coordinate system.
  const archived={limits:[16,345,68,433], boss:66, book:34, byId:{"book-upper":37},
    marks:{left:[104,245,253,310,369],right:[125,142],top:[268],bottom:[259]}};
  function apply(boards,{historicalB4=false}={}) {
    const result={...boards};
    for(const [key,profile] of Object.entries(profiles)){
      const p=historicalB4&&key==="4"?archived:profile;
      const b=boards[key];
      if (!b) continue;
      const [left,right,top,bottom]=p.limits;
      const entities=b.entities.map(e=>{
        const r=p.byId?.[e.id]??p[e.type==="mob" ? e.targetGroup : e.type];
        if(!Number.isFinite(r))return e;
        const body={...e,r};
        if(p.centers?.[e.id]) [body.x,body.y]=p.centers[e.id];
        // Use the same metric as the radial measurements in verify-stages.
        delete body.rx;
        delete body.ry;
        return body;
      });
      result[key]={...b,bounds:{left,right,top,bottom},entities,chargeMarks:p.marks,calibrated:true,tentative:p.tentative};
    }
    return result;
  }
  function defaultPace(phase) {
    return phase.board===1 ? "video" : (profiles[phase.id]||phase.id==="8-eyes"||
      (phase.goal!=="bossDirect"&&profiles[phase.board])) ? "videoFast" : "standard";
  }
  globalThis.RouteCalibration=Object.freeze({profiles,apply,defaultPace});
})();
