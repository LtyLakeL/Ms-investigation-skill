# Ms-investigation-skill

用《怪物彈珠》台日攻略和實戰影片研究關卡，再把碰撞順序、盤面狀態和地圖座標做成可以點圖放珠的路線助手。倉庫包含兩個可直接開啟的網站、關卡引擎原始碼，以及可用於其他關卡的 Codex Skill。

## 玩家的使用方法

[下載整個倉庫](https://github.com/LtyLakeL/Ms-investigation-skill/archive/refs/heads/main.zip)，解壓後用瀏覽器開啟下表的 HTML 檔。GitHub 檔案頁顯示原始碼，下載後才可操作。

| 關卡 | 本機入口 | 建議先檢查 |
| --- | --- | --- |
| 光滅絕 · 菲洛索菲亞 | [sites/ms/1/index.html](sites/ms/1/index.html) | 持雷數、殭屍同手處理、傷害連結、充能牆和打書順序 |
| 二代火黎 · 亞布匹薩 | [sites/ms/2/index.html](sites/ms/2/index.html) | 轉場後剩餘敵人、本體移動和加農砲的反彈次序 |

1. 切到與實戰相同的道中、王關和階段，確認場上還有哪些敵人。
2. 點選彈珠的中心位置，依該關調整持雷、擊種或移動距離。
3. 在盤面下方切換候選，逐段核對接觸順序。可降低提示線濃度，對照底圖紋理。

路線由瀏覽器依目前狀態計算。碰撞範圍、移動距離和減速都有估計成分。「符合條件」只表示通過目前模型的判斷，實戰傷害和擊殺結果仍需自行確認。

## 用 Skill 研究新關卡

將 [skills/monster-strike-quest-research](skills/monster-strike-quest-research) 整個資料夾複製到 Codex 的個人技能目錄，例如 `~/.codex/skills/`。保留 `SKILL.md`、`agents`、`references`、`scripts` 和 `assets` 的相對位置。已有同名版本時先比較差異，避免覆蓋自訂規則。

在新對話中可以這樣開始。

> $monster-strike-quest-research 請研究「關卡名稱」，核對台日攻略與影片，分開交付研究頁和可點圖放珠的玩家網站。看不清楚的事件留空，先不上線。

- [研究流程](skills/monster-strike-quest-research/SKILL.md) 涵蓋認關、資料來源、逐幀測量與出手驗證。
- [資料欄位和工具](skills/monster-strike-quest-research/references/tools.md) 說明如何建立研究目錄、比對事件和檢查擦邊。
- [光滅絕案例](skills/monster-strike-quest-research/references/philosophia.md) 示範如何用同一球檢查不同碰撞假設。
- [玩家網站規格](skills/monster-strike-quest-research/references/site.md) 及 [二代火黎範例](src/abpisher/使用說明.md) 說明如何串接新關卡的資料和引擎。

## 重建和測試

直接使用網站不需要安裝工具。開發時建議使用 Python 3.10 以上及 Node.js 20 以上，從倉庫根目錄執行。只有從影片取幀時需要額外安裝 FFmpeg。

```sh
python tools/build.py --check
node src/philosophia/verify-engine.cjs
node src/philosophia/verify-reach.cjs ui
node src/abpisher/verify.cjs
```

第一行在暫存目錄重建並逐位元組比對兩個網站，後三行檢查引擎、起點和事件順序。模擬測試的通過比例不能當成實戰勝率。

修改 [光滅絕引擎](src/philosophia/) 或 [二代火黎模型](src/abpisher/) 後，執行 `python tools/build.py` 更新兩份 HTML。要用區域伺服器預覽可執行下列指令，再開啟 [光滅絕](http://127.0.0.1:8000/ms/1/) 或 [二代火黎](http://127.0.0.1:8000/ms/2/)。

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory sites
```

架設靜態網站時以 `sites/` 為網站根目錄。各關的 `index.html` 也可以單獨使用。建置與測試均不會自動發布。

## 素材與授權

本專案為非官方研究工具。關卡底圖透過瀏覽器向 GameWith 載入，需網路連線。可查閱 [光滅絕攻略](https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/586063) 和 [二代火黎攻略](https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/464339)。倉庫未收錄原片、逐幀截圖或遊戲圖檔。遊戲、商標、外部攻略和影片權利歸原權利人所有。

- 網站、程式、範本、模型設定及測試採用 [PolyForm Noncommercial 1.0.0](LICENSES/PolyForm-Noncommercial-1.0.0.txt)。
- 原創 Markdown 文件與 Skill 文字說明採用 [CC BY-NC 4.0](LICENSES/CC-BY-NC-4.0.txt)。

請依 [LICENSE](LICENSE) 保留適用的授權和署名資訊。商業用途須另取得許可。
