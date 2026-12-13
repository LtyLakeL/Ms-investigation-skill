(() => {
  "use strict";

  const stageData = globalThis.RouteStages;
  const engine = globalThis.RouteEngine;
  const { width, height } = engine;
  const guideUrl = "https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/586063";
  const calibration = globalThis.RouteCalibration;
  const boards = calibration.apply({ ...globalThis.RouteBoardsEarly, ...globalThis.RouteBoardsLate });
  const earlyBounds = { left: 12, right: 348, top: 65, bottom: 430 };
  const names = ["道中一", "道中二", "道中三", "道中四", "道中五", "王一", "王二", "王三"];
  const boardKeys = {
    "6-link": "6-link", "6-awakened": "6-awakened", "7-link": "7-link",
    "8-eyes": "8-link", "8-link": "8-link", "8-awakened": "8-awakened",
  };
  const clearedGroups = { "6-eyes": ["zombie"], "1-remaining": ["zombie"], "2-dolls": ["zombie"] };
  const sideNames = { top: "上壁", right: "右壁", bottom: "下壁", left: "左壁" };
  const types = {
    boss: ["王", "#ff8566", 55], book: ["書", "#fcd277", 22], mob: ["小怪", "#ff916f", 20],
    fenrir: ["芬里爾", "#ed9ab5", 28], mine: ["地雷", "#bdeb8f", 9],
    weakpoint: ["弱點", "#f9eb67", 13], obstacle: ["障礙", "#d9dfdf", 18],
  };
  const el = (id) => document.getElementById(id);
  const ui = Object.fromEntries([
    "entry", "sector", "clear-filters", "route-choices", "opacity", "opacity-value", "try-position", "image-link",
    "presence", "live-list", "plan-label", "plan", "focus-label", "focus-target", "focus-title", "phase-tip", "references",
    "boards", "battle-label", "board-title", "phase", "reference", "overlay", "playfield", "image-message",
    "mode-hint", "position-label", "shot-mode", "distance", "result", "status",
    "mine-keys", "mine-drawer", "mine-points", "ground-toggle", "ground-all", "ground-none",
    "geometry", "geometry-note", "bounds-fields", "charge-fields", "bounds-message", "reset-geometry",
    "objective-heading", "objective", "steps", "announcement",
  ].map((id) => [id, el(id)]));
  const ctx = ui.overlay.getContext("2d");
  const phaseStates = new Map();
  let phase, board, state, recommendation, chosen = 0, keyboardPoint;
  const wallInputs = new Map();
  const boundsInputs = new Map();

  function node(tag, content, className) {
    const item = document.createElement(tag);
    if (content != null) item.textContent = content;
    if (className) item.className = className;
    return item;
  }

  function setStatus(label, kind = "idle") {
    ui.status.textContent = label;
    ui.status.dataset.kind = kind;
  }

  function groupFor(entity) {
    if (!entity.targetGroup) return entity;
    return { ...entity, target: ["mob", "fenrir"].includes(entity.type) ?
      !!phase.targetGroups?.includes(entity.targetGroup) : entity.target };
  }

  function phaseEntities() {
    const items = board.entities.filter(e => !clearedGroups[phase.id]?.includes(e.targetGroup)).map(e => groupFor({...e}));
    if (phase.id === "6-eyes") items.push({...boards["6-link"].entities.find(e => e.type === "boss")});
    return items;
  }

  function makeState() {
    return {
      ball: null, initialMines: null, plan:"auto", focusId:"", hiddenIds:[], mode: "pierce",
      pace:calibration.defaultPace(phase), chargeMarks:board.chargeMarks, entry:"any", sector:"any",
      entities: phaseEntities(), bounds: { ...(board.bounds ?? earlyBounds) },
      canCollectMines: true, ballRadius: 7, sourceAspect: board.imageHeight / board.imageWidth,
    };
  }

  const routes = {
    sweep: "全場連結候選", zombies: "雙殭屍", last_zombie: "剩餘殭屍",
    adds: "先連結再打書", boss_book: "王後穿書", double_book: "兩次穿書候選",
    three_walls: "三壁打書備選", four_walls: "四壁打書", low_hp: "殘血三壁備選", boss_weak: "四壁帶雷打弱點",
    boss_return: "碰王再繞回弱點", balance: "削血候選", trio: "三隻串聯候選",
  };
  const linkTo = (title, href) => Object.assign(node("a", title + " ↗"), {href, target:"_blank", rel:"noopener"});
  const film = (name, id, t) => linkTo(name, "https://www.youtube.com/watch?v=" + id + "&t=" + t + "s");
  function visibleEntities() {
    return state.entities.filter(e => !state.hiddenIds.includes(e.id) && !state.hiddenIds.includes(e.parentId));
  }
  function syncStrategy() {
    const trio = phase.goal === "fenrir";
    const options = trio ? [["auto","同手串三隻"],["balance","先削血、調血量"]] :
      phase.id === "8-awakened" ? [["auto","標準四壁"],["low_hp","王殘血時容許三壁"]] : [];
    ui["plan-label"].hidden = !options.length;
    ui.plan.replaceChildren(...options.map(([id,title]) => new Option(title,id)));
    ui.plan.value = state.plan;
    const targets = visibleEntities().filter(e => e.target && (trio ? e.type === "fenrir" : e.type === "mob"));
    ui["focus-label"].hidden = !(trio || (phase.goal === "adds" && !phase.opening && phase.minTargetHits === 1));
    ui["focus-title"].textContent = trio ? "血量最高的芬里爾" : "這球必須連結";
    if (!targets.some(t => t.id === state.focusId)) state.focusId = "";
    ui["focus-target"].replaceChildren(new Option(trio ? "未知" : "自動選擇",""), ...targets.map(t => new Option(t.label,t.id)));
    ui["focus-target"].value = state.focusId;
    const tip = ui["phase-tip"];
    tip.replaceChildren();
    if (phase.opening) {
      tip.append("殭屍會互相復活。同手先連到全部殭屍，再持兩雷碰書。圖下可切換先碰敵、先反彈，或指定第一面牆。每手請核對殘怪與地雷。");
    } else if (trio) {
      tip.append("血量不齊先削血，收尾前確認剩餘血量。", phase.chargedFenrir ? "王三可用四壁帶雷撞本體，或兩雷穿內弱點。" : "先打血厚的內弱點，避免提前打倒殘血個體。");
    } else if (phase.goal === "bossDirect") {
      tip.append("覺醒後書已消失。優先帶雷碰王外側弱點，碰眼球會耗掉充能並分傷。請核對弱點所在側。");
    } else if (phase.id === "6-eyes") tip.append(phase.steps[1]);
    else if (phase.id === "5-dolls") tip.append(phase.steps[0]);
    else if (phase.goal === "bossBook") tip.append(phase.requiredCharges ? "先碰王，盡量繞四面後帶兩雷進書。沿途眼球會分傷並消耗充能，難以避開時可先清眼球。" : "王二不用繞充能壁。先碰王，避開眼球，帶兩雷穿書的內弱點。");
    else if (phase.id === "6-adds") tip.append("同一手連到所有殭屍，再持兩雷打書。王在兩隻殭屍消失後現身。首回合的地雷可能還沒放滿。");
    else if (phase.id === "2-zombies") tip.append("殭屍會互相復活。同手連到全部殭屍，持兩雷進書並穿過內弱點。");
    else if (phase.requiresBookWeakpoint) tip.append("進書前至少兩雷，接著必須穿過書的內弱點。只擦到外圈不算。");
    tip.hidden = !tip.childNodes.length;
    const editable = state.entities.filter(e => ["mob","book"].includes(e.type));
    ui.presence.hidden = !editable.length;
    ui["live-list"].replaceChildren();
    for (const entity of editable) {
      const label = node("label", entity.label);
      const box = Object.assign(node("input"), {type:"checkbox",checked:!state.hiddenIds.includes(entity.id)});
      box.addEventListener("change", () => {
        state.hiddenIds = box.checked ? state.hiddenIds.filter(id => id !== entity.id) : [...state.hiddenIds,entity.id];
        syncStrategy(); calculate();
      });
      label.prepend(box);
      ui["live-list"].append(label);
    }
    const jp = [0, 0,114,209,363,610,663,865,1005][phase.board];
    const tw = [0, 0,23,50,100,null,190,296,403][phase.board];
    const refs = ui.references;
    refs.replaceChildren(linkTo("GameWith", guideUrl), linkTo("巴哈 JW", "https://forum.gamer.com.tw/C.php?bsn=25052&snA=97077"),
      film("アイウエオ分關", "dynvFb4pXFE", jp));
    if (tw != null) refs.append(film("木的路線示範", "ZY9RklbsM3s", tw));
    if (phase.opening) refs.append(film("台版左壁","D6fkcCF2_0w",1212), film("日版下壁","viQH-LxPpiU",4403), film("1P 淺角","v2VQGyiThNI",7), film("1P 直拉","TP4KHQtIbVI",6), film("2P 高低位","CeDMIOT4tA8",10));
    else if (phase.wallSides) refs.append(film("收束和發散","0XBu-8vkhl8",180), film("三壁備選","230oGXo0U4A",8));
  }

  const groundMines = () => state.entities.filter(e => e.type === "mine");
  function syncMines() {
    for (const b of ui["mine-keys"].children)
      b.setAttribute("aria-pressed", b.dataset.value === String(state.initialMines ?? "unknown"));
    const points = [...ui["mine-points"].children];
    let count = 0;
    for (const b of points) {
      const present = !state.hiddenIds.includes(b.dataset.id);
      b.setAttribute("aria-pressed", present);
      if (present) count++;
    }
    ui["mine-drawer"].hidden = !points.length;
    ui["ground-toggle"].textContent = "場上雷點　" + count + " / " + points.length;
  }

  function setGround(ids, present) {
    // Keep enemy and book edits intact, even when clearing every mine.
    const hidden = new Set(state.hiddenIds);
    for (const id of ids) present ? hidden.delete(id) : hidden.add(id);
    state.hiddenIds = [...hidden];
    syncMines();
    calculate();
  }

  function prepareGround() {
    ui["mine-drawer"].open = false;
    ui["mine-points"].replaceChildren(...groundMines().map((e, i) => {
      const row = e.y < 120 ? "頂" : e.y < 215 ? "上" : e.y > 365 ? "底" : e.y > 268 ? "下" : "中";
      const col = e.x < 65 ? "左緣" : e.x < 150 ? "左" : e.x > 295 ? "右緣" : e.x > 210 ? "右" : "";
      const place = col ? col + row : {頂:"頂部", 上:"上方", 中:"中央", 下:"下方", 底:"底部"}[row];
      const b = node("button", (i + 1) + "　" + place, "mine-point");
      b.type = "button";
      b.dataset.id = e.id;
      b.setAttribute("aria-label", "地雷 " + (i + 1) + "，" + place);
      b.addEventListener("click", () => setGround([e.id], state.hiddenIds.includes(e.id)));
      return b;
    }));
    syncMines();
  }

  function drawReference() {
    ui["image-link"].href = board.image;
    ui.reference.hidden = false;
    ui["image-message"].hidden = true;
    ui.playfield.style.aspectRatio = `${board.imageWidth}/${board.imageHeight}`;
    if (ui.reference.getAttribute("src") !== board.image) ui.reference.src = board.image;
    else if (ui.reference.complete && !ui.reference.naturalWidth) showImageError();
  }

  function tangentRange(side) {
    return side === "left" || side === "right" ? [state.bounds.top, state.bounds.bottom] : [state.bounds.left, state.bounds.right];
  }

  function geometryNote() {
    const span = (state.bounds.bottom - state.bounds.top) / height * state.sourceAspect;
    const real = phase.board === 1 ? "道中一取台日影片球心轉向位置。" :
      board.calibrated ? "預設值來自台日影片，未拍清的邊界採估值。" : "這個階段沿用原估值。";
    const marks = Object.values(state.chargeMarks ?? {}).flat().length;
    const legend = marks ? " 綠點是影片中紅線消失的 " + marks + " 個位置，上壁位置為估計。橙虛線是整面可用的假設。" : "";
    ui["geometry-note"].textContent = `目前上下反彈跨度 ${span.toFixed(2)} 個畫面寬。${real}${legend}`;
  }

  function syncGeometry() {
    for (const [key, input] of boundsInputs) input.value = key === "ballRadius" ? state.ballRadius : state.bounds[key];
    const active = state.activeWalls ?? (phase.wallSides ?? []);
    ui["charge-fields"].hidden = !phase.wallSides;
    for (const [side, controls] of wallInputs) {
      controls.enabled.checked = active.includes(side);
      const [min, max] = state.chargeSpans?.[side] ?? tangentRange(side);
      controls.lo.value = min;
      controls.hi.value = max;
      controls.lo.disabled = !controls.enabled.checked;
      controls.hi.disabled = !controls.enabled.checked;
    }
    geometryNote();
  }

  function selectPhase(id) {
    phase = stageData.get(id) ?? stageData.get(stageData.defaultId);
    board = boards[boardKeys[phase.id] ?? phase.board];
    if (!phaseStates.has(phase.id)) phaseStates.set(phase.id, makeState());
    state = phaseStates.get(phase.id);
    keyboardPoint = null;
    ui.phase.replaceChildren(...stageData.phases.filter((item) => item.board === phase.board)
      .map((item) => new Option(item.label, item.id)));
    ui.phase.value = phase.id;
    ui["battle-label"].textContent = `BATTLE ${String(phase.board).padStart(2, "0")}`;
    ui["board-title"].textContent = names[phase.board - 1];
    prepareGround();
    ui["shot-mode"].value = state.mode;
    syncPace();
    ui.entry.value = state.entry;
    ui.sector.value = state.sector;
    ui["objective-heading"].textContent = "這一階段怎麼打";
    ui.objective.textContent = phase.objective;
    ui.steps.replaceChildren(...phase.steps.map((step) => node("li", step)));
    drawReference();
    syncStrategy();
    syncGeometry();
    for (const tab of ui.boards.children) tab.setAttribute("aria-pressed", Number(tab.dataset.board) === phase.board);
    calculate();
  }

  function syncPace() {
    const book = ["adds","bossBook"].includes(phase.goal);
    el("shot-tip").textContent = state.mode === "pierce" ?
      (book ? "穿敵會減速，核對入書前的持雷。" : "穿敵後繼續前進，逐次扣雷並減速。") :
      (book ? "書有反射限制，只比對碰撞順序。" : "碰敵後反彈，不能直接穿過內弱點。");
    const enable = calibration.defaultPace(phase) !== "standard" && state.mode === "pierce";
    for (const opt of ui.distance.options) {
      if (!opt.value.startsWith("video")) continue;
      opt.disabled = opt.hidden = !enable;
    }
    if (!enable && state.pace.startsWith("video")) state.pace = "standard";
    ui.distance.value = state.pace;
  }

  function calculate() {
    chosen = 0;
    recommendation = engine.recommend({...state, entities:visibleEntities()}, phase);
    const ball = recommendation.ball;
    ui["position-label"].textContent = ball ? `X ${ball.x.toFixed(0)}  Y ${ball.y.toFixed(0)}` : "尚未放置彈珠";
    updateResult();
    draw();
  }

  function direction(angle) {
    return ["右", "右上", "上", "左上", "左", "左下", "下", "右下"][Math.round(angle / 45) % 8];
  }

  function mineText(event) {
    if (event.mines != null) return `${event.mines} 顆`;
    if (event.minesAtLeast != null && event.minesAtMost != null) return `${event.minesAtLeast}–${event.minesAtMost} 顆`;
    return "未知";
  }

  function initialMineHint(item) {
    const counts = item.validStartingMines;
    if (!counts?.length) return "";
    const text = counts.length>1 && counts.at(-1)-counts[0]===counts.length-1 ?
      counts[0]+"–"+counts.at(-1) : counts.join("、");
    return "起手需 "+text+" 雷";
  }

  const stockText = (low, high) => low === high ? String(low) : low + "–" + high;
  function mineChange(event) {
    const at = stockText(event.minesAtLeast, event.minesAtMost);
    if (event.type === "mine_pickup")
      return stockText(event.minesBeforeAtLeast, event.minesBeforeAtMost) + " → " + at + " 雷";
    if (event.minesAfterAtLeast == null) return "與本體同次 · " + at + " 雷";
    return at + " → " + stockText(event.minesAfterAtLeast, event.minesAfterAtMost) + " 雷";
  }

  function inventoryPanel(candidate, book) {
    // Read the same contact selected by the scorer, including a second book pass.
    const segment = candidate.events.slice(0, candidate.displayIndex == null ? undefined : candidate.displayIndex + 1);
    const usesBook = phase.goal === "bossBook" || phase.goal === "adds";
    const target = usesBook ? book : segment[candidate.finishingIndex];
    const last = segment.findLast(e => e.type === "mine_pickup" || e.minesAfterAtLeast != null);
    const start = state.initialMines ?? "未知";
    const end = last ? stockText(last.minesAfterAtLeast ?? last.minesAtLeast, last.minesAfterAtMost ?? last.minesAtMost) : start;
    const box = node("div", null, "resource-box");
    const grid = node("div", null, "reserve");
    const title = book ? "碰" + book.label + "前" : usesBook ? "入書前" : "關鍵命中前";
    for (const [label, count] of [["起手持雷", start], [title, target ? stockText(target.minesAtLeast, target.minesAtMost) : "—"], ["此段結束", end]]) {
      const cell = node("div");
      cell.append(node("small", label), node("strong", count));
      grid.append(cell);
    }
    box.append(grid);
    if (segment.some(e => e.type === "weakpoint_contact" && e.internal && e.minesAfterAtLeast !== e.minesAfterAtMost))
      box.append(node("p", "穿內弱點是否另耗一雷待確認，餘量按範圍估算。"));
    return box;
  }

  function eventText(event) {
    if (event.type === "bounce") {
      const text=event.chargeModel==="near_observed_turn" ? "近影片點" : event.chargeModel==="configured_span" ? "自訂" : "估計";
      return [event.charged ? `${sideNames[event.side]}充能 · ${text}` : `${sideNames[event.side]}反彈`, event.charge ? `${event.charge} 面` : ""];
    }
    if (event.type === "mine_pickup") return ["撿地雷 " + event.id.split("-").at(-1), mineChange(event)];
    if (event.type === "obstacle_contact") return [`碰${event.label}`, "障礙反彈"];
    const label = event.type === "book_contact" ? `碰${event.label}外圈` : event.type === "weakpoint_contact" ?
      `命中${event.label}` : `碰${event.label}`;
    return [label, [event.charge ? `${event.charge} 面充能` : "", mineChange(event)].filter(Boolean).join(" · ")];
  }

  function updateResult() {
    const candidate = recommendation?.candidates[chosen];
    ui["clear-filters"].disabled = state.entry==="any" && state.sector==="any";
    const choices = ui["route-choices"];
    choices.hidden = !candidate;
    choices.replaceChildren();
    if (!candidate) {
      setStatus(recommendation?.status==="unreachable" ? "找不到路線" : state.ball ? "需要補資料" : "等你點位置");
      const notes = recommendation?.missing ?? [];
      ui.result.replaceChildren(node("p", state.ball ? notes.join(" ") : phase.title, "intro"));
      if (!state.ball) ui.result.append(node("p", "在攻略圖上點你的彈珠，並填入角色目前持雷數。", "fine-print"));
      return;
    }

    const angle = candidate.angle;
    const planningForFenrir = phase.goal === "fenrir";
    const book = candidate.events[candidate.bookIndex];
    const approachName = item => sideNames[item.approach] ? "先撞" + sideNames[item.approach] :
      item.approach==="obstacle" ? "先碰障礙" : "先碰敵";
    setStatus(candidate.goalMet ? routes[candidate.strategy] ?? "估算符合路線" :
      book ? "可碰書 · 條件未齊" : "僅供對照 · 未達標",
      candidate.goalMet && !candidate.fallback ? "match" : "partial");
    const lead = node("div", null, "result-lead");
    const dial = node("span", null, "angle-dial");
    dial.setAttribute("aria-hidden", "true");
    const arrow = node("span", "➜", "angle-arrow");
    arrow.style.transform = `rotate(${-angle}deg)`;
    dial.append(arrow);
    const leadText = node("div");
    leadText.append(node("div", `${angle}°`, "angle"),
      node("div", `${state.mode === "pierce" ? "貫通" : "反射"} · ${direction(angle)}發射 · ${approachName(candidate)}`, "angle-label"));
    lead.append(dial, leadText);
    const directionLine = node("p", `手指朝${direction(angle+180)}拉，再放開。角度以右方為 0°、上方為 90°。`, "direction-line");
    recommendation.candidates.forEach((item, index) => {
      const touch = item.events[item.bookIndex];
      const button = node("button", null, "choice");
      const arrow = node("span", "➜","vector");
      arrow.style.transform = `rotate(${-item.angle}deg)`;
      arrow.setAttribute("aria-hidden","true");
      const summary = item.goalMet ? routes[item.strategy] ?? "符合" :
        item.zombieGroup?.missed.length ? "漏殭屍" : touch ? "僅碰書" : "未達標";
      const detail = initialMineHint(item) || (touch ? `${summary} · ${mineText(touch)}雷` : summary);
      const title = `${item.angle}° ${approachName(item)}`;
      button.append(arrow,node("strong", title),node("small", detail));
      if (!item.goalMet || item.fallback) button.dataset.kind="partial";
      button.type = "button";
      button.setAttribute("aria-pressed", index === chosen);
      button.setAttribute("aria-label", `候選路線 ${index+1}，${direction(item.angle)} ${title}，${detail}`);
      button.addEventListener("click", () => {
        chosen = index;
        updateResult();
        choices.querySelectorAll(".choice")[index]?.focus({preventScroll:true});
        draw();
      });
      choices.append(button);
    });
    const needed = initialMineHint(candidate);
    const next = needed ? needed + " 才能按這條路線達標，請核對手上雷數。" :
      candidate.goalMet && !planningForFenrir ? "先" + eventText(candidate.events[0])[0] + "。" + candidate.next : candidate.next;
    const core = book && candidate.events.slice(candidate.bookIndex+1).find(event =>
      event.type==="weakpoint_contact" || event.type==="book_contact" || event.type==="enemy_contact");
    const bookCore = core?.type==="weakpoint_contact" && core.parentId===book.id ? core : null;
    const finish = book ? node("p", `碰${book.label}前 ${mineText(book)} · 需 ${phase.requiredMines} 顆${phase.requiredCharges ? ` · ${book.charge} 面充能` : ""}${bookCore ? ` · 經內弱點時 ${mineText(bookCore)}` : ""}`, "finish-line") : null;
    if (finish && !candidate.goalMet) finish.dataset.kind = "partial";
    const events = node("ol", null, "route-list");
    candidate.events.forEach((event, index) => {
      const [label, meta] = eventText(event);
      const item = node("li");
      if (candidate.finishingIndex === index) item.className = "finish-event";
      else if (candidate.displayIndex === index) item.className = "touch-event";
      else if (candidate.displayIndex != null && index > candidate.displayIndex) item.className = "after-finish";
      item.append(node("span", String(index + 1).padStart(2, "0"), "event-id"), node("span", label), node("span", meta, "event-meta"));
      events.append(item);
    });
    const content = [lead, directionLine, inventoryPanel(candidate, book), node("p", next, candidate.goalMet ? "next-line" : "risk-note")];
    if (!candidate.goalMet && recommendation.counts.unfilteredGoals) content.push(node("p","其他方向有符合全部條件的路線，可清除篩選查看。","fine-print"));
    if (candidate.travel) {
      const {budget,needed,shorterReaches}=candidate.travel;
      const label = book ? (bookCore && candidate.goalMet ? "穿書芯" : "碰書") : "到目標";
      const percent=Math.ceil(100*needed/budget);
      content.push(node("p",`${label}需預估腳程的 ${percent}% · ${shorterReaches ? "縮短兩成仍可到達" : "較吃速度，腳程不足可能提早停下"}`,shorterReaches ? "fine-print" : "risk-note"));
    }
    if (candidate.launchSpeed != null) {
      const hits = candidate.events.slice(0,book ? candidate.bookIndex : undefined).filter(e=>e.speedAfter!=null);
      const description = book ? `入書前碰敵 ${hits.length} 次，剩約起速的 ${(100*candidate.hitRetention**hits.length).toFixed(1)}%。` : "";
      content.push(node("p",`${description}貫通每撞一次保留約六成速度。未計友情加速與 SS。`,"fine-print"));
    }
    if (candidate.sensitivity?.length) {
      const probes=candidate.sensitivity;
      const labels={slower:"撞敵後保留 57%",smaller:"王半徑縮 3 格",larger:"王半徑增 3 格",ellipse:"橢圓",rounded:"圓角矩形",narrowUpper:"上書半徑縮 3 格",wideUpper:"上書半徑增 3 格",wideLower:"下書半徑增 3 格"};
      const details=probes.map(p=>labels[p.kind]+" "+(p.preserves?"順序相同":!p.reaches?"未到同一本書":!p.sameOrder?"碰到書但途中順序改變":"順序相同但條件改變"));
      content.push(node("p","分別試算，"+details.join("，")+"。",probes.every(p=>p.preserves)?"fine-print":"risk-note"));
    }

    if (candidate.zombieGroup) {
      const {required, linkedBeforeBook, missed} = candidate.zombieGroup;
      const names = missed.map(id=>state.entities.find(e=>e.id===id)?.label ?? id).join("、");
      content.push(node("p", `入書前連結殭屍 ${linkedBeforeBook.length}／${required.length} · ` +
        (missed.length ? "漏了" + names + "，仍可能互相復活" : "須同手擊倒，敵方行動後再確認"),
        missed.length ? "risk-note" : "next-line"));
    }
    if (candidate.opening) {
      const {covered, missed, live, sweepCandidate} = candidate.opening;
      const labels = ids => ids.map(id => state.entities.find(e => e.id === id)?.label ?? id).join("、");
      const desc = candidate.opening.bookAt == null ? "沿途已碰 " + covered.length + "／" + live + " 隻，尚未到書" :
        "打書前連結 " + covered.length + "／" + live + " 隻" + (missed.length ? " · 遺漏" + labels(missed) : "");
      content.push(node("p", desc, "next-line"));
      if (sweepCandidate) content.push(node("p","已連結全部在場小怪。分傷、友情與血量仍會影響能否清場。","fine-print"));
    }
    if (planningForFenrir) content.push(node("p","觸及 " + candidate.targetHits + " 隻 · 兩雷穿弱點 " + candidate.qualifiedMineHits +
      " 隻" + (phase.chargedFenrir ? " · 四壁帶雷撞本體 " + candidate.chargedFenrirHits + " 隻" : ""), "next-line"));
    if (finish) content.push(finish);
    if (book) content.push(node("p","碰書時含書共 " + book.shareCount + " 個對象均分，每個約 1/" + book.shareCount +
      (candidate.bookHits > 1 ? "。預估兩次穿過內弱點，須確認第二次書仍在場。" : "。"),"fine-print"));
    if (candidate.goalMet && phase.goal === "bossDirect") content.push(node("p",candidate.finishingCharge + " 面充能 · 弱點前至少 " + candidate.finishMinesMin + " 雷","finish-line"));
    if (candidate.stability) {
      const {stable,count} = candidate.stability;
      content.push(node("p","起點偏移 2 格仍符合 " + stable + "／" + count + "，角度 ±1° 仍符合 " + candidate.tolerance + "／2。" + (book?"包含入書前碰怪和反彈順序。":"此為敏感度測試。"),stable < 2 ? "risk-note" : "fine-print"));
    }
    if (phase.goal === "bossBook" && !candidate.goalMet && phase.requiredCharges) content.push(node("p","若繞王時常被擋，這手先清眼球，下手按復活後的盤面重算。","risk-note"));
    ui.result.replaceChildren(...content, events);
    const note = recommendation.warnings.filter(w => !w.includes("整面估算") && !w.includes("三隻的接觸順序") && !w.includes("擊倒仍取決"));
    if (phase.mineRuleSource === "player_observed_two_mines") note.push("兩雷為玩家觀察採用的保守門檻，本階段攻略未指定數量。");
    if (board.tentative) note.push("王二只有一段清楚的入王畫面，擦邊時可能多算或漏算一次碰撞。");
    const relevant = candidate.events.slice(0,candidate.displayIndex==null ? undefined : candidate.displayIndex+1);
    if (relevant.some(e=>e.charged && e.chargeModel==="near_observed_turn")) note.push("近影片點表示沿牆相距 3 格內，實際端點仍未知。");
    if (relevant.some((event) => event.charged && event.chargeModel === "full_face_assumption")) {
      note.push("部分牆點按整面可充能估算，觸發深度和端點還沒量準。");
    }
    if (note.length) ui.result.append(node("p", note.join(" "), "fine-print"));
    if (!candidate.goalMet && candidate.events.length === 0) ui.result.append(node("p", "可調整起點、持雷或移動距離後重算。", "risk-note"));
  }

  function mark(x, y, radius, stroke, fill, line = 1) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(); }
  }

  function line(points, stroke, weight, dash = []) {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y));
    ctx.setLineDash(dash);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = weight;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawShot(candidate) {
    const color = candidate.goalMet ? "#ffe17a" : "#ff8c6b";
    const limit = candidate.events[candidate.displayIndex]?.pointIndex;
    const path = limit != null ? candidate.points.slice(0, limit + 1) : candidate.points;
    line(path, "#192222dc", 6);
    line(path, color, 2.6, candidate.goalMet ? [] : [5, 4]);
    const start = candidate.points[0];
    const radians = candidate.angle * Math.PI / 180;
    const metricY = recommendation.metricY ?? 1;
    const dx = Math.cos(radians), dy = -Math.sin(radians) / metricY;
    const length = 47;
    line([start, { x: start.x - dx * 30, y: start.y - dy * 30 }], "#f9f4e4", 1.9, [3, 5]);
    const tip = { x: start.x + dx * length, y: start.y + dy * length };
    line([start, tip], "#211913", 6);
    line([start, tip], "#ffae44", 3);
    line([{ x: tip.x - dx * 9 - dy * metricY * 5, y: tip.y - dy * 9 + dx * 5 / metricY }, tip,
      { x: tip.x - dx * 9 + dy * metricY * 5, y: tip.y - dy * 9 - dx * 5 / metricY }], "#ffae44", 3);
    // The ground editor uses the numbers for mine IDs, not event order.
    if (ui["mine-drawer"].open) return;
    ctx.font = "700 9px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    candidate.events.slice(0, candidate.displayIndex == null ? 15 : candidate.displayIndex + 1).forEach((event, index) => {
      mark(event.x, event.y, 7.4, color, "#242320", 1.4);
      ctx.fillStyle = "#fff8df";
      ctx.fillText(String(index + 1), event.x, event.y + .4);
    });
  }

  function draw() {
    const { width: w, height: h } = ui.overlay.getBoundingClientRect();
    if (!w || !h || !state) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.round(w * dpr), ch = Math.round(h * dpr);
    if (ui.overlay.width !== cw || ui.overlay.height !== ch) {
      ui.overlay.width = cw;
      ui.overlay.height = ch;
    }
    ctx.setTransform(cw / width, 0, 0, ch / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const { left, top, right, bottom } = state.bounds;
    ctx.setLineDash([3, 5]);
    ctx.strokeStyle = "#fff7db9c";
    ctx.lineWidth = 1;
    ctx.strokeRect(left, top, right - left, bottom - top);
    ctx.setLineDash([]);
    if (ui.geometry.open && phase.wallSides) {
      const active = state.activeWalls ?? Object.keys(sideNames);
      for (const side of active) {
        const [a, b] = state.chargeSpans?.[side] ?? tangentRange(side);
        const lo = Math.max(a, tangentRange(side)[0]), hi = Math.min(b, tangentRange(side)[1]);
        if (lo > hi) continue;
        const markers = side === "top" || side === "bottom" ?
          [{ x: lo, y: state.bounds[side] }, { x: hi, y: state.bounds[side] }] :
          [{ x: state.bounds[side], y: lo }, { x: state.bounds[side], y: hi }];
        line(markers, "#ffbe5f", 3.2, state.chargeSpans?.[side] ? [] : [4, 4]);
        for (const t of state.chargeMarks?.[side] ?? []) {
          const horizontal = side==="top" || side==="bottom";
          mark(horizontal?t:state.bounds[side],horizontal?state.bounds[side]:t,3.5,"#113c32","#5ff2a2",1.2);
        }
      }
    }
    for (const entity of visibleEntities()) {
      const [, color] = types[entity.type];
      if (ui.geometry.open || ui.reference.hidden) {
        ctx.beginPath();
        ctx.ellipse(entity.x, entity.y, entity.rx ?? entity.r, entity.ry ?? entity.r / (recommendation.metricY ?? 1), 0, 0, Math.PI * 2);
        ctx.fillStyle = `${color}26`;
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      mark(entity.x, entity.y, 3.2, "#1a2123", color, .8);
    }
    const candidate = recommendation?.candidates[chosen];
    if (candidate) drawShot(candidate);
    if (ui["mine-drawer"].open) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 14px monospace";
      groundMines().forEach((e, i) => {
        const off = state.hiddenIds.includes(e.id);
        ctx.setLineDash(off ? [3, 3] : []);
        mark(e.x, e.y, 12, off ? "#d8dada" : "#70ffc3", "#122b27", 2);
        ctx.fillStyle = "#fff";
        ctx.fillText(String(i + 1), e.x, e.y);
      });
      ctx.restore();
    }
    const center = keyboardPoint ?? recommendation?.ball;
    if (center) {
      // The portrait is ~52 units across on the 360-unit board.
      // This visual footprint never changes the calibrated collision radius.
      // Use physical screen pixels for a circular marker on every screenshot.
      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.scale(1, cw * height / (ch * width));
      mark(0, 0, 26, "#14202dce", null, 4.4);
      mark(0, 0, 26, "#52fff2", "#36f6de28", 2.15);
      mark(0, 0, 2.85, "#102332", "#fffdb4", 1.4);
      ctx.restore();
    }
  }

  function clickAt(position) {
    state.ball = position;
    calculate();
  }
  // Composite once so even long routes with overlapping segments stay translucent.
  function setOpacity() {
    const pct=Number(ui.opacity.value);
    ui.overlay.style.opacity=String(pct/100);
    ui["opacity-value"].textContent=pct+"%";
    ui.opacity.setAttribute("aria-valuetext",pct ? pct+"% 不透明度" : "隱藏提示");
  }
  ui.opacity.addEventListener("input",setOpacity);
  setOpacity();

  names.forEach((name, index) => {
    const button = node("button", name, "board-tab");
    button.type = "button";
    button.dataset.board = index + 1;
    button.addEventListener("click", () => {
      if (phase.board !== index + 1) selectPhase(stageData.phases.find((item) => item.board === index + 1).id);
    });
    ui.boards.append(button);
  });
  ui.phase.addEventListener("change", () => selectPhase(ui.phase.value));
  ui.plan.addEventListener("change", () => {
    state.plan = ui.plan.value;
    syncStrategy(); calculate();
  });
  ui["focus-target"].addEventListener("change", () => {state.focusId = ui["focus-target"].value; calculate();});
  for (const count of [null, 0, 1, 2, 3, 4]) {
    const b = node("button", count ?? "未知", "mine-key");
    b.type = "button";
    b.dataset.value = count ?? "unknown";
    b.setAttribute("aria-label", count == null ? "起手持雷未知" : "起手持雷 " + count + " 顆");
    b.addEventListener("click", () => {
      state.initialMines = count;
      syncMines();
      calculate();
    });
    ui["mine-keys"].append(b);
  }
  ui["ground-all"].addEventListener("click", () => setGround(groundMines().map(e => e.id), true));
  ui["ground-none"].addEventListener("click", () => setGround(groundMines().map(e => e.id), false));
  ui["mine-drawer"].addEventListener("toggle", draw);
  ui["shot-mode"].addEventListener("change", () => {
    if (state.mode==="pierce") state.piercePace=state.pace;
    state.mode = ui["shot-mode"].value;
    if (state.mode==="pierce" && state.piercePace) state.pace=state.piercePace;
    syncPace();
    calculate();
  });
  ui.distance.addEventListener("change", () => { state.pace = ui.distance.value; calculate(); });
  ui.entry.addEventListener("change", () => { state.entry = ui.entry.value; calculate(); });
  ui.sector.addEventListener("change", () => { state.sector = ui.sector.value; calculate(); });
  ui["clear-filters"].addEventListener("click", () => {
    ui.entry.value=ui.sector.value=state.entry=state.sector="any";
    calculate();
  });
  ui["try-position"].addEventListener("click", () => {
    state.ball = phase.opening ? {x:144,y:390} : board.defaultBall ?? (phase.board === 2 ? { x: 90, y: 78 } : { x: 145, y: 92 });
    calculate();
  });
  ui.overlay.addEventListener("click", (event) => {
    const rect = ui.overlay.getBoundingClientRect();
    keyboardPoint = null;
    clickAt({ x: (event.clientX - rect.left) / rect.width * width, y: (event.clientY - rect.top) / rect.height * height });
  });
  ui.overlay.addEventListener("keydown", (event) => {
    const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (event.key !== "Enter" && !steps[event.key]) return;
    event.preventDefault();
    keyboardPoint ??= { ...(state.ball ?? { x: width / 2, y: height / 2 }) };
    if (event.key === "Enter") { clickAt(keyboardPoint); return; }
    const [x, y] = steps[event.key];
    const step = event.shiftKey ? 1 : 6;
    keyboardPoint.x = Math.max(0, Math.min(width, keyboardPoint.x + x * step));
    keyboardPoint.y = Math.max(0, Math.min(height, keyboardPoint.y + y * step));
    draw();
  });
  ui.overlay.addEventListener("blur", () => { keyboardPoint = null; draw(); });
  ui.reference.addEventListener("load", () => {
    ui.reference.hidden = false;
    ui["image-message"].hidden = true;
    ui.playfield.style.aspectRatio = `${ui.reference.naturalWidth}/${ui.reference.naturalHeight}`;
    state.sourceAspect = ui.reference.naturalHeight / ui.reference.naturalWidth;
    geometryNote(); calculate();
  });
  function showImageError() {
    ui.reference.hidden = true;
    ui["image-message"].textContent = "底圖載入失敗，仍可點標記位置推算。";
    ui["image-message"].hidden = false;
    draw();
  }
  ui.reference.addEventListener("error", showImageError);
  for (const [key, name, max] of [["top", "上界", height], ["bottom", "下界", height], ["left", "左界", width], ["right", "右界", width], ["ballRadius", "球半徑", 24]]) {
    const label = node("label", name);
    const input = node("input");
    Object.assign(input, { type: "number", min: key === "ballRadius" ? "1" : "0", max: String(max), step: key==="ballRadius"?"1":"any" });
    label.append(input);
    ui["bounds-fields"].append(label);
    boundsInputs.set(key, input);
    input.addEventListener("change", () => {
      const value = input.valueAsNumber;
      const size = key === "ballRadius" ? value : state.ballRadius;
      const next = key === "ballRadius" ? state.bounds : { ...state.bounds, [key]: value };
      const gap = Math.max(28, size * 4);
      if (!Number.isFinite(value) || !input.checkValidity() || next.bottom - next.top <= gap || next.right - next.left <= gap) {
        ui["bounds-message"].textContent = "上下界與左右界需要按順序，並留出彈珠可移動的空間。";
      } else {
        state.ballRadius = size;
        state.bounds = next;
        ui["bounds-message"].textContent = "";
      }
      syncGeometry(); calculate();
    });
  }
  ui["charge-fields"].append(node("p", "可設定每面牆沿邊的觸發區間。厚度與充能力場半徑仍待量測。", "geometry-note"));
  for (const [side, name] of Object.entries(sideNames)) {
    const row = node("div", null, "charge-row");
    const toggle = node("label", name);
    const enabled = node("input");
    enabled.type = "checkbox";
    toggle.prepend(enabled);
    const fields = ["起點", "終點"].map((title) => {
      const label = node("label", title);
      const input = node("input");
      Object.assign(input, { type: "number", min: "0", max: String(side === "left" || side === "right" ? height : width), step: "any" });
      label.append(input);
      return [label, input];
    });
    const [[start, lo], [end, hi]] = fields;
    row.append(toggle, start, end);
    ui["charge-fields"].append(row);
    wallInputs.set(side, { enabled, lo, hi });
    enabled.addEventListener("change", () => {
      state.activeWalls = [...wallInputs].filter(([, control]) => control.enabled.checked).map(([wall]) => wall);
      syncGeometry(); calculate();
    });
    const changeSpan = () => {
      if (lo.value !== "" && hi.value !== "" && lo.checkValidity() && hi.checkValidity() && lo.valueAsNumber <= hi.valueAsNumber) {
        state.chargeSpans = { ...state.chargeSpans, [side]: [lo.valueAsNumber, hi.valueAsNumber] };
        ui["bounds-message"].textContent = "充能區間已更新為本球的假設。";
      } else ui["bounds-message"].textContent = "牆面區間的起點需早於或等於終點。";
      syncGeometry(); calculate();
    };
    lo.addEventListener("change", changeSpan);
    hi.addEventListener("change", changeSpan);
  }
  ui.geometry.addEventListener("toggle", draw);
  ui["reset-geometry"].addEventListener("click", () => {
    state.bounds = { ...(board.bounds ?? earlyBounds) };
    state.ballRadius = 7;
    delete state.chargeSpans;
    delete state.activeWalls;
    ui["bounds-message"].textContent = "";
    syncGeometry(); calculate();
  });
  new ResizeObserver(draw).observe(ui.playfield);
  const query = new URLSearchParams(location.search);
  selectPhase(query.get("phase") || stageData.defaultId);
  // A comparison link can reproduce a board position without assuming mine stock.
  const startX=Number(query.get("x")), startY=Number(query.get("y"));
  if (startX>state.bounds.left && startX<state.bounds.right &&
      startY>state.bounds.top && startY<state.bounds.bottom) {
    state.ball={x:startX,y:startY};
    calculate();
  }
})();
