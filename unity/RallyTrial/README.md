# 林道拉力賽 Unity 試做

用 Unity 跑「暮林」傍晚的流暢畫質，和網頁版走同一段路比較速度。路、樹、石頭、賽車和開車手感都來自原本的遊戲，開車的數字和網頁版完全相同。

**狀態：還沒有在 Unity 裡開過。** C# 只對照手寫的 Unity 介面編譯過，著色器和資料則在沒有 Unity 的環境畫出來核對過。第一次開啟可能會有錯誤要修。

## 安裝 Unity（Windows）

1. 到 https://unity.com/download 下載並安裝 Unity Hub，註冊或登入 Unity 帳號，選免費的 Personal。
2. 在 Installs 按 Install Editor，選 Unity 6.3 LTS。
3. 勾選 **Android Build Support**，連同底下的 **Android SDK & NDK Tools** 和 **OpenJDK**。

## 開啟與建立 APK

1. 解壓縮後，在 Unity Hub 的 Projects 按 Add，選 `RallyTrial` 資料夾。版本不同時，選你裝的 6.3。
2. 第一次開啟會匯入圖片並自動設定專案。按 Play 可以先在電腦上看。
3. 選單 **林道拉力賽 > 建立 APK**，完成後檔案在 `Builds/ForestRallyTrial.apk`。

## 測速

App 裡按「開始測速」，車會自己開三趟，解析度各是螢幕的 50%、75% 和 100%，每趟先跑 3 秒再量 15 秒。網頁版用 `npm run bench` 產生的測速頁，做法相同。

## 和網頁版不同的地方

- 沒有觀眾、沙塵、輪胎痕、聲音、計時和車內視角；網頁測速頁也拿掉了觀眾、沙塵和輪胎痕。
- 石頭、木頭和招牌沒有細部凹凸，車底少一層接觸陰影，陰影邊緣的算法也不同。

## 重新產生素材

```bash
npm install
node tools/unity/export.mjs unity/RallyTrial/Assets/Resources
python3 tools/unity/pictures.py unity/RallyTrial/Assets/Resources/Pictures   # 需要 Pillow 和 numpy
```

素材授權和主專案相同，見[主專案的說明](../../README.md#素材授權)。
