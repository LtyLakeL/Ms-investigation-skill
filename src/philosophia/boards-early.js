/* Editable coordinates manually marked on the linked GameWith strategy screenshots. */
(() => {
  const imageBase = 'https://img.gamewith.jp/img/';
  const sourceUrl = 'https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/586063';

  function board(hash, imageHeight, visibleWidth, marks, mines) {
    const placed = marks.concat(mines.map(([x, y], index) => [
      `mine-${index + 1}`, 'mine', `地雷 ${index + 1}`, x, y, 10,
    ]));
    return {
      image: `${imageBase}${hash}.png`,
      imageWidth: 710,
      imageHeight,
      crop: [0, 0, 1, 1],
      sourceUrl,
      entities: placed.map(([id, type, label, x, y, r, parentId]) => ({
        id, type, label,
        targetGroup: id.split('-')[0],
        x: Math.round(x * 360 / visibleWidth),
        y: Math.round(y * 448 / 690),
        r,
        ...(parentId && { parentId, internal: true, locationSource: 'screenshot-marker' }),
      })),
    };
  }

  globalThis.RouteBoardsEarly = {
    1: board('0c9eb332686ba914b0a29462d8d8e85c', 913, 536, [
      ['zombie-right', 'mob', '右上殭屍', 482, 230, 34],
      ['zombie-left', 'mob', '左下殭屍', 53, 419, 34],
      ['gotham-top', 'mob', '上方哥譚', 268, 166, 36],
      ['gotham-left', 'mob', '左上哥譚', 50, 231, 36],
      ['gotham-right', 'mob', '右下哥譚', 483, 418, 36],
      ['gotham-bottom', 'mob', '下方哥譚', 270, 507, 36],
      ['book-center', 'book', '中央書本', 267, 330, 38],
    ], [[174, 242], [357, 242], [174, 424], [357, 424]]),

    2: board('c3349376f2fd57555430aedb9e3b9bfc', 911, 537, [
      ['zombie-top', 'mob', '上方殭屍', 171, 143, 24],
      ['zombie-bottom', 'mob', '下方殭屍', 372, 611, 24],
      ['doll-left', 'mob', '左側土偶', 83, 411, 34],
      ['doll-right', 'mob', '右側土偶', 455, 331, 34],
      ['eye-top', 'mob', '右上眼球', 472, 128, 19],
      ['eye-bottom', 'mob', '左下眼球', 66, 634, 19],
      ['book-center', 'book', '中央書本', 267, 382, 21],
      ['weakpoint-book-center', 'weakpoint', '中央書本內弱點', 271, 382, 8, 'book-center'],
    ], [[364, 120], [85, 220], [414, 215], [177, 306], [365, 458], [125, 525], [179, 637]]),

    3: board('42cc316c6710d778ae568762d3127cc9', 908, 539, [
      ['fenrir-left', 'fenrir', '左上芬里爾', 80, 220, 31],
      ['fenrir-right', 'fenrir', '右上芬里爾', 464, 220, 31],
      ['fenrir-bottom', 'fenrir', '下方芬里爾', 269, 607, 31],
      ['weakpoint-fenrir-left', 'weakpoint', '左上芬里爾內弱點', 76, 219, 9, 'fenrir-left'],
      ['weakpoint-fenrir-right', 'weakpoint', '右上芬里爾內弱點', 465, 217, 9, 'fenrir-right'],
      ['weakpoint-fenrir-bottom', 'weakpoint', '下方芬里爾內弱點', 269, 600, 9, 'fenrir-bottom'],
    ], [[194, 316], [346, 316], [269, 375], [194, 432], [346, 432]]),

    4: board('ec1f6ef186998eeb3422e4ef6dd8ea35', 908, 539, [
      ['eye-upper-left', 'mob', '左上眼球', 59, 140, 20],
      ['eye-upper-right', 'mob', '右上眼球', 355, 238, 19],
      ['eye-lower-left', 'mob', '左下眼球', 169, 531, 20],
      ['eye-lower-right', 'mob', '右下眼球', 483, 631, 20],
      ['boss-center', 'boss', '菲洛索菲亞（中途）', 271, 385, 50],
      ['book-upper', 'book', '左上書本', 188, 310, 23],
      ['book-lower', 'book', '右下書本', 357, 464, 23],
    ], [[168, 137], [280, 137], [50, 255], [50, 366], [492, 392], [492, 506], [247, 631], [358, 631]]),

    5: board('5db28c2c6583b221571d425ad91e447c', 904, 542, [
      ['doll-upper-left', 'mob', '左上土偶', 61, 287, 34],
      ['doll-lower-left', 'mob', '左下土偶', 61, 473, 34],
      ['doll-upper-right', 'mob', '右上土偶', 431, 190, 34],
      ['doll-lower-right', 'mob', '右下土偶', 416, 609, 34],
      ['book-center', 'book', '中央書本', 271, 383, 22],
      ['weakpoint-book-center', 'weakpoint', '中央書本內弱點', 271, 380, 8, 'book-center'],
    ], [[180, 119], [221, 267], [380, 383], [516, 385], [218, 493], [178, 644]]),
  };
  // Ball-center turning lines from the two broadcast layouts. Other boards
  // keep their own marks. Entity radii above exclude the 7-unit ball.
  globalThis.RouteBoardsEarly[1].bounds = {left:17,right:340,top:68,bottom:424};
})();
