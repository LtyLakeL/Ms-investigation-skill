(() => {
  "use strict";

  const width = 360;
  const height = 448;
  const defaultId = "1-zombies";
  const game8 = "https://game8.jp/monst/839526";
  const gameWith = "https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/586063";
  const bookMinesRequired = 2;

  function phase(id, board, label, title, objective, goal, steps, options) {
    const usesBook = goal === "adds" || goal === "bossBook";
    return Object.freeze({
      id, board, label, title, objective, goal, steps: Object.freeze(steps),
      requiredMines: 0, requiredCharges: 0, sourceUrl: game8,
      ...([4, 6, 8].includes(board) && { wallSides: ["top", "right", "bottom", "left"] }), ...options,
      ...(usesBook && { requiredMines: bookMinesRequired, requiresBookWeakpoint: options?.requiresBookWeakpoint === true,
        mineRuleSource: [2, 5, 7].includes(board) ? "gamewith_two_mines" : "player_observed_two_mines" }),
    });
  }

  const phases = Object.freeze([
    phase("1-zombies", 1, "連結殭屍打書", "先連結殭屍，再帶雷碰書", "每手依目前起點、場上的怪與地雷，找能連到殭屍再打書的角度。", "adds", [
      "可先反彈再接觸殭屍，也可先碰敵再繞回書。沿路撿雷，檢查入書前剩下幾顆。",
      "兩隻殭屍會互相復活。須同一手先連到兩隻再打書，哥譚無法替代漏掉的殭屍。",
      "進書前至少兩雷是本工具的保守條件。確認兩殭屍已消失後再清剩餘小怪。",
    ], {minTargetHits: 2, targetGroups: ["zombie"], example: "zombies", sourceUrl: gameWith, opening: true}),

    phase("1-remaining", 1, "清剩餘小怪", "清掉剩下的小怪", "先碰仍在場的目標，再持兩雷打書串傷害。", "adds", [
      "選一隻仍在場的小怪作為本球首要目標。",
      "先碰目標，保留至少兩顆地雷給書。",
      "清場後切到道中二。",
    ], {minTargetHits: 1, targetGroups: ["gotham"], example: "gotham", sourceUrl: gameWith}),

    phase("2-zombies", 2, "兩雷清殭屍", "先連結殭屍，再兩雷打書", "進書前保留兩雷，穿過書的內弱點。", "adds", [
      "殭屍會互相復活，先同手連到兩隻。等敵方行動後確認已離場，才能取消勾選。",
      "沿途補足兩雷，避開可能先消耗持雷的多餘敵人。",
      "進書前至少有兩雷，讓路線穿過內弱點。殭屍清掉後再處理土偶。",
    ], {requiresBookWeakpoint: true, remainingZombies: true, minTargetHits: 2, targetGroups: ["zombie"], example: "zombies", sourceUrl: gameWith}),

    phase("2-dolls", 2, "兩雷清土偶", "兩雷連結土偶", "處理剩下的土偶，再進三隻芬里爾的盤面。", "adds", [
      "先碰這手要打的土偶。",
      "進書前補到至少兩雷，貫穿內弱點並避開其他敵人。",
      "清掉剩餘土偶後切到道中三。",
    ], {requiresBookWeakpoint: true, minTargetHits: 1, targetGroups: ["doll"], example: "doll", sourceUrl: gameWith}),

    phase("3-fenrir", 3, "三復活怪", "同一球清三隻芬里爾", "先調整三隻血量，再找一球串起三隻的路。", "fenrir", [
      "血量差距大時，先用兩雷打血較多的芬里爾弱點。",
      "可收尾時，找同一手碰到三隻的角度並利用傷害連結。",
      "三隻同手擊倒並轉場後，切到道中四。",
    ], {requiredMines: 2, minTargetHits: 3, targetGroups: ["fenrir"], example: "fenrir", sourceUrl: gameWith}),

    phase("4-eyes", 4, "清眼球", "先打開中王的出手路線", "減少會擋住充能收尾的眼球。", "adds", [
      "優先連結靠近中王的眼球，能一次串多隻更好。也可連結眼球和中王後利用友情。",
      "碰書前保持至少兩雷，把傷害傳給碰過的眼球。",
      "能避開眼球走完整段時，切到「中王輸出」。",
    ], {minTargetHits: 1, preferredTargetHits: 4, targetGroups: ["eye"], example: "eyes", sourceUrl: gameWith}),

    phase("4-midboss", 4, "中王輸出", "先碰中王，再繞壁打書", "把充能留給兩雷打書，透過連結削中王。", "bossBook", [
      "先碰中王，建立本手傷害連結。",
      "繞過不同面充能壁，優先四面，難繞時可找三面。",
      "充能後避開眼球和其他敵人，保持至少兩雷打書。",
    ], {requiredCharges: 3, preferredCharges: 4, example: "bossBook", sourceUrl: gameWith}),

    phase("5-dolls", 5, "兩雷清土偶", "優先處理快出招的土偶", "先碰土偶，保留兩雷給內弱點書。", "adds", [
      "初始右側兩隻土偶倒數較短，先處理右側。倒數已變時依現場指定目標。",
      "碰書前至少保留兩雷，讓路線經過內弱點。",
      "按畫面倒數逐隻處理，清完後進王一。",
    ], {requiresBookWeakpoint: true, minTargetHits: 1, preferredTargetHits: 2, priorityIds: ["doll-upper-right", "doll-lower-right"], targetGroups: ["doll"], example: "dolls", sourceUrl: gameWith}),

    phase("6-adds", 6, "清殭屍與小怪", "先讓王現身", "清殭屍和干擾小怪，打開撞王路線。", "adds", [
      "同一手先連到全部殭屍，再帶兩雷打書。只處理一側會有互相復活的風險。",
      "先連結這手的目標，保留至少兩雷碰書。",
      "王解除透明後，如仍有眼球擋路，就先處理眼球。",
    ], {minTargetHits: 1, preferredTargetHits: 2, priorityGroup: "zombie", targetGroups: ["zombie", "gotham"], example: "zombies", sourceUrl: gameWith}),

    phase("6-eyes", 6, "清眼球與殘怪", "清出連結與充能的通路", "兩隻殭屍消失後王已現身。確認眼球與殘存哥譚的位置。", "adds", [
      "先碰會擋路的眼球或殘怪，再持至少兩雷碰書。",
      "圖用進場配置，模擬已移除殭屍、補上王。按現況修正剩餘小怪與地雷。",
      "可完整繞行時，切到「覺醒前輸出」。",
    ], {minTargetHits: 1, preferredTargetHits: 2, targetGroups: ["eye", "gotham"], example: "eyes", sourceUrl: gameWith}),

    phase("6-link", 6, "覺醒前輸出", "先碰王，再繞壁打書", "讓帶兩雷的一擊吃到充能，再共享傷害給王。", "bossBook", [
      "先碰王，瞄向遠離書的一側角落，留出繞行距離。",
      "優先走四個不同壁面。三面是空間不足時的備選。",
      "充能後下一次直接碰敵留給書，碰書前保留至少兩雷。王覺醒後切到弱點路線。",
    ], {requiredCharges: 3, preferredCharges: 4, example: "bossBook", sourceUrl: gameWith}),

    phase("6-awakened", 6, "覺醒後打弱點", "把最後一擊留給王弱點", "繞壁充能後，直接以王弱點收尾。", "bossDirect", [
      "選擇有空間繞往不同壁面、最後能折回王弱點的方向。",
      "選擇直接繞壁或先碰王再繞。四面充能後帶雷直擊王弱點，整手避開眼球以免分傷。",
      "以王弱點作為最後直接碰撞目標。",
    ], {requiredCharges: 4, requiredMines: 1, firstBoss: false, example: "bossDirect", sourceUrl: gameWith}),

    phase("7-adds", 7, "交叉骷髏前", "先清交叉骷髏土偶", "用兩雷書清土偶，讓王進入可攻擊階段。", "adds", [
      "先串起本手能穩定碰到的土偶。",
      "進書前保留至少兩雷，再貫穿內弱點。",
      "等交叉骷髏生效、盤面改變，再切到「交叉骷髏後」。",
    ], {requiresBookWeakpoint: true, minTargetHits: 1, preferredTargetHits: 3, targetGroups: ["doll"], example: "dolls", sourceUrl: gameWith}),

    phase("7-link", 7, "交叉骷髏後", "先碰王，再持兩雷碰書", "把地雷書的傷害連給王，並控制連結目標數。", "bossBook", [
      "讓王成為這手第一個碰到的敵人。",
      "進書前補足兩雷，途中避開眼球。",
      "貫穿書的內弱點。若路線可來回兩次，可考慮帶四雷。",
    ], {requiresBookWeakpoint: true, example: "bossTwoMines", sourceUrl: gameWith}),

    phase("8-fenrir", 8, "三復活怪", "同一球處理王三的芬里爾", "先拉齊三隻的剩餘血量，再找同手收尾角度。", "fenrir", [
      "先處理血厚的芬里爾。可帶兩雷穿內弱點，或利用王三的四面充能帶雷撞本體。",
      "等三隻進入可擊倒範圍，再用一球串起牠們。",
      "確認交叉骷髏開出新配置後，再安排眼球與王的路線。",
    ], {requiredMines: 2, chargedFenrir: true, minTargetHits: 3, targetGroups: ["fenrir"], example: "fenrir", sourceUrl: gameWith}),

    phase("8-eyes", 8, "清召喚眼球", "清掉擋住繞王的眼球", "把這一手用來打開可以繞場的入口。", "adds", [
      "先碰出手路線上的眼球。",
      "持至少兩雷打書，透過連結處理眼球。",
      "畫面有繞行空間後，切到「覺醒前輸出」。",
    ], {minTargetHits: 1, targetGroups: ["eye"], example: "eyes", sourceUrl: gameWith}),

    phase("8-link", 8, "覺醒前輸出", "先碰王，再帶充能打書", "避開眼球，把四面充能留給地雷書。", "bossBook", [
      "先碰王，再往遠端角落繞行。",
      "盡量碰四個不同壁面，沿路避開眼球。",
      "保持至少兩雷碰書。確認王覺醒後，切到直接打弱點的方案。",
    ], {requiredCharges: 3, preferredCharges: 4, example: "bossBook", sourceUrl: gameWith}),

    phase("8-awakened", 8, "覺醒後打弱點", "繞四面充能，收尾碰王弱點", "用短回合剩餘時間完成王弱點輸出。", "bossDirect", [
      "先找順時針繞場且能碰四個不同壁面的角度。",
      "避開眼球，以帶雷直擊王弱點收尾。先碰王身會消耗充能。",
      "四面是推算門檻。攻略另提到王血量很低時，可考慮三面打弱點。"
    ], {requiredCharges: 4, requiredMines: 1, firstBoss: false, example: "bossDirect", sourceUrl: gameWith}),
  ]);

  const byId = new Map(phases.map(item => [item.id, item]));
  const entity = (id, type, label, x, y, r, target) => ({id, type, label, x, y, r, ...(target === undefined ? {} : {target})});
  const mob = (id, label, x, y, target = true) => entity(id, "mob", label, x, y, 18, target);
  const mine = (id, x, y) => entity(id, "mine", "地雷", x, y, 10);
  const book = (x, y) => entity("book", "book", "書", x, y, 17);
  const boss = (x, y, r) => entity("boss", "boss", "王", x, y, r);
  const eye = (x, y, target = false) => mob("eye", "眼球", x, y, target);

  // These editable coordinates are illustrative diagrams made for this planner.
  function getExample(name) {
    if (name === "zombies") return {
      ball: {x: 54, y: 331},
      entities: [{...mob("z1", "殭屍 A", 112, 287), targetGroup:"zombie"}, {...mob("z2", "殭屍 B", 160, 250), targetGroup:"zombie"},
        mine("m1", 209, 213), mine("m2", 248, 184), book(307, 139), eye(254, 327)],
    };
    if (["gotham", "doll", "dolls"].includes(name)) return {
      ball: {x: 285, y: 350},
      entities: [mob("d1", name === "gotham" ? "剩餘小怪" : "土偶 A", 233, 287),
        ...(name === "dolls" ? [mob("d2", "土偶 B", 193, 238)] : []),
        mine("m1", 156, 192), mine("m2", 124, 154), book(77, 96), eye(73, 278)],
    };
    if (name === "fenrir") return {
      ball: {x: 68, y: 375},
      entities: [mine("m1", 108, 331), mine("m2", 137, 300),
        entity("f1", "fenrir", "芬里爾 A", 172, 260, 22), entity("f2", "fenrir", "芬里爾 B", 224, 202, 22),
        entity("f3", "fenrir", "芬里爾 C", 279, 140, 22), mine("m3", 202, 229), mine("m4", 259, 163)],
    };
    if (name === "eyes") return {
      ball: {x: 55, y: 336},
      entities: [eye(111, 287, true), mob("eye2", "眼球", 161, 244), mine("m1", 208, 204),
        mine("m2", 246, 170), book(296, 127), boss(133, 143, 42)],
    };
    if (name === "bossTwoMines") return {
      ball: {x: 62, y: 365},
      entities: [boss(114, 309, 34), mine("m1", 178, 240), mine("m2", 226, 188),
        book(298, 111), eye(241, 307)],
    };
    if (name === "bossDirect") return {
      ball: {x: 144, y: 337},
      entities: [boss(177, 257, 47), {...entity("weak", "weakpoint", "弱點", 186, 217, 13), parentId: "boss"},
        eye(97, 215), mine("m1", 266, 62), mine("m2", 87, 366)],
    };
    return {
      ball: {x: 154, y: 347},
      entities: [boss(183, 257, 42), book(281, 162), eye(222, 307),
        mine("m1", 288, 117), mine("m2", 309, 353), mine("m3", 78, 129), mine("m4", 103, 376)],
    };
  }

  function get(id = defaultId) {
    return byId.get(id);
  }

  function makeExample(id = defaultId) {
    const selected = get(id) || get();
    const lap = selected.requiredCharges > 0;
    const example = getExample(selected.example);
    const internalTargets = example.entities.filter((item) => item.type === "fenrir" ||
      (item.type === "book" && selected.requiresBookWeakpoint));
    for (const item of internalTargets) {
      example.entities.push({ ...entity(`weakpoint-${item.id}`, "weakpoint", `${item.label}內弱點`, item.x, item.y, 8),
        parentId: item.id, internal: true });
    }
    return {...example, mode: "pierce", initialMines: 0, strength: lap ? 88 : 58};
  }

  globalThis.RouteStages = Object.freeze({width, height, defaultId, phases, get, makeExample});
})();
