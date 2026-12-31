# 林道拉力賽

![暮林賽段：27 號賽車壓過泥地上的水窪，水花往兩側噴開，水面映出樹林](docs/hero.jpg)

> **完全由 AI 設計開發：Claude + Gemini，搭配 Blender 製作 3D 賽車。**

在瀏覽器玩的 3D 拉力賽車遊戲。有「暮林」與「雲山」兩個賽段，可選傍晚、夜間、晨霧或雨天，用鍵盤、觸控或手把操作。

- **乾地與濕地**：同一條賽道有乾硬的土路，也有泥濘的路段。濕泥比較滑，水窪會映出天空和樹。
- **水花與沙塵**：車輪壓過水窪會往兩側噴出水幕，再散成水滴，開在乾地則揚起沙塵；陽光照得到的地方才會發亮。
- **自動駕駛**：車子自己甩尾過彎、跑完賽道，你可以自由轉動視角欣賞風景，也能停住畫面慢慢看。
- **接近真車的避震**：彈簧、行程和車輪重量參考礫石拉力賽車的公開資料，車輪會跟著胎痕和凹洞上下動。
- **Blender 製作的場景**：賽車、路面、樹木、草叢、小木屋、拱門和路牌都在 Blender 裡做成。

## 遊戲畫面

| | |
|:---:|:---:|
| ![暮林賽段的乾土路，陽光從樹間照下來，賽車後方揚起沙塵](docs/forest.jpg)<br>暮林，傍晚的乾地 | ![雲山賽段的泥地，賽車壓過水窪濺起水花](docs/mountain.jpg)<br>雲山，傍晚的濕地 |
| ![夜間賽段，車燈照亮前方的彎道，天上有星星](docs/night.jpg)<br>暮林，夜間 | ![晨霧中的雲山賽段，賽車駛向右髮夾彎](docs/fog.jpg)<br>雲山，晨霧 |
| ![雨中的雲山賽段，賽車在泥地上甩起水花](docs/rain.jpg)<br>雲山，雨天 | ![車內視角，看得到方向盤、即時儀表與中控開關](docs/cockpit.jpg)<br>車內視角 |
| ![從側面看賽車飛躍，四個車輪在空中垂下](docs/jump.jpg)<br>飛躍時車輪垂下 | ![從側面看賽車落地，前避震壓縮，車頭下沉](docs/landing.jpg)<br>落地時避震壓縮 |

以上都由遊戲程式直接算出，使用精細畫質，沒有顯示計時、報路和時速等資訊。最後兩張換到車側的鏡頭拍攝，在「自動駕駛」裡可以看到這樣的角度。

## 由 AI 設計開發

這個專案由人提出想法、試玩和決定方向，設計與開發都交給 AI 完成。

| 工具 | 負責的部分 |
|---|---|
| **Claude** | 遊戲設計、全部程式、車輛物理、賽段、畫面與介面、測試，以及操作 Blender 建模 |
| **Gemini** | 概念圖，以及林地、泥濺、排氣管火焰的貼圖 |
| **Blender** | 製作 27 號賽車的 3D 模型，約 350 萬面，再減面成遊戲版本；賽道的乾土與濕泥；所有的樹、灌木和草叢，由一根根針葉和葉片長成，再算成貼圖；小木屋、瞭望台、原木堆與路牌；充氣拱門、布條與旗子的皺褶由布料模擬算出；四種天氣的天空與雲、兩個賽段四周的遠山，以及樹林裡的明暗由光線追蹤算出 |

