# 光滅絕案例與回測方法

這是光滅絕「滅國的大法官／滅国の大法官」（菲洛索菲亞／フィロソフィア）的研究快照，供回歸與方法示範。換關、版本改動或新畫面時重新認盤。

## 可重現的部分

- 先核對 [GameWith 分階段攻略](https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/586063)、[巴哈姆特 JW 討論](https://forum.gamer.com.tw/C.php?bsn=25052&snA=97077)、[日版分關影片](https://www.youtube.com/watch?v=dynvFb4pXFE) 及 [台版示範](https://www.youtube.com/watch?v=ZY9RklbsM3s)。
- 在 Ms-investigation-skill 倉庫開啟 `sites/ms/1/index.html`。在 `src/philosophia/` 查看分關盤面 `boards-early.js`、`boards-late.js`、規則 `stages.js`、校準 `stage-calibration.js`、搜尋 `engine.js` 和互動介面 `app.js`。
- 在倉庫根目錄執行 `node src/philosophia/verify-engine.cjs` 和 `node src/philosophia/verify-reach.cjs ui`。修改後用 `python tools/build.py` 重建。只有 Skill 時，可把下方公開影片作為重新量測的起點。
- 原始研究檔、逐幀截圖及影片未隨倉庫提供。要複驗下方結果，先依 [逐幀量測](measurement.md) 重新取得可核對的觀測，再依 [資料契約](tools.md) 登錄樣本。

## 避免把研究假設混成遊戲規則

- 道中一、道中二及王一的殭屍按同手連齊在場殭屍再打書處理。漏一隻屬未達標的對照。敵方回合後才能確認有沒有復活。別把「第二手全清」設為固定開局。
- 打書階段採先碰指定目標、入書前持至少兩雷的保守條件。某些階段來自玩家操作要求，按 `mineRuleSource` 區分。逐次計拾雷與耗雷，區別書身和內弱點。起手未知不填零，只有持雷下限足夠才可說滿足。
- 對王連結階段區別第一次碰王、繞壁充能、中途撞怪消耗及最終進書。王二、覺醒後、沒有書及三復活怪各有不同目標。三隻芬里爾分開核對串聯、有效弱點及同手死亡。台日隊伍和 SS 差異另記。
- 目前路線助手支援起手和方向篩選、三壁備選、持雷設定、削血及部分路線提示。標示未達標，不能宣稱保證擊殺。保留透明彈珠外圈和球心。外圈直徑約為盤面寬 52/360，模擬球半徑取 7。玩家介面不含標記編輯、地雷能力切換及 JSON 匯出。

## 哪些球能區分假設

| 片段 | 主要診斷 |
|---|---|
| [台版 TK，3 分 39 秒](https://www.youtube.com/watch?v=6H4KRonqGoU&t=218s) | 球心距離 71.89，修正中心後 72.88，再修比例後 73.43。半徑 73 才由命中翻為掠過 |
| [日版 SK，3 分 47 秒](https://www.youtube.com/watch?v=ZD1etja65Zo&t=226s) | 原先橢圓誤判，重定位後圓形與橢圓都預測掠過 |
| [日版 G9](https://www.youtube.com/watch?v=0ouy-uIZQcc&t=331s) | 兩形狀分歧。王心暫取兩書中點，僅改採場心便翻判，輪廓仍未定案 |
| [日版 N4](https://www.youtube.com/watch?v=Ne96TdECe9U&t=5328s) | 右上眼 → 上壁 → 上書。重定位後用舊半徑 41 仍去下書，44 可重現可見段 |
| [日版 DU](https://www.youtube.com/watch?v=8cft0Yilm_4&t=50s) | 45.48 格確有接觸，現行上書半徑 44 漏判。46 是同批資料試出的候選 |
| [台版 MZ／MB](https://www.youtube.com/watch?v=K9ZdesZ047E&t=163s) | 同手去回程，排除該影片的書心投票會令 MB 翻判。下書 41 仍不穩定 |

本輪 21 部提供定位，20 部有重跑軌跡。以 360 × 448 顯示，王、上書、下書中心約 (180.81, 249.15)、(124.08, 199.41)、(237.54, 298.90)，有效半徑 73、44、41。41 段有 33 段可辨、32 段相符，其餘 8 段不計分。另有 7 手比到第一本書和 8 手部分順序，與前述片段有重疊。這些是舊樣本回測基線，不能用來填新觀測。

重新量測時，將每段的影片來源、球心軌跡、目標中心、比例和觀測結果分別填入 `source`、`points_px`、`center_px`、`px_per_unit`、`observed_hit`。用 `scripts/grazes.py` 比對圓形和橢圓形，用 `scripts/quest.py audit` 比對事件。只看清楚局部時以 prefix 標註，保留第一個分歧。

## 資料擴充

Schema 2 在 quest.json 宣告 `"extensions":["philosophia"]`。觀測範例只顯示擴充部分。

```json
{"extensions":{"philosophia":{"initial_mines":2,"mines_before_book":null,"linked":true,"charge_count":null}}}
```

起手與觸書前的持雷數為 0–4 整數，linked 為比較終點時傷害連結是否成立，charge_count 為當時仍有效的充能牆數（0–4）。以比較終點碰撞前一刻為準。看不清是否重置就留 null。

可用 `"scope":"until","until":"book"` 比到第一本具名的書，另列 same_endpoint。要與舊報表直接比對可保留 `"scope":"first_book"` 及 same_book。兩種比較都要核對第一本是上書還是下書，並逐項核對中間牆序和碰撞。Schema 1 仍從記錄頂層讀取原來的兩個持雷欄位。
