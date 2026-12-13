/* Bounded trajectory and quest-order estimates in a 360 by 448 playfield. */
(() => {
  "use strict";

  const WIDTH = 360;
  const HEIGHT = 448;
  const BALL_RADIUS = 7;
  const EPSILON = 0.001;
  const TIE_DISTANCE = 0.03;
  const MAX_EVENTS = 48;
  const MAX_MINES = 4;
  const MAX_BOUNCES = 18;
  // Free travel in normalized board units, not character speed stats.
  const distances = Object.freeze({short:1108, conservative:1652, standard:2300, long:2700, boost:3200});
  // Ordinary pierce, excluding unmeasured/awakened layouts. Equivalent travel includes displacement on exiting a
  // body near the end of the shot. It is not a count of elapsed video frames.
  const replayMotion = Object.freeze({video:36, videoFast:44, laterFast:45, retention:0.60, equivalentSteps:137});
  const angleGap = (a,b) => Math.min(wrap(a-b),wrap(b-a));
  const sectorOf = angle => Math.round(wrap(angle)/45)%8;
  const SIDES = ["top", "right", "bottom", "left"];
  const RADII = { boss: 36, book: 13, mob: 15, fenrir: 16, mine: 8, weakpoint: 9, obstacle: 18 };
  const DEFAULT_BOUNDS = Object.freeze({ left: 12, right: 348, top: 31, bottom: 417 });
  const GOALS = {
    targets: "clear_mobs", adds: "adds_book", bossBook: "boss_linked_book",
    bossDirect: "boss_direct", fenrir: "revival_trio",
  };
  const NAMES = {
    boss: "王", book: "書", mob: "小怪", fenrir: "芬里爾", mine: "地雷", weakpoint: "弱點", obstacle: "障礙",
  };
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const wrap = (angle) => ((angle % 360) + 360) % 360;
  const round = (value) => Math.round(value * 100) / 100;
  const point = ({ x, y }) => ({ x: round(x), y: round(y) });
  const hasCoordinates = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
  const stockValue = ({ low, high }) => low === high ? low : null;

  function readBounds(value) {
    if (value && SIDES.every((side) => Number.isFinite(value[side])) &&
        value.left >= 0 && value.right <= WIDTH && value.right - value.left > BALL_RADIUS * 4 &&
        value.top >= 0 && value.bottom <= HEIGHT && value.bottom - value.top > BALL_RADIUS * 4) {
      return { left: value.left, right: value.right, top: value.top, bottom: value.bottom };
    }
    return DEFAULT_BOUNDS;
  }

  function readEntities(items, ballRadius, metricY) {
    const seen = new Set();
    return (Array.isArray(items) ? items : []).flatMap((item, index) => {
      if (!hasCoordinates(item) || !Object.hasOwn(RADII, item.type)) return [];
      const id = String(item.id ?? `${item.type}-${index + 1}`);
      if (seen.has(id)) return [];
      seen.add(id);
      const body = Number.isFinite(item.r) ? clamp(item.r, 4, 90) : RADII[item.type];
      const padding = item.type === "mine" ? ballRadius * 3 / BALL_RADIUS : ballRadius;
      const rx = (Number.isFinite(item.rx) ? clamp(item.rx, 4, 90) : body) + padding;
      const ry = (Number.isFinite(item.ry) ? clamp(item.ry, 4, 90) : body / metricY) + padding / metricY;
      const squareCore = item.type==="boss" && Number.isFinite(item.squareCore) ? clamp(item.squareCore,0,rx) : 0;
      return [{ ...item, ...(item.type==="boss" && {squareCore}), id, x: clamp(item.x, 0, WIDTH), y: clamp(item.y, 0, HEIGHT),
        rx, ry, label: item.label || NAMES[item.type] }];
    });
  }

  function inside(position, body, margin = -EPSILON) {
    const x = (position.x - body.x) / body.rx;
    const y = (position.y - body.y) / body.ry;
    if (body.squareCore>0 && body.type==="boss") {
      const core=body.squareCore/body.rx;
      const a=Math.abs(x)-core,b=Math.abs(y)-core;
      return Math.hypot(Math.max(a,0),Math.max(b,0))+Math.min(Math.max(a,b),0)<=1-core+margin;
    }
    return x * x + y * y <= 1 + margin;
  }

  function move(position, direction, distance) {
    return { x: position.x + distance * direction.x, y: position.y + distance * direction.y };
  }

  function chargeActivation(side, position, context) {
    if (!context.chargeWalls.has(side)) return { chargeModel: "inactive", chargeEligible: false };
    const span = context.chargeSpans.get(side);
    const tangent = side === "top" || side === "bottom" ? position.x : position.y;
    if (!span) {
      const marks=context.chargeMarks?.[side];
      if (Array.isArray(marks) && marks.length) {
        const gap=marks.reduce((best,t)=>Number.isFinite(t)?Math.min(best,Math.abs(tangent-t)):best,Infinity);
        if (Number.isFinite(gap)) return {
          chargeModel:gap<=3 ? "near_observed_turn" : "full_face_assumption",
          chargeEligible:true, nearestMarkGap:round(gap),
        };
      }
      return { chargeModel:"full_face_assumption", chargeEligible:true };
    }
    return { chargeModel: "configured_span", chargeEligible: tangent >= span[0] && tangent <= span[1], chargeSpan: span };
  }

  function prepare(state, phase) {
    const settings = state ?? {};
    const rules = phase ?? {};
    const route = rules.route ?? GOALS[rules.goal];
    const bounds = readBounds(settings.bounds);
    const ball = hasCoordinates(settings.ball) ? {
      x: clamp(settings.ball.x, bounds.left + EPSILON, bounds.right - EPSILON),
      y: clamp(settings.ball.y, bounds.top + EPSILON, bounds.bottom - EPSILON),
    } : null;
    const ballRadius = Number.isFinite(settings.ballRadius) ? clamp(settings.ballRadius, 1, 25) : BALL_RADIUS;
    const canCollectMines = settings.canCollectMines !== false;
    const nativeAspect = Number.isFinite(settings.sourceAspect) && settings.sourceAspect > 0 ? settings.sourceAspect : HEIGHT / WIDTH;
    const metricY = clamp(nativeAspect * WIDTH / HEIGHT, 0.25, 4);
    const entities = readEntities(settings.entities, ballRadius, metricY);
    const boss = entities.find((item) => item.type === "boss" && item.target !== false);
    const books = entities.filter((item) => item.type === "book" && item.target !== false);
    const weaknesses = new Map();
    for (const item of entities.filter((entity) => entity.type === "weakpoint" && entity.target !== false)) {
      const owner = item.parentId == null ? boss : entities.find((entity) => entity.id === String(item.parentId));
      if (!owner || !["boss", "book", "fenrir"].includes(owner.type)) continue;
      const owned = weaknesses.get(owner.id) ?? [];
      owned.push(item);
      weaknesses.set(owner.id, owned);
    }
    const enemyType = route === "revival_trio" ? "fenrir" : "mob";
    const explicitTargets = Array.isArray(rules.targets) ? new Set(rules.targets.map(String)) : null;
    const targets = entities.filter((item) => item.type === enemyType && item.target !== false &&
      (!explicitTargets || explicitTargets.has(item.id)));
    if (rules.opening && !targets.length) targets.push(...entities.filter(e => e.type === "mob" && e.targetGroup === "gotham"));
    const defaultHits = route === "revival_trio" ? 3 : Math.max(1, targets.length);
    // Focus and generic add counts must never shrink a live revival group.
    const zombieIds = route === "adds_book" && rules.targetGroups?.includes("zombie") ?
      entities.filter(e => e.type === "mob" && e.targetGroup === "zombie").map(e => e.id) : [];
    const neededTargets = zombieIds.length || (rules.opening || rules.remainingZombies ? 1 :
      Number.isInteger(rules.minTargetHits) ? Math.max(1, rules.minTargetHits) : defaultHits);
    const neededMines = clamp(Math.round(rules.mines ?? rules.requiredMines ?? 0), 0, MAX_MINES);
    const neededCharge = clamp(Math.round(rules.charge ?? rules.requiredCharges ?? 0), 0, SIDES.length);
    const needsBookWeakPoint = rules.requiresBookWeakpoint ?? (neededMines >= 2);
    const preferredTargets = clamp(rules.preferredTargetHits ?? neededTargets, neededTargets, Math.max(neededTargets, targets.length));
    const preferredCharge = clamp(rules.preferredCharges ?? neededCharge, neededCharge, SIDES.length);
    const activeWalls = Array.isArray(settings.activeWalls) ? settings.activeWalls : rules.wallSides;
    const chargeWalls = new Set(Array.isArray(activeWalls) ? activeWalls.filter((side) => SIDES.includes(side)) :
      neededCharge > 0 ? SIDES : []);
    const chargeSpans = new Map();
    for (const side of chargeWalls) {
      const span = settings.chargeSpans?.[side];
      if (Array.isArray(span) && span.length === 2 && span.every(Number.isFinite) && span[0] <= span[1]) {
        chargeSpans.set(side, [...span]);
      }
    }
    const isReflect = settings.mode === "reflect";
    // Keep explicit distances and older JSONL strength settings reproducible.
    const legacy = settings.strength === 125 ? 3000 :
      Number.isFinite(settings.strength) ? 420 + clamp(settings.strength,0,100)*16 : distances.standard;
    const measured = [1,2,3,4,5,7,8].includes(rules.board) || rules.id === "6-link";
    const replay = measured && rules.goal !== "bossDirect" && !isReflect && ["video","videoFast"].includes(settings.pace);
    const launchSpeed = !replay ? null : (rules.board !== 1 && settings.pace === "videoFast" ?
      replayMotion.laterFast : replayMotion[settings.pace]);
    const hitRetention = replay ? replayMotion.retention : isReflect ? 0.94 : 0.85;
    const shotDistance = Number.isFinite(settings.shotDistance) ?
      clamp(settings.shotDistance,90,replay ? launchSpeed*replayMotion.equivalentSteps : distances.boost) :
      replay ? launchSpeed*replayMotion.equivalentSteps :
      Object.hasOwn(distances,settings.pace) ? distances[settings.pace] : legacy;
    const knownMines = !canCollectMines ? 0 : Number.isInteger(settings.initialMines) ?
      clamp(settings.initialMines, 0, MAX_MINES) : null;
    const plan = settings.plan ?? "auto";
    const focus = targets.find(t => t.id === settings.focusId)?.id;
    const missing = [];
    const warnings = [];
    if (!ball) missing.push("點擊盤面上的目前彈珠位置。");
    if (!Object.values(GOALS).includes(route)) missing.push("選擇要規劃的盤面階段。");
    if ((route === "adds_book" || route === "clear_mobs" || route === "revival_trio") &&
        (targets.length < neededTargets || (explicitTargets && targets.length < explicitTargets.size))) {
      missing.push(`標記至少 ${neededTargets} 隻${NAMES[enemyType]}。`);
    }
    if ((route === "adds_book" || route === "boss_linked_book") && !books.length) missing.push("標記書的位置。");
    if ((route === "boss_linked_book" || route === "boss_direct") && !boss) missing.push("標記王的位置。");
    if (route === "boss_direct" && boss && !weaknesses.has(boss.id)) missing.push("標記王的弱點位置。");
    if ((route === "adds_book" || route === "boss_linked_book") && needsBookWeakPoint && books.length &&
        !books.some((book) => weaknesses.get(book.id)?.some((weak) => internalWeakPoint(weak, book)))) {
      warnings.push("書的內部弱點尚未標記。碰書身只能提供接觸候選。");
    }
    if (ball && (Math.abs(ball.x - settings.ball.x) > EPSILON || Math.abs(ball.y - settings.ball.y) > EPSILON)) {
      warnings.push("起點已移到可反彈的邊界內。");
    }
    if (ball && entities.some((item) => item.type !== "mine" && item.type !== "weakpoint" && inside(ball, item))) {
      warnings.push("起點與標記重疊，出手前請核對第一個碰撞。");
    }
    if (neededCharge > chargeWalls.size) warnings.push("目前標記的充能牆面數少於這個階段的要求。");
    if ([...chargeWalls].some((side) => !chargeSpans.has(side))) {
      warnings.push("未設定區間的充能壁以整面估算，觸發深度仍待量測。");
    }
    if (neededMines && knownMines === null) warnings.push("起手持雷數未知。只採計路線可以確保的持雷下限。");
    if (neededMines && !canCollectMines) warnings.push("目前角色無掃雷能力，地面雷與起手持雷均不計入。");
    if ((route === "adds_book" || route === "boss_linked_book") && isReflect) {
      warnings.push("反射碰書後的腳程未校準。只估接觸順序，不能據此判定已穿書。");
    }
    if (route === "revival_trio") warnings.push("三隻的接觸順序可規劃，擊倒與復活仍取決於實際血量和出手結果。");
    if (route === "clear_mobs" || route === "adds_book") warnings.push("碰觸目標及接觸順序為路線估算，擊倒仍取決於實際傷害。");
    const firstBoss = route === "boss_linked_book" || (route === "boss_direct" && rules.firstBoss !== false);
    return { route, rules, plan, focus, bounds, ball, ballRadius, entities, boss, books, weaknesses, targets, zombieIds, neededTargets, neededMines,
      neededCharge, needsBookWeakPoint, preferredTargets, preferredCharge, chargeWalls, chargeSpans, chargeMarks:settings.chargeMarks,
      canCollectMines, isReflect, shotDistance, launchSpeed, hitRetention, knownMines, missing, warnings, metricY,
      firstBoss };
  }

  // A rounded square is the Minkowski sum of a core square and a disc.
  // The optional core is in horizontal units. Transform y into the same metric.
  function squareEntry(position, direction, body) {
    const m=body.rx/body.ry, a=body.squareCore, radius=body.rx-a;
    const x=position.x-body.x,y=(position.y-body.y)*m;
    const dx=direction.x,dy=direction.y*m;
    let nearest=Infinity;
    for(const sign of [-1,1]) {
      if (sign*dx<0) {
        const t=(sign*body.rx-x)/dx;
        if(t>EPSILON && Math.abs(y+t*dy)<=a) nearest=Math.min(nearest,t);
      }
      if (sign*dy<0) {
        const t=(sign*body.rx-y)/dy;
        if(t>EPSILON && Math.abs(x+t*dx)<=a) nearest=Math.min(nearest,t);
      }
    }
    if(radius<=0) return nearest;
    const norm=dx*dx+dy*dy;
    for(const sx of [-1,1]) for(const sy of [-1,1]) {
      const u=x-sx*a, v=y-sy*a, dot=u*dx+v*dy;
      const disc=dot*dot-norm*(u*u+v*v-radius*radius);
      if(dot>=0||disc<=0)continue;
      const t=(-dot-Math.sqrt(disc))/norm;
      if(t>EPSILON&&(u+t*dx)*sx>=0&&(v+t*dy)*sy>=0) nearest=Math.min(nearest,t);
    }
    return nearest;
  }

  function entryDistance(position, direction, body) {
    if (inside(position, body)) return Infinity;
    if (body.squareCore>0 && body.type==="boss") return squareEntry(position,direction,body);
    const x = (position.x - body.x) / body.rx;
    const y = (position.y - body.y) / body.ry;
    const vx = direction.x / body.rx;
    const vy = direction.y / body.ry;
    const a = vx * vx + vy * vy;
    const b = x * vx + y * vy;
    const c = x * x + y * y - 1;
    const discriminant = b * b - a * c;
    if (b >= 0 || discriminant <= 0) return Infinity;
    const entry = (-b - Math.sqrt(discriminant)) / a;
    return entry > EPSILON ? entry : Infinity;
  }

  function wallCrossing(position, direction, bounds) {
    const vertical = direction.x < 0 ? "left" : "right";
    const horizontal = direction.y < 0 ? "top" : "bottom";
    const xDistance = Math.abs(direction.x) > EPSILON ? (bounds[vertical] - position.x) / direction.x : Infinity;
    const yDistance = Math.abs(direction.y) > EPSILON ? (bounds[horizontal] - position.y) / direction.y : Infinity;
    const distance = Math.max(0, Math.min(xDistance, yDistance));
    const sides = [];
    if (Math.abs(xDistance - distance) < TIE_DISTANCE) sides.push(vertical);
    if (Math.abs(yDistance - distance) < TIE_DISTANCE) sides.push(horizontal);
    return { distance, sides };
  }

  function closestContact(position, direction, context, pickedMines, visits) {
    const wall = wallCrossing(position, direction, context.bounds);
    let first = { distance: wall.distance, sides: wall.sides };
    let tied = wall.sides.length > 1;
    function consider(candidate) {
      if (candidate.distance < first.distance - TIE_DISTANCE) {
        first = candidate;
        tied = false;
      } else if (Math.abs(candidate.distance - first.distance) <= TIE_DISTANCE) {
        tied = true;
      }
    }
    for (const [id, visit] of visits) {
      if (!inside(position, visit.entity, EPSILON) && !(context.weaknesses.get(id) ?? []).some(w =>
        !internalWeakPoint(w, visit.entity) && inside(position, w, EPSILON))) visits.delete(id);
    }
    for (const entity of context.entities) {
      if (entity.type === "weakpoint" || (entity.type === "mine" && (!context.canCollectMines || pickedMines.has(entity.id)))) continue;
      if (visits.has(entity.id)) continue;
      let distance = entryDistance(position, direction, entity);
      let collider = entity;
      // A protruding weak point can be the first part of the boss touched.
      for (const weak of context.weaknesses.get(entity.id) ?? []) {
        if (internalWeakPoint(weak, entity)) continue;
        const toWeak = entryDistance(position, direction, weak);
        if (toWeak < distance) { distance = toWeak; collider = weak; }
      }
      consider({ distance, entity, collider });
    }
    for (const visit of visits.values()) {
      if (!inside(position, visit.entity, EPSILON)) continue;
      for (const weak of context.weaknesses.get(visit.entity.id) ?? []) {
        if (visit.hits.has(weak.id)) continue;
        const distance = inside(position, weak) ? EPSILON : entryDistance(position, direction, weak);
        if (Number.isFinite(distance) && inside(move(position, direction, distance), visit.entity, EPSILON)) {
          consider({ distance, weak, visit });
        }
      }
    }
    return { ...first, tied };
  }

  function internalWeakPoint(weak, entity) {
    return weak.internal ?? (entity.type === "book" || entity.type === "fenrir");
  }

  function reflectOff(position, direction, entity, metricY) {
    const x = position.x-entity.x, y = position.y-entity.y;
    const core=entity.type==="boss"?entity.squareCore||0:0;
    const cx=Math.min(core,entity.rx-EPSILON), cy=cx*entity.ry/entity.rx;
    const nx = (x-clamp(x,-cx,cx)) / (entity.rx * entity.rx);
    const ny = (y-clamp(y,-cy,cy)) / (entity.ry * entity.ry * metricY);
    const scale = 2 * (direction.x * nx + direction.y * metricY * ny) / (nx * nx + ny * ny);
    direction.x -= scale * nx;
    direction.y -= scale * ny / metricY;
  }

  function mineRisk(stock, neededMines) {
    return stock.high < neededMines ? `這次接觸前的持雷不足 ${neededMines} 顆。` :
      `這次接觸前是否有 ${neededMines} 顆雷仍取決於起手持雷數。`;
  }

  // Judge the shot chronologically. Contacts after a finish cannot improve that finish.
  function assess(context, events, collisionRisk) {
    const { route, neededMines, neededCharge, neededTargets, boss, rules, focus, plan } = context;
    const linked = new Set(), hit = new Set(), cores = new Set(), chargedFenrir = new Set();
    const targets = new Set(context.targets.map(e => e.id));
    const groups = new Map(context.entities.map(e => [e.id, e.targetGroup]));
    const hasBook = route === "adds_book" || route === "boss_linked_book";
    let firstEnemy, best = null, lastBody, bestCharge = 0;
    const minedBooks = new Set();
    const choices = [];
    const offer = (event, kind, success, rank, risk = null, body = event) => {
      const entry = { kind, success, rank, risk, event, body, linked: [...linked], targets: [...hit] };
      if (!best || rank > best.rank) best = entry;
      if (success && hasBook) choices.push(entry);
    };
    const opening = rules.opening;
    const liveMobs = opening ? context.entities.filter(e => e.type === "mob") : [];
    const {zombieIds} = context;
    const liveZombies = zombieIds.length;
    const trio = route === "revival_trio";
    const balance = trio && plan === "balance";
    for (const event of events) {
      if (event.type === "bounce") {
        if (!context.firstBoss || linked.has(boss?.id)) bestCharge = Math.max(bestCharge, event.charge);
        continue;
      }
      if (event.type === "weakpoint_contact") {
        if (event.parentId !== lastBody?.id) continue;
        if (trio && targets.has(event.parentId) && event.internal && event.bodyMinesAtLeast >= 2 && event.minesAtLeast >= 1)
          cores.add(event.parentId);
        if (route === "boss_direct" && event.parentId === boss?.id) {
          const ready = event.charge >= neededCharge && event.minesAtLeast >= neededMines;
          const clean = linked.size === 1 && (!context.firstBoss || lastBody.repeat);
          const lowHp = rules.board === 8 && plan === "low_hp" && event.charge === 3 && event.minesAtLeast >= 1;
          const ok = (ready || lowHp) && clean;
          const why = !clean ? "先碰眼球會分傷，即使重新充能也要避開這條路。" :
            !event.atBody ? "先擦到王身已用掉充能。調整入射角，讓外側弱點先接球。" :
            event.charge < neededCharge && !lowHp ? "到弱點前沒有存滿四面充能。" :
            "弱點前未能確認有雷。可改找帶雷角度，或依隊伍評估友情。";
          offer(event, lowHp ? "low_hp" : lastBody.repeat ? "boss_return" : "boss_weak", ok,
            (ok ? 10000 : 360) + event.charge * 100 + (event.minesAtLeast > 0 ? 40 : 0), ok ? null : why, lastBody);
        }
        if (hasBook && lastBody.bookCheck && event.internal) {
          const check = lastBody.bookCheck;
          if (check.valid && event.minesAtLeast >= 1)
            offer(event, check.kind, true, check.rank, null, lastBody);
        }
        continue;
      }
      if (!["enemy_contact", "book_contact"].includes(event.type)) continue;
      const id = event.id;
      firstEnemy ??= id;
      event.repeat = linked.has(id);
      linked.add(id);
      event.linkedIds = [...linked];
      event.shareCount = linked.size;
      lastBody = event;
      if (targets.has(id)) {
        if (route !== "clear_mobs" || (event.minesAtLeast >= neededMines && event.charge >= neededCharge)) hit.add(id);
        if (trio && rules.chargedFenrir && event.charge === 4 && event.minesAtLeast >= 1) chargedFenrir.add(id);
        if (route === "clear_mobs" && hit.size >= neededTargets) offer(event, "targets", true, 10000);
      }
      if (event.type !== "book_contact" || !hasBook) continue;
      const coreNeeded = context.needsBookWeakPoint || context.weaknesses.get(id)?.some(w => w.internal !== false);
      const mined = event.minesAtLeast >= neededMines;
      const enoughCharge = event.charge >= neededCharge;
      const chargeBonus = Math.max(0, Math.min(context.preferredCharge, event.charge) - neededCharge);
      const validFocus = !focus || hit.has(focus);
      const other = [...linked].filter(k => groups.get(k) === "gotham").length;
      const allMobs = opening && liveMobs.length > 0 && liveMobs.every(e => linked.has(e.id));
      const missedZombies = zombieIds.filter(z => !linked.has(z));
      const isBoss = route === "boss_linked_book";
      const priority = [...hit].filter(k => rules.priorityIds?.includes(k) ||
        (rules.priorityGroup && groups.get(k) === rules.priorityGroup)).length;
      const cleanBoss = firstEnemy === boss?.id && linked.size === 2;
      const prevBook = minedBooks.has(id) && rules.board !== 7;
      if (event.minesAtMost > 0) minedBooks.add(id);
      let risk = null;
      if (isBoss && !cleanBoss) risk = firstEnemy !== boss?.id ? "第一個敵人要先碰王，才能把書的傷害集中給王。" :
        "中途碰到其他敵人，充能會歸零，書的傷害也會被分走。先清擋路怪。";
      else if (missedZombies.length) risk = "未解互相復活。必須同一手連到所有在場殭屍，再帶兩雷打書。";
      else if (!isBoss && hit.size < neededTargets) risk = "打書前還沒連結足夠的指定小怪。";
      else if (!validFocus) risk = "打書前沒碰到指定目標。";
      else if (rules.priorityGroup && context.targets.some(t => t.targetGroup === rules.priorityGroup) && !priority)
        risk = "仍有殭屍在場，這條路只連到其他小怪。";
      else if (prevBook) risk = "前段已可能帶雷碰書，無法保證這本書仍在。";
      else if (!enoughCharge) risk = "碰書時只有 " + event.charge + " 面充能，至少需要 " + neededCharge + " 面。";
      else if (!mined) risk = mineRisk({ low: event.minesAtLeast, high: event.minesAtMost }, neededMines);
      else if (context.isReflect) risk = "書是反射限制。反射路徑只供對照，請改用貫通角色。";
      const kind = opening ? (allMobs ? "sweep" : liveZombies === 0 ? "adds" : liveZombies === 1 ? "last_zombie" : "zombies") :
        isBoss ? (neededCharge === 0 ? "boss_book" : event.charge === 4 ? "four_walls" : "three_walls") : "adds";
      // When no complete route exists, prefer linking the intended target before
      // the book, then mine stock, weak point and charge. Never certify a graze.
      const priorTarget = isBoss ? firstEnemy === boss?.id : hit.size>0 && validFocus;
      const partial = 80 + (priorTarget ? 330 : 0) + (mined ? 145 : event.minesAtLeast * 40) +
        (coreNeeded && event.weakPoint ? 80 : 0) + (isBoss ? (cleanBoss ? 100 : 0) + event.charge * 40 :
          Math.min(1,hit.size / neededTargets)*100 + (priority ? 45 : 0) + (opening ? other * 8 : 0)) -
        (prevBook ? 400 : 0) - missedZombies.length * 320;
      const bonus = opening ? (allMobs ? 1000 : 0) + other * 110 :
        priority * 210 + 110 * Math.min(context.preferredTargets, hit.size) + chargeBonus * 450;
      const rank = 10000 + bonus - (prevBook ? 300 : 0) - Math.max(0, linked.size - hit.size - 1) * (opening || isBoss ? 0 : 45);
      if (!risk && coreNeeded) {
        event.bookCheck = { valid: true, kind, rank };
        risk = "碰到書身，尚未確認穿過內弱點時仍有雷。";
      }
      offer(event, kind, !risk, risk ? partial : rank, risk, event);
    }
    for (const event of events) delete event.bookCheck;
    if (trio) {
      const powered = new Set([...cores, ...chargedFenrir]);
      const useful = focus ? powered.has(focus) : powered.size > 0;
      const finish = hit.size >= 3 && useful;
      const ok = balance ? useful : finish;
      const powerEvent = events.find(e => (focus ? (e.parentId ?? e.id) === focus : true) &&
        ((e.type === "weakpoint_contact" && cores.has(e.parentId) && e.bodyMinesAtLeast >= 2 && e.minesAtLeast >= 1) ||
        (e.type === "enemy_contact" && chargedFenrir.has(e.id) && e.charge === 4 && e.minesAtLeast >= 1)));
      const third = events.find(e => e.type === "enemy_contact" && e.linkedIds.filter(k => targets.has(k)).length === 3);
      const last = balance || !third || third.at < (powerEvent?.at ?? 0) ? powerEvent : third;
      const why = useful ? "只串到 " + hit.size + " 隻，可改為削血。三隻須同一手倒下且沒有復活。" :
        "碰到身體不代表有效削血。試帶兩雷穿指定芬里爾內弱點。" + (rules.chargedFenrir ? "也可四面充能後帶雷撞本體。" : "");
      offer(last, balance ? "balance" : "trio", ok, (ok ? 10000 : 0) +
        (balance ? (focus && firstEnemy === focus ? 180 : 0) - (hit.size - 1) * 50 : hit.size * 120 + powered.size * 90)
        + (useful ? 320 : 0) + (focus && firstEnemy === focus ? 100 : 0), ok ? null : why);
    }
    const met = !!best?.success;
    if (rules.id === "7-link" && choices.length >= 2) best = choices[1];
    if (trio && met && best.event) {
      const body = events.slice(0, events.indexOf(best.event)+1).findLast(e => e.linkedIds);
      best.linked = body?.linkedIds ?? [];
      best.body = body ?? best.event;
    }
    const goal = met ? best.event : null;
    const twoPasses = rules.id === "7-link" && choices.length >= 2;
    const covering = best?.linked ?? [...linked];
    const why = best?.risk || collisionRisk || (hasBook ? "這條路未完成打書。先檢查掃雷、持雷與移動距離。" :
      route === "boss_direct" ? "未以帶雷充能命中王弱點。先確認弱點方位及沿途眼球。" : "尚未碰到指定目標。");
    const zombieGroup = liveZombies ? {
      required: zombieIds, linkedBeforeBook: zombieIds.filter(id => best?.linked.includes(id)),
      missed: zombieIds.filter(id => !best?.linked.includes(id)), clearedAfterResponse: null,
    } : null;
    const next = met ? (trio ? (balance ? "依出手後的血量再決定是否收尾。避免先打倒殘血個體。" :
      "只推算串三隻及有效攻擊機會。核對三隻同球擊倒，並確認沒有復活。") :
      zombieGroup ? "整組殭屍須在這一手一起倒下。等敵方行動後確認沒有復活，再切換階段。" :
      "出手後核對敵人是否消失，再更新盤面。") : why;
    const rank = best?.rank ?? (hit.size * 55 + bestCharge * 45);
    return {
      goalMet: met, goalEvent: goal ? {type:goal.type, id:goal.id, at:goal.at, ...(goal.parentId && {parentId:goal.parentId})} : null,
      strategy: twoPasses ? "double_book" : best?.kind ?? "partial", fallback: false, zombieGroup, risk: met ? null : why,
      bookIndex: hasBook && best ? events.indexOf(best.body) : null,
      next, score: rank + (twoPasses ? 300 : 0), progress: met ? 1 : round(Math.min(.95, Math.max(0,rank / 1000))),
      targetHits: best?.targets.length ?? hit.size, qualifiedMineHits: cores.size, chargedFenrirHits: chargedFenrir.size,
      linkedAtFinish: met ? covering : [], shareCount: met ? covering.length : null, bookHits: choices.length,
      finishingCharge: met ? best.body.charge : null, finishMinesMin: met ? best.body.minesAtLeast : null,
      finishMinesMax: met ? best.body.minesAtMost : null, finishingIndex: met ? events.indexOf(goal) : null,
      ...(opening && { opening: { live: liveMobs.length, zombies: liveZombies,
        covered: liveMobs.filter(e => covering.includes(e.id)).map(e => e.id),
        missed: liveMobs.filter(e => !covering.includes(e.id)).map(e => e.id),
        bookAt: best?.body.at ?? null, sweepCandidate: met && best.kind === "sweep" } }),
      objectiveMet: met, observedClear: null,
    };
  }

  function recordWeakPoint(game, visit, weak, arrived, at, events, atBody) {
    const internal = internalWeakPoint(weak, visit.entity);
    const contactStock = atBody ? visit.stock : game.stock;
    visit.hits.add(weak.id);
    visit.event.weakPoint = true;
    const event = {
      type: "weakpoint_contact", id: weak.id, label: weak.label, parentId: visit.entity.id,
      targetType: visit.entity.type, internal, atBody, at, ...point(arrived), charge: atBody ? visit.charge : 0,
      mines: stockValue(contactStock), minesAtLeast: contactStock.low, minesAtMost: contactStock.high,
      bodyMines: stockValue(visit.stock), bodyMinesAtLeast: visit.stock.low, bodyCharge: visit.charge,
    };
    events.push(event);
    if (internal) {
      game.stock.low = Math.max(0, game.stock.low - 1);
      event.minesAfterAtLeast = game.stock.low;
      event.minesAfterAtMost = game.stock.high;
    }
  }

  function simulate(context, initialAngle) {
    const angle = wrap(initialAngle);
    const radians = angle * Math.PI / 180;
    const direction = { x: Math.cos(radians), y: -Math.sin(radians) / context.metricY };
    const start = context.ball;
    const points = [point(start)];
    const events = [];
    const known = context.knownMines;
    const game = {
      stock: { low: known ?? 0, high: known ?? MAX_MINES },
      charged: new Set(), risk: null,
    };
    const pickedMines = new Set();
    const visits = new Map();
    let position = start;
    let remaining = context.shotDistance;
    let retained = 1, requiredDistance = 0;
    let distanceTravelled = 0;
    let bounces = 0;

    for (let count = 0; count < MAX_EVENTS && remaining > EPSILON; count++) {
      const collision = closestContact(position, direction, context, pickedMines, visits);
      const length = Math.min(collision.distance, remaining);
      const arrived = move(position, direction, length);
      distanceTravelled += length;
      requiredDistance += length / retained;
      remaining -= length;
      points.push(point(arrived));
      if (collision.distance > length) break;
      if (collision.tied) {
        if (!game.risk) game.risk = "預測會同時碰到多個邊界或目標，接觸順序不明。";
        break;
      }
      const eventStart = events.length;
      const at = round(distanceTravelled);
      if (collision.sides) {
        const [side] = collision.sides;
        const activation = chargeActivation(side, arrived, context);
        const charged = activation.chargeEligible && !game.charged.has(side);
        if (charged) game.charged.add(side);
        if (side === "left" || side === "right") direction.x *= -1;
        else direction.y *= -1;
        events.push({ type: "bounce", side, at, ...point(arrived), ...activation, charged, charge: game.charged.size,
          mines: stockValue(game.stock) });
        bounces++;
        if (bounces >= MAX_BOUNCES) break;
      } else if (collision.weak) {
        recordWeakPoint(game, collision.visit, collision.weak, arrived, at, events, false);
      } else {
        const { entity } = collision;
        const fields = { id: entity.id, label: entity.label, targetType: entity.type, at, ...point(arrived) };
        if (entity.type === "mine") {
          const minesBefore = stockValue(game.stock);
          const minesBeforeAtLeast = game.stock.low, minesBeforeAtMost = game.stock.high;
          pickedMines.add(entity.id);
          game.stock.low = Math.min(MAX_MINES, game.stock.low + 1);
          game.stock.high = Math.min(MAX_MINES, game.stock.high + 1);
          events.push({ type: "mine_pickup", ...fields, minesBefore, minesBeforeAtLeast, minesBeforeAtMost, mines: stockValue(game.stock),
            minesAtLeast: game.stock.low, minesAtMost: game.stock.high });
        } else if (entity.type === "obstacle") {
          reflectOff(arrived, direction, entity, context.metricY);
          events.push({ type: "obstacle_contact", ...fields, charge: game.charged.size, mines: stockValue(game.stock) });
        } else {
          const stock = { ...game.stock };
          const mines = stockValue(game.stock);
          const minesAtLeast = game.stock.low;
          const minesAtMost = game.stock.high;
          const charge = game.charged.size;
          game.stock.low = Math.max(0, game.stock.low - 1);
          game.stock.high = Math.max(0, game.stock.high - 1);
          game.charged.clear();
          const event = { type: entity.type === "book" ? "book_contact" : "enemy_contact", ...fields,
            weakPoint: false, charge, mines, minesAtLeast, minesAtMost, minesAfter: stockValue(game.stock),
            minesAfterAtLeast: game.stock.low, minesAfterAtMost: game.stock.high };
          events.push(event);
          const owned = context.weaknesses.get(entity.id);
          if (owned?.length) {
            const visit = { entity, event, stock, charge, hits: new Set() };
            for (const weak of owned) {
              if (!internalWeakPoint(weak, entity) && inside(arrived, weak, EPSILON)) {
                recordWeakPoint(game, visit, weak, arrived, at, events, true);
              }
            }
            if (!context.isReflect) visits.set(entity.id, visit);
          }
          const retention = context.hitRetention;
          if (context.launchSpeed != null) {
            event.speedBefore = round(context.launchSpeed * retained);
            event.speedAfter = round(context.launchSpeed * retained * retention);
          }
          remaining *= retention;
          retained *= retention;
          if (context.isReflect) reflectOff(arrived, direction, collision.collider ?? entity, context.metricY);
        }
      }
      for (let i = eventStart; i < events.length; i++) {
        events[i].pointIndex = points.length - 1;
        events[i].distanceNeeded = round(requiredDistance);
      }
      position = move(arrived, direction, EPSILON);
    }

    const result = assess(context, events, game.risk);
    const displayIndex = result.finishingIndex ?? result.bookIndex;
    const endEvent = events[displayIndex];
    const stop = endEvent?.at ?? distanceTravelled;
    const approachEvent = events.find(e=>e.type!=="mine_pickup");
    const approach = approachEvent?.type==="bounce" ? approachEvent.side :
      approachEvent?.type==="obstacle_contact" ? "obstacle" : approachEvent ? "direct" : null;
    const travel = endEvent ? {budget:context.shotDistance, needed:endEvent.distanceNeeded,
      shorterReaches:endEvent.distanceNeeded<=context.shotDistance*.8} : null;
    const turns = events.filter(e => e.type === "bounce" && e.at <= stop).length;
    return { angle: round(angle), points, events, launchSpeed: context.launchSpeed, hitRetention: context.hitRetention, ...result, displayIndex, approach, sector:sectorOf(angle), travel,
      score: round(result.score - turns * 4 - stop * .018 + (travel?.shorterReaches ? 65 : 0)),
      distance: round(distanceTravelled), bounces };
  }

  // A pickup before the first wall does not turn a bank shot into a direct shot.
  const wallFirst = c => SIDES.includes(c.approach);
  const matches = (c,entry) => entry==="any" || (entry==="bank" ? wallFirst(c) : c.approach===entry);

  function chooseRoutes(pool) {
    if (!pool.length) return [];
    const chosen = [pool[0]];
    // Keep the strongest result. The next slot compares a direct with a bank
    // when both exist. Further slots explore different bearings and wall faces.
    while (chosen.length<4) {
      let pick=null, best=-Infinity;
      for (const c of pool) {
        const gap=Math.min(...chosen.map(other=>angleGap(other.angle,c.angle)));
        if (gap<5) continue;
        const newClass = !chosen.some(o=>o.approach===c.approach);
        const newSector = !chosen.some(o=>o.sector===c.sector);
        const alternate = chosen.length===1 && ((wallFirst(c) && chosen[0].approach==="direct") ||
          (c.approach==="direct" && wallFirst(chosen[0])));
        const quality=Math.min(340, Math.max(0,chosen[0].score-c.score)*.48);
        const score=(alternate ? 1200 : 0) + (newClass ? 160 : 0) + (newSector ? 210 : 0) +
          (gap>=20 ? 190 : 0) + Math.min(115,gap) - quality;
        if (score>best) { best=score; pick=c; }
      }
      if (!pick) break;
      chosen.push(pick);
    }
    return chosen;
  }

  // Stop at the selected visit. Preserve repeats, exact enemy identity and side.
  function contactOrder(events, through) {
    const keys=[];
    for (const event of events) {
      if (event.type==="bounce") keys.push("wall/"+event.side);
      else if (["enemy_contact","book_contact","obstacle_contact"].includes(event.type)) keys.push(event.type+"/"+event.id);
      if (event===through) break;
    }
    return keys;
  }

  function sameContactOrder(a,b) {
    const left=contactOrder(a.events,a.events[a.bookIndex]);
    const right=contactOrder(b.events,b.events[b.bookIndex]);
    return left.length===right.length && left.every((v,i)=>v===right[i]);
  }

  function recommend(state, phase) {
    const context = prepare(state, phase);
    const common = { missing: context.missing, warnings: context.warnings, ball: context.ball,
      bounds: context.bounds, shotDistance: context.shotDistance, ballRadius: context.ballRadius, metricY: context.metricY };
    if (context.missing.length) return { ...common, status: "incomplete", candidates: [] };
    const wantsBook = context.route==="adds_book" || context.route==="boss_linked_book";
    const entry = state.entry ?? "any", sector=state.sector ?? "any";
    const steps = wantsBook ? 4 : 2;
    const samples = Array.from({ length: 360 * steps }, (_, i) => simulate(context, i / steps));
    // Never fill unused slots with a miss. Even a partial book route must
    // actually arrive, and must be shown separately from a rules-complete hit.
    const reachable = wantsBook ? samples.filter(c=>c.bookIndex!=null) : samples;
    const inSector = c => sector==="any" || c.sector===Number(sector);
    const inEntry = c => matches(c,entry);
    const filtered = reachable.filter(c=>inSector(c) && inEntry(c));
    const complete = filtered.filter(c=>c.goalMet);
    const goalAngles = complete.length;
    const counts = {reachable:reachable.length, filtered:filtered.length,
      unfilteredGoals:reachable.filter(c=>c.goalMet).length};
    if (!filtered.length) {
      const message = reachable.length ? "這個方向和起手方式找不到可用路線。請放寬篩選。" :
        "目前腳程內找不到能碰書的角度。請確認書的位置，或試算更長的移動距離。";
      return { ...common,status:"unreachable",missing:[message],candidates:[],goalAngles,counts,sampleStep:1/steps };
    }
    const similar = (a, b) => b.goalMet && b.strategy===a.strategy && a.approach===b.approach &&
      a.linkedAtFinish.length===b.linkedAtFinish.length && a.linkedAtFinish.every(id=>b.linkedAtFinish.includes(id)) && (!wantsBook || sameContactOrder(a,b));
    for (const c of complete) {
      c.tolerance = [-1,1].filter(offset=>similar(c,samples[wrap(c.angle+offset)*steps])).length;
      c.score = round(c.score+30*c.tolerance);
    }
    const compare = (a,b) => b.score-a.score || a.angle-b.angle;
    const pool = (goalAngles ? complete : filtered).sort(compare);
    // Stress tests, not fitted limits. Match the same numbered book visit.
    const alternate = [];
    if (wantsBook && context.launchSpeed!=null) {
      alternate.push({kind:"slower",ctx:{...context,hitRetention:0.57}});
      if (context.boss) for (const delta of [-3,3]) {
        const boss={...context.boss,rx:context.boss.rx+delta,ry:context.boss.ry+delta/context.metricY};
        alternate.push({kind:delta<0?"smaller":"larger",ctx:{...context,boss,
          entities:context.entities.map(e=>e.id===boss.id?boss:e)}});
      }
      if (phase.board===4 && context.boss) {
        // N4: a barely missed early book changes the entire remaining route.
        // Vary the two positions independently, even if the selected path
        // went to the opposite book. Never reintroduce a removed entity.
        // Registered DU contacts at ~45.5 and SU passes at ~47.6.
        // Probe the wider book without treating either measurement as exact.
        for (const [id,delta,kind] of [["book-upper",-3,"narrowUpper"],["book-upper",3,"wideUpper"],["book-lower",3,"wideLower"]]) {
          if (!context.entities.some(e=>e.type==="book" && e.id===id)) continue;
          const entities=context.entities.map(e=>e.id===id ? {...e,
            rx:Math.max(1,e.rx+delta),ry:Math.max(1/context.metricY,e.ry+delta/context.metricY)}:e);
          alternate.push({kind,ctx:{...context,entities,books:entities.filter(e=>e.type==="book" && e.target!==false)}});
        }
        const current=context.boss;
        for(const [kind,dx,dy,core] of [["ellipse",3,-3,0],["rounded",-2,-2,14]]) {
          const rx=current.rx+dx, ry=current.ry+dy/context.metricY;
          const boss={...current,rx,ry,squareCore:Math.min(core,rx/2)};
          alternate.push({kind,ctx:{...context,boss,entities:context.entities.map(e=>e.id===boss.id?boss:e)}});
        }
      }
    }
    const probe = c => {
      if (c.sensitivity || c.stability) return;
      if (alternate.length && c.bookIndex!=null) {
        const book=c.events[c.bookIndex];
        const ordinal=c.events.slice(0,c.bookIndex).filter(e=>e.type==="book_contact").length;
        const order=contactOrder(c.events,book);
        c.sensitivity=alternate.map(({kind,ctx})=>{
          const other=simulate(ctx,c.angle);
          const contact=other.events.filter(e=>e.type==="book_contact")[ordinal];
          const reaches=contact?.id===book.id;
          const retryOrder=contact?contactOrder(other.events,contact):[];
          const sameOrder=reaches && retryOrder.length===order.length && order.every((v,i)=>retryOrder[i]===v);
          const preserves=sameOrder && other.events[other.bookIndex]===contact &&
            other.goalMet===c.goalMet && other.strategy===c.strategy && contact.charge===book.charge &&
            contact.minesAtLeast===book.minesAtLeast && book.linkedIds.length===contact.linkedIds.length &&
            book.linkedIds.every(id=>contact.linkedIds.includes(id));
          return {kind,reaches,sameOrder,preserves};
        });
        if (c.goalMet) c.score=round(c.score+c.sensitivity.filter(z=>z.preserves).length*24);
      }
      if (!c.goalMet) return;
      let stable=0, count=0;
      for (const [dx,dy] of [[-2,0],[2,0],[0,-2],[0,2]]) {
        const ball = {x: context.ball.x + dx, y: context.ball.y + dy};
        if (ball.x <= context.bounds.left || ball.x >= context.bounds.right ||
            ball.y <= context.bounds.top || ball.y >= context.bounds.bottom) continue;
        count++;
        if (similar(c, simulate({...context, ball},c.angle))) stable++;
      }
      c.stability={stable,count,offset:2};
      c.score=round(c.score+stable*25);
    };
    // Probe the best in each direction as well as the overall leaders.
    const leaders = new Set();
    for (let i=0;i<pool.length && goalAngles;i++) {
      const c=pool[i], group=c.sector+"-"+c.approach;
      if (i<40 || !leaders.has(group)) probe(c);
      leaders.add(group);
    }
    const candidates = chooseRoutes(pool.sort(compare));
    candidates.forEach(probe);
    // Unknown stock is not a pass. Replay each displayed angle at all five
    // possible starting inventories. A different book or later pass does not count.
    if (wantsBook && context.knownMines==null && !goalAngles && !context.isReflect) {
      for (const c of candidates) {
        const selected = c.events[c.bookIndex];
        c.validStartingMines = [0,1,2,3,4].filter(n=>{
          const retry=simulate({...context,knownMines:n},c.angle);
          const book=retry.events[retry.bookIndex];
          return retry.goalMet && book?.id===selected.id && book.at===selected.at;
        });
      }
      candidates.sort((a,b)=>(b.validStartingMines.length>0)-(a.validStartingMines.length>0));
    }
    return { ...common,status:"ready",goalAngles,counts,sampleStep:1/steps,candidates };
  }

  function trace(state, phase, angle) {
    const context = prepare(state, phase);
    if (!context.ball || !Number.isFinite(angle)) return null;
    return simulate(context, angle);
  }

  globalThis.RouteEngine = Object.freeze({ width: WIDTH, height: HEIGHT, DEFAULT_BOUNDS, distances, replayMotion, recommend, trace, contactOrder });
})();
