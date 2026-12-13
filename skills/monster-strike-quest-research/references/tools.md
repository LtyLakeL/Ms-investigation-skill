# 工具與資料契約

以下以 PowerShell 為例。Python 3.10 以上即可，取幀另用 PATH 上的 FFmpeg。先從實際使用的 Skill 取得腳本目錄。只在建立全新關卡時跑 init，各項工具可獨立使用。原專案已有資料格式時保留原件，另轉出供核對的資料即可。

```powershell
# 在本次使用的 SKILL.md 所在目錄執行
$S = (Resolve-Path -LiteralPath './scripts').Path
```

在同一 PowerShell 工作階段切回研究工作目錄後執行。

```powershell
python -B "$S/quest.py" init './research/my-quest' --name '關卡正式名稱'
```

## 登記來源和階段

init 建立 `quest.json`、`shots.jsonl`、`predictions.jsonl`、`legs.jsonl`。目錄已存在會拒絕覆寫。以下是虛構的欄位示例，實際操作要換成可回查的資料。

```json
{
  "schema": 1,
  "quest": "範例關",
  "aliases": ["日文名"],
  "sources": {
    "a": {"url":"local/match-a.mp4","origin":"match-a","region":"TW","split":"research","training_permission":"unverified"}
  },
  "phases": {
    "b2-before": {"board":"B2","objective":"先連結目標","transition":"兩隻都退場"}
  },
  "rules": [
    {"phase":"b2-before","claim":"本手先碰目標","status":"hypothesis","sources":["a"],"evidence_s":[12.2]}
  ]
}
```

來源 ID 用短字串，`origin` 指同一原始影片或場次。剪輯、重傳及同場不同視角要填同一組，需人工去重。split 預設 research，另可填 fit、validation、test。稽核會拒絕已登記的同組跨擬合、驗證與測試分割。規則須有 phase 和 sources，區別 observed、guide、hypothesis 與 player_policy 等證據類型。必要時增補原詞、出處樓層、版本、反例與可信度。

## 抽取連續畫格

```powershell
python -B "$S/frames.py" './local/match-a.mp4' --clip-origin 100 --start 112.25 --end 113.10 --out './research/my-quest/a-shot-1'
```

時間為秒，窗口左含右不含。例中片段第一幀對應原片 100 秒，抽取片內 12.25 到 13.10 秒前。完整原片通常用預設 0。工具從片頭解碼第一條影像串流，取原幀、以首幀為 PTS 零點，輸出 PNG、`window.json` 及 `frames.csv`。對長直播先準備時間可對回原片的短片，可避免從片頭反覆解碼。變速、跳剪或慢放分段另建時間對照。確認首末幀、重複幀和缺口，window_index 只代表窗口內的編號。CSV 的 x_px、y_px、visibility、event 需要逐幀填寫，工具不會自動辨識擊殺。

## 重播事件稽核

JSONL 每行一筆。shots.jsonl 是觀測，predictions.jsonl 是以同一初始狀態、同一事件字典得到的模擬，輸出前勿覆寫觀測。建議在快照另存球種、配置、持雷、牆狀態、座標版本和角度。預測必須從與原片相同的起點開始。事件可用 `wall:left`、`enemy:z1`、`pickup:m2`、`charge:reset`、`book:upper`、`weak:upper` 等穩定的具名 token，同類不同敵人使用不同 ID。

```json
{"id":"a-1","source":"a","phase":"b2-before","start_s":112.25,"end_s":113.08,"review":"frames","scope":"first_book","events":["wall:left","enemy:z1","book:upper"],"evidence":"a-shot-1/frames.csv，窗口 2–38","initial_mines":null,"mines_before_book":null,"kill":null}
```

相對應的預測例故意交換前兩次接觸，工具會報第一步不同，即使碰到同一本書。

```json
{"id":"a-1","phase":"b2-before","scope":"first_book","events":["enemy:z1","wall:left","book:upper"]}
```

- `review` 為 candidate 或 unclear 的資料不計分。frames 必須有 evidence。看不清中段時只比較確定的前綴，中間不要補猜測。已核對的未命中用 false，未觀測用 null。
- `scope` 兩檔須一致。turn 比到停球，需要 end_s。first_book 比到第一個 `book:` 事件，連同書的身份。prefix 僅比較已辨識的前 N 個事件。segment 比較指定窗口的完整事件，預測也要切到相同終點。不要把 prefix 當成整手命中。
- 報表依階段、範圍和資料分割分組。沒有預測的項目單列，序列分數不含時間誤差、持雷、傷害或死亡驗證，這些按原始事件證據另核對。同一場次的多個片段並非獨立影片。

```powershell
python -B "$S/quest.py" audit './research/my-quest' --out './research/my-quest/audit.json'
python -B "$S/quest.py" audit './research/my-quest' --predictions './research/my-quest/baseline.jsonl'
```

## 擦邊模型

每行一段沒有轉向的直線，球心端點和目標中心用同一裁切的正方形像素。px_per_unit 為每格像素，effective_axes 是已含彈珠的有效半軸，單位為格。中心和比例來自獨立地標，不能用命中標籤反推。若要比較舊座標與新座標，分兩檔使用相同 id。

```json
{"id":"a-1-leg-2","source":"a","phase":"b2-before","target":"z1","points_px":[[0,20],[100,20]],"center_px":[50,40],"px_per_unit":2,"effective_axes":{"circle":[10,10],"ellipse":[11,9]},"observed_hit":null}
```

```powershell
python -B "$S/grazes.py" './research/my-quest/legs.jsonl' --out './research/my-quest/grazes.json'
```

`distance` 是中心到有限線段的歐氏距離。各模型的 ratio 是按該形狀縮放的最近距離，≤ 1 算接觸。t 在 0 和 1 之間，endpoint 表示最近處在端點。disagree 標出值得回看的分歧球。within_1px_bound 是一像素平移的保守敏感區，不能視為統計置信度。只有 observed_hit 為 true／false 的才計分，同一圓形模型兼有命中與未中時才列可分性。兩個核對工具不加 --out 時輸出 UTF-8 JSON，加上時只建立新檔。
