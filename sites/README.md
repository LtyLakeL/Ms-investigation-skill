# 研究示範

這兩個網站示範如何用[關卡研究 Skill](../skills/monster-strike-quest-research/SKILL.md) 驗證不同的路線假設。使用 Skill 時無須安裝網站。

| 示範 | 研究問題 | 本機入口 |
| --- | --- | --- |
| [光滅絕](../skills/monster-strike-quest-research/references/philosophia.md) | 微調王和書的碰撞邊界，會改變命中順序嗎？ | [ms/1/index.html](ms/1/index.html) |
| [二代火黎](../src/abpisher/使用說明.md) | 本體清怪後，加農砲反彈會先打到誰？ | [ms/2/index.html](ms/2/index.html) |

解壓後用瀏覽器開啟 HTML，選階段、點圖放珠，再切換候選路線。模擬結果只供比對，實戰傷害與擊殺仍需驗證。

瀏覽器會直接連線至 GameWith 載入底圖。[光滅絕攻略](https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/586063) 和 [二代火黎攻略](https://xn--eckwa2aa3a9c8j8bve9d.gamewith.jp/article/show/464339) 等第三方素材的權利歸各自權利人所有，不在本專案授權範圍內。詳見[第三方素材與權利聲明](../THIRD_PARTY_NOTICES.md)。

## 重建與測試

在倉庫根目錄執行，建議使用 Python 3.10 以上及 Node.js 20 以上。

```sh
python tools/build.py --check
node src/philosophia/verify-engine.cjs
node src/philosophia/verify-reach.cjs ui
node src/abpisher/verify.cjs
```

修改引擎後執行 `python tools/build.py` 更新兩份 HTML。
