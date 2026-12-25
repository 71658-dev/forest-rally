# 林道拉力賽

![林道拉力賽的載入畫面：27 號賽車停在森林賽段的起點拱門前](docs/loading.jpg)

> **完全由 AI 設計開發：Claude + Gemini，搭配 Blender 製作 3D 賽車。**

在瀏覽器玩的 3D 拉力賽車遊戲。有「暮林」與「雲山」兩個賽段，可選傍晚、夜間、晨霧或雨天，用鍵盤、觸控或手把操作。

## 由 AI 設計開發

這個專案由人提出想法、試玩和決定方向，設計與開發都交給 AI 完成。

| 工具 | 負責的部分 |
|---|---|
| **Claude** | 遊戲設計、全部程式、車輛物理、賽段、畫面與介面、測試，以及操作 Blender 建模 |
| **Gemini** | 概念圖，以及天空、星空、遠山、林地、灌木、泥濺、路面胎痕、沙塵、排氣管火焰、彎道牌的貼圖 |
| **Blender** | 製作 27 號賽車的 3D 模型，約 350 萬面，再減面成遊戲版本 |

森林與地面的實景素材、觀眾模型、引擎錄音、3D 程式庫和字型來自開放授權的專案，列在[素材授權](#素材授權)。

## 線上玩

**https://71658-dev.github.io/forest-rally/**

用電腦或手機的瀏覽器開啟就能玩。第一次要下載約 16 MB（流暢畫質）或 24 MB（精細畫質）。

推送 `src/` 的更新到 `main` 後，網站會自動更新。

## 離線玩

用 Chrome、Edge、Firefox 或 Safari 開啟 `dist/林道拉力賽_離線版.html`，不需要網路，也不用安裝。

`dist/` 是產生出來的檔案，不放進 git。從 git 重新取得專案後，照下面的步驟產生。

## 開發

需要 Node.js 18 以上。

```bash
npm install     # 第一次要安裝
npm start       # 開 http://localhost:8080，改完重新整理就能看到
npm run build   # 重新產生離線版
```

`npm start` 開的是線上版，3D 程式庫與字型會從網路載入，所以開發時需要網路。直接點兩下 `src/index.html` 無法執行。

## 操作

### 手機與平板

| 位置 | 功能 |
|---|---|
| 左下 | 左右滑動轉向，滑得越遠轉得越多 |
| 右下的油門與煞車 | 手指越往上，力道越大，上方會顯示百分比。手指可直接從油門滑到煞車 |
| 手煞車 | 按住甩尾 |
| 右上的暫停 | 隨時暫停，繼續前會倒數 3、2、1。切到其他程式或轉動螢幕也會自動暫停 |

選單與暫停畫面的「觸控設定」可改成左右按鍵轉向，也可調整踏板反應、控制大小、左右手位置與全螢幕。

### 電腦

| 按鍵 | 功能 |
|---|---|
| 方向鍵或 W A S D | 駕駛 |
| 空白鍵 | 手煞車 |
| C | 切換視角 |
| R | 回賽道 |
| P | 暫停 |
| M | 靜音 |

電腦較慢時，在選單選「流暢畫質」。

### 天氣

- **晨霧**：能見度低，要靠副駕報路。霧的濃淡會沿路變化。
- **雨天**：路面較滑，抓地力少 12%，所以獎牌標準放寬 3 秒，最佳紀錄也和乾地分開。車輪會甩起水花，車內視角有雨刷。

### 手把

| 按鍵 | 功能 |
|---|---|
| 左搖桿 | 轉向 |
| RT、LT | 油門、煞車 |
| A | 手煞車；在選單是選擇 |
| 十字鍵或左搖桿 | 在選單移動 |
| B | 在選單返回 |
| Y | 切換視角 |
| Back | 回賽道 |
| Start | 暫停 |

## 檔案

| 位置 | 內容 |
|---|---|
| `src/index.html` | 選單與畫面資訊 |
| `src/game.js` | 主程式：畫面、操作、計時、選單 |
| `src/sim.js` | 車輛物理與自動駕駛 |
| `src/stage.js` | 兩個賽段的路線與地形 |
| `src/world.js` | 天空、地面、路面、石頭、沙塵 |
| `src/weather.js` | 雨絲、濕路面與積水倒影 |
| `src/light.js` | 陽光陰影（近處陰影分批重畫）與車燈 |
| `src/pictures.js` | 下載圖片，並請瀏覽器在背景解開 |
| `src/squeeze.js` | 載入時由顯示卡壓縮貼圖，並清掉換下來的賽段 |
| `src/scenery.js` | 林下植物、岩石、圍籬、石牆、草捆、旗幟、小木屋、落葉與遠山 |
| `src/crowd.js` | 觀眾 |
| `src/trackside.js` | 拱門、警示帶、彎道牌、原木堆 |
| `src/sound.js` | 聲音：引擎用實錄循環，其他音效由程式合成 |
| `src/engine.mp3`、`src/engine.json` | 引擎聲循環，以及每段的位置與轉速 |
| `src/light.js` | 陽光陰影與車燈 |
| `src/air.js` | 薄霧、光暈、陽光光束與車漆倒影 |
| `src/film.js` | 色調，以及精細畫質的接觸陰影、動態模糊、夜間光束與顆粒 |
| `src/cockpit.js` | 車內視角：烘焙內裝、方向盤與即時儀表 |
| `src/touch.js` | 手機平板的觸控操作與設定 |
| `src/gamepad.js` | 用手把操作選單與暫停 |
| `src/pace.js` | 依電腦速度自動調整解析度 |
| `src/loading.js` | 載入畫面與進度 |
| `src/*.webp`、`src/*.json` | 貼圖與模型 |
| `offline/fonts/` | 離線版用的字型，只含目前用到的中文字 |
| `docs/` | README 用的圖片 |
| `tools/` | 開發伺服器與離線版打包程式 |

新增的中文字如果不在 `offline/fonts/` 裡，離線版會改用電腦內建的字型顯示。

## 素材授權

- 地面、植物與岩石：[Poly Haven](https://polyhaven.com)，CC0
- 天空、遠山、林地地面、泥濺、路面胎痕、沙塵、排氣管火焰與彎道牌（`sky_*`、`hills`、`floor*`、`mud`、`ruts*`、`dust`、`flame`、`board`），以及 `cards*` 下方兩排的越橘、石楠、蕨與草：以 Gemini 生成
- 賽車（`car.json`、`carpaint*`、`cockpit*`）：由 Claude 操作 Blender 製作，車上的品牌與人名皆為虛構
- 觀眾模型與動作：[Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)，MIT
- 引擎聲（`engine.mp3`）：TheLittleCrow 錄製的 [Mini Cooper S 2019](https://freesound.org/people/TheLittleCrow/packs/37350/)，CC0，取自 Freesound，再剪成不同轉速的循環
- 3D 程式庫：[three.js](https://threejs.org)，MIT
- 字型：Noto Sans TC、Saira Condensed，SIL OFL

授權全文在 `licenses/`。