地面與岩石的實景掃描、觀眾模型、3D 程式庫和字型來自開放授權的專案，列在[素材授權](#素材授權)。

## 線上玩

**https://71658-dev.github.io/forest-rally/**

用電腦或手機的瀏覽器開啟就能玩。第一次下載約 10 MB 就能開始，其餘的細節貼圖會在開始後陸續補上，電腦總共約 25 MB（流暢畫質）或 31 MB（精細畫質），手機的流暢畫質約 22 MB，另外還有字型與 3D 程式庫。

手機、平板和使用內建顯示晶片的電腦，預設是流暢畫質，其他電腦預設是精細畫質，都可以在選單更換。

在電腦上，流暢畫質也用完整大小的圖片和立體的近樹模型（距鏡頭約 18 公尺內，精細畫質是 30 公尺），草和樹葉按遮住多少畫面呈現；和精細畫質的差別在每張畫面的處理，例如沒有多張累積、接觸陰影和動態模糊。手機和平板的流暢畫質為了省記憶體，仍用小圖，也不放近樹模型。

### 全螢幕

- 按「出發」就會進入全螢幕，手機會同時轉成橫向。iPad 要先按右上角的「全螢幕」。
- 右上角的按鈕或 `F` 鍵可隨時切換，遊戲會記住你的選擇。按 `Esc` 會離開全螢幕並暫停。
- 用瀏覽器選單把網站「安裝」或「加到主畫面」後，從圖示開啟就是全螢幕。
- iPhone 若不能直接全螢幕，請在 Safari 點「分享」，選「加入主畫面」，再從主畫面開啟。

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
| F | 全螢幕開關 |

電腦較慢時，在選單選「流暢畫質」。

### 自動駕駛

在主選單按「自動駕駛」，車子會照選好的賽段和天氣自己開，過彎時像真的拉力車手一樣甩尾。跑完後畫面變暗，再從起點重新出發，直到你按「主選單」。這個模式不計時，也不會動到最佳紀錄、獎牌和駕駛時的視角設定。

| 視角 | 看到的畫面 |
|---|---|
| 車後、車側、空拍 | 繞著車子看，可以轉到任何方向。鏡頭會避開樹林和山坡，必要時自動靠近或升高 |
| 路邊 | 站在路旁看車子經過，再換到下一個地點 |
| 車頂 | 坐在車頂四處看風景 |
| 車內 | 從駕駛座看，能轉頭的範圍較小 |

| 動作 | 觸控 | 滑鼠與鍵盤 | 手把 |
|---|---|---|---|
| 轉動視角 | 單指拖曳 | 按住拖曳，或方向鍵、W A S D | 左右搖桿 |
| 拉近、拉遠 | 雙指開合 | 滾輪，或 E、Q | RT、LT |
| 換視角 | 下方的按鈕 | 1 到 6，或 C | Y |
| 停住畫面，仍可轉動視角 | 暫停 | 空白鍵或 P | Start |
| 回主選單 | 主選單 | 主選單按鈕 | B |

按鈕幾秒後會自動隱藏，點一下畫面就會再出現。再按一次同一個視角，會回到它原本的角度。

### 車輛反應

- 四個輪子各有自己的懸吊、轉速與載重。避震照礫石拉力賽車的公開資料設定：行程 27 公分、每公釐 20 牛頓的彈簧，加上防傾桿、兩段阻尼、觸底緩衝，以及車輪本身的重量和輪胎彈性。
- 車輪感覺得到畫面上的胎痕、泥脊和水窪凹洞。煞車時車頭下沉，過彎時車身外傾，單邊壓到路肩會被拖慢並帶偏。
- 輪胎的抓地力由加速、煞車和轉彎共用：煞車踩太重就轉不進彎，油門太重會打滑。路邊的鬆石較滑。
- 飛躍時前輪先離地，車頭會往下沉，車輪在空中垂下，落地時懸吊壓縮再回彈。
- 擦撞樹木會讓車身偏轉，正面撞上幾乎會停下。
- **輔助駕駛**：把煞車控制在快要鎖死之前、限制打滑，並幫忙收住甩尾。**純手動甩尾**的輔助很少，車輪較容易鎖死和空轉。
- 用手把駕駛時，落地、碰撞、滑行與路外顛簸會震動（瀏覽器與手把需支援）。

### 獎牌

| 賽段 | 特色 | 金牌 | 銀牌 | 銅牌 |
|---|---|---|---|---|
| 暮林 | 高速林道，三處飛躍 | 1:22 | 1:32 | 1:48 |
| 雲山 | 連續髮夾上山，再衝下長坡 | 1:30 | 1:42 | 2:00 |

雨天的標準各放寬 3 秒。

### 路面與天氣

- **乾地與濕地**：每條賽道都有乾土和濕泥的路段，濕泥抓地力少 13%，水窪會映出天空和樹，車輪甩起的是泥水，不是沙塵。壓過水窪會往兩側噴出水花，越快噴得越高。
- **晨霧**：能見度低，要靠副駕報路。霧的濃淡會沿路變化。
- **雨天**：路面較滑，抓地力少 12%，最佳紀錄也和其他天氣分開。車輪會甩起水花，車內視角有雨刷。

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
| `src/sim.js` | 車輛物理（四輪懸吊、輪胎、傳動、碰撞），以及過終點後把車停下來的駕駛 |
| `src/slide.js` | 自動駕駛的車手：入彎前拉手煞車讓車尾滑出去，再用方向盤控制角度、用油門控制轉彎的鬆緊 |
| `src/stage.js` | 兩個賽段的路線與地形 |
| `src/world.js` | 天空、地面、路面 |
| `src/rocks.js` | 大石頭、岩石與石牆的石塊：只畫視野內的，依畫面上的大小選三種細節之一 |
| `src/dust.js` | 沙塵與水花：每團沙塵是 32 格會翻滾散開的雲，每片水幕是 16 格會裂成水滴的水，依太陽方向混合六個方向的受光；也畫飛起的碎石、水滴與泥點 |
| `src/spray.js` | 水窪的位置，以及車輪壓過時水往哪裡噴 |
| `src/bumps.js` | 車輪感覺到的路面高低，由 `tools/blender/ground.py` 產生 |
| `src/weather.js` | 雨絲、濕路面與積水倒影 |
| `src/light.js` | 陽光陰影（近處陰影分批重畫）與車燈 |
| `src/shade.js` | 樹林裡的光：每個位置照到多少天空光與地面反光，讀取 `shade_*.webp` |
| `src/forest.js` | 觀眾、房子與每一棵樹的位置，遊戲和 Blender 共用 |
| `src/pictures.js` | 下載圖片，並請瀏覽器在背景解開；決定哪些裝置用完整的圖與近樹模型 |
| `src/detail.js` | 先用小貼圖開始遊戲，再逐步換成完整貼圖 |
| `src/squeeze.js` | 載入時由顯示卡壓縮貼圖，並清掉換下來的賽段 |
| `src/scenery.js` | 林下植物、圍籬，以及岩石與石牆的位置、草捆、旗幟、小木屋、落葉與遠山 |
| `src/plants.js` | 樹木與草叢，近處用立體枝葉（手機的流暢畫質除外），遠處換成圖片；草和樹葉按覆蓋比例呈現 |
| `src/outlines.js` | 每種遠樹圖片的輪廓，空白處不必畫；`trees.webp` 或 `trees2.webp` 改過後要重跑 `python tools/outlines.py` |
| `src/crowd.js` | 觀眾 |
| `src/trackside.js` | 擺放拱門與彎道牌，以及警示帶、原木堆 |
| `src/cloth.js` | 充氣拱門、布條、旗子，以及它們的桿子、拉帶和鼓風機 |
| `src/signs.js` | 彎道牌、里程牌、木樁與標竿的形狀和材質 |
| `src/sound.js` | 聲音：碎石、風、落地、起跑燈與報路，並啟動引擎聲 |
| `src/engine.js` | 引擎聲：逐一計算四個汽缸點火、排氣管、換檔斷火、收油回火、直齒變速箱與渦輪 |
| `src/air.js` | 薄霧（在模型的頂點上計算）、光暈、陽光光束與車漆倒影 |
| `src/film.js` | 色調（事先算成一張查色表，兩種畫質共用）、畫面四角稍暗，以及精細畫質的多張累積（少畫一些點，再把前幾張拼成完整解析度）、接觸陰影、動態模糊、夜間光束與顆粒 |
| `src/under.js` | 車子對周圍地面的影響：車底擋住天空光的影子、尾燈照在路上的光、壓平車下的草 |
| `src/cockpit.js` | 車內視角：烘焙內裝、方向盤、駕駛的手臂與即時儀表 |
| `src/touch.js` | 手機平板的觸控操作與設定 |
| `src/watch.js` | 自動駕駛模式的鏡頭：六種視角、轉動與縮放、避開樹林和山坡 |
| `src/screen.js` | 全螢幕與手機轉橫向 |
| `src/app.webmanifest` | 安裝到主畫面時的名稱、圖示與全螢幕設定 |
| `src/gamepad.js` | 用手把操作選單與暫停，以及駕駛時的震動 |
| `src/pace.js` | 讓每張畫面在螢幕上停留一樣久，再依顯示卡實際花的時間決定畫多少點 |
| `src/loading.js` | 載入畫面與進度 |
| `src/*.webp`、`src/*.json` | 貼圖與模型 |
| `offline/fonts/` | 離線版用的字型，只含目前用到的中文字 |
| `docs/` | README 用的圖片 |
| `forest_rally_assets/` | 原始素材圖，遊戲用的貼圖由此加工而成 |
| `rally_car_27/` | 賽車原始檔：Blender 檔、GLB、算圖與建模程式 |
| `tools/` | 開發伺服器與離線版打包程式 |
| `tools/blender/` | 樹木與灌木的產生程式：`trees.py` 用 Blender 長出植物並拍照，`far.py` 由近處的樹拍出遠處的樹，`pack.py` 合成遊戲貼圖 |
| `tools/blender/houses.py`、`timber.py`、`rocks.py` | 用 Blender 製作小木屋與瞭望台、原木堆與倒木、石頭的裂縫和石牆。`rocks.py -- thin` 只重算石頭從遠處看的簡化形狀 |
| `tools/blender/car.py`、`tools/car-model.mjs` | 算出賽車的角落陰影、板件接縫與螺絲：先用 `car-model.mjs` 拆出模型，由 `car.py` 在 Blender 烘焙，再合回 `car.json` |
| `tools/car-far.mjs` | 由 `car.json` 算出開車時用的精簡模型 `car_far.json`（約四分之一的三角形），賽車模型改過後要重跑 |
| `tools/blender/ground.py` | 用 Blender 做出賽道的兩種路面：乾土（裂紋、碎石、淺胎痕）與濕泥（深胎痕、擠起的泥、積水的凹洞），拍成 `dry*` 與 `wetmud*` |
| `tools/blender/light.py`、`tools/stage-export.mjs` | 算出樹林裡的光：`stage-export.mjs` 輸出兩個賽段的地形與每一棵樹，`light.py` 在 Blender 以光線追蹤算出每平方公尺照到多少光，存成 `shade_*` |
| `tools/blender/sky.py`、`clouds.py` | 用 Blender 算出傍晚、夜間、晨霧、雨天的天空：真實的大氣散射，加上由 `clouds.py` 產生形狀的立體雲，存成 `sky_*` |
| `tools/blender/hills.py`、`near.py` | 兩個賽段各一整圈不重複的遠山，種了約 50 萬棵遊戲裡的樹（`near.py`），存成 `hills_*`：一張是顏色，一張是陽光、月光與距離，由遊戲依天氣打光加霧 |
| `tools/blender/dust.py`、`puffs.py` | 三種沙塵各 32 格：`puffs.py` 算出翻滾的氣流，`dust.py` 用 Blender 從六個方向各打一次光，存成 `dust.webp` |
| `tools/blender/water.py` | 三種水花各 16 格：算出十三萬顆水滴從水幕裂開、散落的過程與六個方向的受光，存成 `water.webp` |
| `tools/blender/hands.py`、`glove.py`、`sleeve.py` | 駕駛的手與袖子：`glove.py` 依手骨長度算出握住方向盤的手套，`hands.py` 做成輕量模型與貼圖；`sleeve.py` 以布料模擬算出方向盤轉到底之間 9 個姿勢的袖子，存成 `hands.json`、`glove*.webp` |
| `tools/blender/cloth.py`、`gear.py`、`signs.py` | 用 Blender 模擬拱門、布條與旗子的皺褶，製作鼓風機、桿子、路牌與標竿，再由 `pack.py` 合成 |
| `tools/starters.py` | 產生一開始用的小貼圖（`*_0.webp`），相關貼圖改過後要重跑 |

新增的中文字如果不在 `offline/fonts/` 裡，離線版會改用電腦內建的字型顯示。

## 避震資料來源

- 避震行程上限 27 公分：[Professional Motorsport World：WRC 2022 技術回顧](https://www.pmw-magazine.com/features/wrc-2022-a-technical-review.html)
- 彈簧、防傾桿與車重：[Race and Rally 的礫石路基本設定表](https://raceandrally.com/cdn/shop/files/Setup_Base_Gravel_240218_72a1fc4f-83da-42f2-a422-5313bf7be980.pdf)
- 車輪重量、輪胎剛性，以及壓縮與回彈阻尼的比例：[被動懸吊最佳化論文](https://arxiv.org/pdf/2605.05235)的四分之一車模型
- 防傾桿換算到車輪的剛性、阻尼大小與觸底緩衝沒有公開數字，依上面的資料估算

## 素材授權

- 地面、植物與岩石：[Poly Haven](https://polyhaven.com)，CC0
- 草叢與矮植物（`cards*`）：由 Claude 以 Blender 製作（`tools/blender/trees.py`）
- 賽道的乾土與濕泥（`dry*`、`wetmud*`）：由 Claude 以 Blender 製作（`tools/blender/ground.py`），細沙粒取自 Poly Haven 的掃描（CC0）
- 小木屋與瞭望台（`house*`、`homes.json`）：由 Claude 以 Blender 製作（`tools/blender/houses.py`）
- 原木堆、倒木與樹樁（`timber*`）：由 Claude 以 Blender 製作（`tools/blender/timber.py`）
- 拱門、布條、旗子、路牌與標竿（`cloth*`、`signs*`）：由 Claude 以 Blender 製作（`tools/blender/cloth.py`、`gear.py`、`signs.py`）
- 樹林裡的光（`shade_*`）：由 Claude 以 Blender 計算（`tools/blender/light.py`）
- 天空與遠山（`sky_*`、`hills_*`）：由 Claude 以 Blender 計算（`tools/blender/sky.py`、`hills.py`）
- 稻草捆（`bale*`）：由 Claude 以 Blender 製作（`tools/blender/trees.py`）
- 大石頭的裂縫、石粒（`grain.webp`）與石牆的石塊：由 Claude 以 Blender 製作（`tools/blender/rocks.py`），大石頭以 Poly Haven 的掃描為底
- 沙塵（`dust`）：由 Claude 以 Blender 計算（`tools/blender/dust.py`）
- 水花（`water`）：由 Claude 以程式計算（`tools/blender/water.py`）
- 林地地面、泥濺與排氣管火焰（`floor*`、`mud`、`flame`）：以 Gemini 生成
- 賽車（`car.json`、`carpaint*`、`cockpit*`、`hands.json`、`glove*`）：由 Claude 操作 Blender 製作，角落陰影與板件接縫由 `tools/blender/car.py` 烘焙，車上的品牌與人名皆為虛構
- 所有的樹與灌木（`trees*`、`near*`、`shrubs*`）：由 Claude 以 Blender 製作（`tools/blender/trees.py`、`far.py`），樹皮紋理取自 `bark.webp`（Poly Haven，CC0）
- 觀眾模型與動作：[Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)，MIT
- 引擎聲（`engine.js`）：全部由程式即時產生，沒有使用錄音。音高與泛音參考 Freesound 上兩段真實拉力賽車錄音的頻譜圖：jaromarsalek 的 [rally_car_passthru](https://freesound.org/people/jaromarsalek/sounds/377133/) 與 efksound 的 [Interior Rally Racing Car](https://freesound.org/people/efksound/sounds/193679/)
- 3D 程式庫：[three.js](https://threejs.org)，MIT
- 字型：Noto Sans TC、Saira Condensed，SIL OFL

`forest_rally_assets/` 的原始圖以 Gemini 生成，`rally_car_27/` 由 Claude 操作 Blender 製作。

授權全文在 `licenses/`。
