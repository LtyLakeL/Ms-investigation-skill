(() => {
  "use strict";

  // Centers read from GameWith's unmodified stage images using a 690px-high view.
  // Radii are adjustable contact estimates in planner units.
  function board(slug, imageHeight, viewLeft, viewWidth, entities, mines, start) {
    const position = (x, y) => ({ x: Math.round((x - viewLeft) / viewWidth * 360), y: Math.round(y / 690 * 448) });
    return {
      image: `https://img.gamewith.jp/img/${slug}.png`, imageWidth: 710, imageHeight,
      crop: [0, 0, 1, 1], bounds: { left: 13, right: 347, top: 64, bottom: 429 },
      defaultBall: position(...start),
      entities: [
        ...entities.map(([id, type, label, x, y, r, targetGroup, rx, ry, parentId]) => ({
          id, type, label, ...position(x, y), r,
          ...(targetGroup && { targetGroup }), ...(rx && { rx, ry }),
          ...(parentId && { parentId, internal: parentId !== "boss", locationSource: "screenshot-marker" }),
        })),
        ...mines.map(([x, y], index) => ({ id: `mine-${index + 1}`, type: "mine", label: "地雷", ...position(x, y), r: 9 })),
      ],
    };
  }

  // Awakened body estimates follow the visible center-to-weak-point offsets.
  // See rules-review.md. The artwork's square corners are not the hitbox.
  globalThis.RouteBoardsLate = {
    "6": board("80318d25b3706117027bb8f768388db7", 892, 457, 549, [
      ["book-upper", "book", "左上書", 530, 154, 31], ["book-lower", "book", "右下書", 930, 600, 31],
      ["zombie-top", "mob", "上方殭屍", 735, 132, 23, "zombie"], ["zombie-bottom", "mob", "下方殭屍", 734, 634, 24, "zombie"],
      ["gotham-left", "mob", "左側哥譚", 491, 378, 26, "gotham"], ["gotham-right", "mob", "右側哥譚", 974, 388, 27, "gotham"],
      ["eye-upper", "mob", "右上眼球", 873, 266, 18, "eye"], ["eye-lower", "mob", "左下眼球", 596, 477, 18, "eye"],
    ], [[621, 129], [500, 231], [866, 118], [963, 515], [845, 628]], [652, 302]),
    "6-link": board("ac8f3af47345e0eeae703e94d2362b9f", 898, 459, 545, [
      ["boss", "boss", "菲洛索菲亞", 733, 378, 66, null, 74, 68],
      ["book-upper", "book", "左上書", 535, 151, 31], ["book-lower", "book", "右下書", 927, 599, 31],
      ["gotham-left", "mob", "左側哥譚", 493, 371, 26, "gotham"], ["gotham-right", "mob", "右側哥譚", 974, 386, 26, "gotham"],
    ], [[621, 128], [497, 231], [862, 119], [965, 198], [965, 518], [843, 625], [605, 626], [497, 553]], [585, 255]),
    "6-awakened": board("5c5b0350f6e82040be265ac16d3bd735", 880, 454, 556, [
      ["boss", "boss", "覺醒菲洛索菲亞", 546, 371, 60],
      ["weakpoint", "weakpoint", "王弱點", 634, 364, 15, null, null, null, "boss"], ["eye-top", "mob", "右上眼球", 977, 94, 17, "eye"],
    ], [[616, 125], [860, 115], [966, 194], [497, 232], [499, 558], [603, 627], [847, 626], [968, 512]], [826, 579]),
    "7": board("99405bf663806fd8c813710c9a73cb38", 896, 459, 546, [
      ["book", "book", "內弱點書", 795, 285, 28],
      ["weakpoint-book", "weakpoint", "書本內弱點", 794, 279, 8, null, null, null, "book"],
      ["doll-ul", "mob", "左上土偶", 519, 142, 32, "doll"], ["doll-ur", "mob", "右上土偶", 949, 145, 33, "doll"],
      ["doll-l", "mob", "左側土偶", 522, 393, 34, "doll"], ["doll-pl", "mob", "下方左土偶", 800, 502, 32, "doll"],
      ["doll-pr", "mob", "下方右土偶", 944, 505, 32, "doll"], ["eye", "mob", "下方眼球", 596, 552, 18, "eye"],
    ], [[637, 116], [521, 252], [640, 267], [826, 372], [969, 372], [700, 423], [520, 490], [728, 632], [855, 633]], [710, 185]),
    "7-link": board("ee8cb9d5cb5bfb998db7c34076c312bc", 895, 458, 547, [
      ["boss", "boss", "菲洛索菲亞", 889, 207, 68, null, 75, 69],
      ["book", "book", "內弱點書", 603, 559, 27], ["eye", "mob", "王旁眼球", 793, 292, 18, "eye"],
      ["weakpoint-book", "weakpoint", "書本內弱點", 594, 557, 8, null, null, null, "book"],
    ], [[638, 115], [515, 245], [825, 371], [700, 421], [727, 631], [849, 633]], [747, 459]),
    "8": board("c02061c5692abe59bf30c4dc96dbb257", 895, 458, 547, [
      ["fenrir-top", "fenrir", "上方芬里爾", 732, 138, 29, "fenrir"],
      ["fenrir-bl", "fenrir", "左下芬里爾", 525, 578, 29, "fenrir"],
      ["fenrir-br", "fenrir", "右下芬里爾", 940, 578, 29, "fenrir"],
      ["weakpoint-fenrir-top", "weakpoint", "上方芬里爾內弱點", 732, 127, 9, null, null, null, "fenrir-top"],
      ["weakpoint-fenrir-bl", "weakpoint", "左下芬里爾內弱點", 522, 575, 9, null, null, null, "fenrir-bl"],
      ["weakpoint-fenrir-br", "weakpoint", "右下芬里爾內弱點", 928, 577, 9, null, null, null, "fenrir-br"],
    ], [[732, 235], [665, 353], [484, 456], [973, 455]], [801, 345]),
    "8-link": board("84c22bdb061f47335265eef32da99dfa", 893, 458, 548, [
      ["boss", "boss", "菲洛索菲亞", 731, 625, 65, null, 76, 64],
      ["book-left", "book", "左上書", 497, 238, 29], ["book-right", "book", "右上書", 972, 238, 29],
      ["eye-top", "mob", "上方眼球", 734, 91, 18, "eye"], ["eye-bottom", "mob", "王上方眼球", 732, 509, 18, "eye"],
    ], [[732, 232], [665, 352], [798, 351], [974, 455]], [845, 276]),
    "8-awakened": board("8cfdc841f514bdfb2ebcef1b15194176", 891, 457, 550, [
      ["boss", "boss", "覺醒菲洛索菲亞", 622, 217, 54],
      ["weakpoint", "weakpoint", "王弱點", 621, 294, 16, null, null, null, "boss"],
      ["eye-center", "mob", "中間眼球", 735, 351, 18, "eye"], ["eye-right", "mob", "右下眼球", 962, 643, 18, "eye"],
    ], [[733, 232], [662, 353], [802, 352], [482, 455], [976, 454]], [617, 560]),
  };
})();
