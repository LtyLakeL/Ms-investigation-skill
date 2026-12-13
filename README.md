# 怪物彈珠關卡研究 Skill

讓 Codex 先讀[怪彈共通機制](skills/monster-strike-quest-research/references/mechanics.md)，看[三個實作範例](skills/monster-strike-quest-research/references/examples.md)，再逐關比對台日攻略與實戰影片，核對反彈、持雷消耗和機制順序。

**[安全邊界](skills/monster-strike-quest-research/SKILL.md#safety-boundaries)**　只分析既有資料與手動盤面。禁止連接或控制遊戲、即時讀取畫面及自動出手。

## 開始使用

[下載主分支](https://github.com/LtyLakeL/Ms-investigation-skill/archive/refs/heads/main.zip) 可使用[提示注入防護](skills/monster-strike-quest-research/SKILL.md#prompt-injection-防護)和 [Schema 2](skills/monster-strike-quest-research/references/tools.md#關卡欄位與版本)。需要指定版本可到 [Releases](https://github.com/LtyLakeL/Ms-investigation-skill/releases) 下載。

解壓後將 `monster-strike-quest-research` 整個資料夾放入一個 [Codex 技能目錄](https://developers.openai.com/codex/skills/)。主分支的資料夾在 `skills/` 下。

- 僅供單一專案使用時，放在專案根目錄下的 `.agents/skills/`。
- 供個人跨專案使用時，放在 `$HOME/.agents/skills/`。

同一工作區只啟用一個版本。開啟 Codex 新對話，試試這句話。

> `$monster-strike-quest-research` 研究「關卡名稱」，比對台日玩家的走法，標出影片時間和還無法確認的判定。

[研究流程](skills/monster-strike-quest-research/SKILL.md) · [反射、貫通與後續調校](skills/monster-strike-quest-research/references/tuning.md) · [量測工具](skills/monster-strike-quest-research/references/tools.md) · [非商用授權](LICENSE) · [第三方素材聲明](THIRD_PARTY_NOTICES.md)

**每關都不同。** [光滅絕、二代火黎與水星墓 EX](sites/) 只示範研究方法。各階段的目標、打法和參數都要用本關資料重新確認。
